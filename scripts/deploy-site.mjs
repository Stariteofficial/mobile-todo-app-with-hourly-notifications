// Publishes site/ to Firebase Hosting and firestore.rules to Firestore, using the REST APIs directly
// (the firebase CLI needs extra permissions to check which services are on).
// Needs ACCESS_TOKEN (from the FIREBASE_SERVICE_ACCOUNT key) and PROJECT_ID in the environment.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { gzipSync } from "node:zlib";

const token = process.env.ACCESS_TOKEN;
const project = process.env.PROJECT_ID;
if (!token || !project) throw new Error("ACCESS_TOKEN and PROJECT_ID are required");
const auth = { Authorization: `Bearer ${token}` };

async function call(method, url, body, headers = {}) {
  const res = await fetch(url, {
    method,
    headers: { ...auth, ...(body && !(body instanceof Buffer) ? { "Content-Type": "application/json" } : {}), ...headers },
    body: body instanceof Buffer ? body : body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${url} → ${res.status}\n${text}`);
  return text ? JSON.parse(text) : {};
}

// ---------- Firestore rules ----------
async function deployRules() {
  const base = `https://firebaserules.googleapis.com/v1/projects/${project}`;
  const ruleset = await call("POST", `${base}/rulesets`, {
    source: { files: [{ name: "firestore.rules", content: readFileSync("firestore.rules", "utf8") }] },
  });
  const name = `projects/${project}/releases/cloud.firestore`;
  await call("PATCH", `${base}/releases/cloud.firestore`, { release: { name, rulesetName: ruleset.name } });
  console.log(`Firestore rules published (${ruleset.name}).`);
}

// ---------- Hosting ----------
function files(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : f.startsWith(".") ? [] : [p];
  });
}

async function deployHosting() {
  const config = JSON.parse(readFileSync("firebase.json", "utf8")).hosting;
  const site = `https://firebasehosting.googleapis.com/v1beta1/sites/${project}`;
  const version = await call("POST", `${site}/versions`, {
    config: {
      rewrites: config.rewrites.map((r) => ({ glob: r.source, path: r.destination })),
      headers: config.headers.map((h) => ({ glob: h.source, headers: Object.fromEntries(h.headers.map((x) => [x.key, x.value])) })),
    },
  });
  const byHash = {};
  const manifest = {};
  for (const p of files(config.public)) {
    const gz = gzipSync(readFileSync(p), { level: 9 });
    const hash = createHash("sha256").update(gz).digest("hex");
    manifest["/" + relative(config.public, p).split("\\").join("/")] = hash;
    byHash[hash] = gz;
  }
  const pop = await call("POST", `https://firebasehosting.googleapis.com/v1beta1/${version.name}:populateFiles`, { files: manifest });
  for (const h of pop.uploadRequiredHashes ?? []) {
    await call("POST", `${pop.uploadUrl}/${h}`, byHash[h], { "Content-Type": "application/octet-stream" });
  }
  await call("PATCH", `https://firebasehosting.googleapis.com/v1beta1/${version.name}?update_mask=status`, { status: "FINALIZED" });
  await call("POST", `${site}/releases?versionName=${encodeURIComponent(version.name)}`, {});
  console.log(`Website published: https://${project}.web.app (${Object.keys(manifest).length} files, ${pop.uploadRequiredHashes?.length ?? 0} uploaded).`);
}

let failed = false;
for (const [what, f] of [["rules", deployRules], ["website", deployHosting]]) {
  try {
    await f();
  } catch (e) {
    failed = true;
    console.error(`Publishing the ${what} failed:\n${e.message}`);
  }
}
if (failed) process.exit(1);
