// Firestore security rules tests. Run with the Firestore emulator on 127.0.0.1:8080:
//   npx firebase emulators:exec --only firestore --project demo-todo "npm run test:rules"
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { RulesTestEnvironment, assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, getDocs, collection, query, where, setDoc, updateDoc, writeBatch, Firestore } from "firebase/firestore";

let env: RulesTestEnvironment;
const T = "team1";
const O1 = "office1";
const O2 = "office2";
const OWNER = "joseph";
const L1 = "leader1"; // Office 1 Team Leader
const L2 = "leader2"; // Office 2 Team Leader
const ADA = "ada"; // Office 1 member
const TUNDE = "tunde"; // Office 2 member
const NEW = "newbie";
const STRANGER = "stranger";

const db = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;
const profile = (name: string) => ({ freeDay: "sun", birthday: null, name });
const member = (name: string, officeId: string | null, role: string, status = "active", invite: string | null = null) =>
  ({ ...profile(name), officeId, role, status, invite, joinedAt: 1 });

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-todo",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 },
  });
});
afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const f = ctx.firestore();
    await setDoc(doc(f, "teams", T), { name: "Luminary Team", ownerUid: OWNER, ownerName: "Mr. Joseph Alalade", ownerTitle: "Overall Team Leader", checkInDeadline: "12:00", createdAt: 1 });
    await setDoc(doc(f, "teams", T, "offices", O1), { name: "Office 1", leaderTitle: "Office 1 Team Leader", order: 0, memberCode: "AAAA-1111" });
    await setDoc(doc(f, "teams", T, "offices", O2), { name: "Office 2", leaderTitle: "Office 2 Team Leader", order: 1, memberCode: "BBBB-2222" });
    await setDoc(doc(f, "invites", "AAAA-1111"), { kind: "member", teamId: T, officeId: O1, usedBy: null, createdBy: OWNER, expiresAt: null });
    await setDoc(doc(f, "invites", "BBBB-2222"), { kind: "member", teamId: T, officeId: O2, usedBy: null, createdBy: OWNER, expiresAt: null });
    await setDoc(doc(f, "invites", "LEAD-ER11-CODE"), { kind: "leader", teamId: T, officeId: O1, usedBy: null, createdBy: OWNER, expiresAt: Date.now() + 86_400_000 });
    await setDoc(doc(f, "invites", "OLDL-EADE-RCOD"), { kind: "leader", teamId: T, officeId: O1, usedBy: null, createdBy: OWNER, expiresAt: Date.now() - 1000 });
    const m = (uid: string, data: object) => setDoc(doc(f, "teams", T, "members", uid), data);
    await m(OWNER, member("Mr. Joseph Alalade", null, "owner"));
    await m(L1, member("Leader One", O1, "leader"));
    await m(L2, member("Leader Two", O2, "leader"));
    await m(ADA, member("Ada Bello", O1, "member"));
    await m(TUNDE, member("Tunde Okafor", O2, "member"));
    await setDoc(doc(f, "teams", T, "members", ADA, "private", "contact"), { whatsapp: "+2348000000001" });
    for (const uid of [OWNER, L1, L2, ADA, TUNDE]) {
      await setDoc(doc(f, "users", uid, "meta", "team"), { teamId: T });
      await setDoc(doc(f, "users", uid, "tasks", "t1"), { title: `${uid}'s task` });
    }
  });
});

describe("personal data", () => {
  it("you can read and write your own tasks", async () => {
    await assertSucceeds(getDoc(doc(db(ADA), "users", ADA, "tasks", "t1")));
    await assertSucceeds(setDoc(doc(db(ADA), "users", ADA, "tasks", "t2"), { title: "x" }));
  });
  it("the owner can read anyone's tasks, but not change them", async () => {
    await assertSucceeds(getDoc(doc(db(OWNER), "users", ADA, "tasks", "t1")));
    await assertSucceeds(getDocs(collection(db(OWNER), "users", TUNDE, "tasks")));
    await assertFails(setDoc(doc(db(OWNER), "users", ADA, "tasks", "t1"), { title: "changed" }));
  });
  it("an office leader can read their own office's members only", async () => {
    await assertSucceeds(getDocs(collection(db(L1), "users", ADA, "tasks")));
    await assertFails(getDocs(collection(db(L1), "users", TUNDE, "tasks")));
    await assertFails(getDocs(collection(db(L2), "users", ADA, "tasks")));
  });
  it("members can't read each other's tasks", async () => {
    await assertFails(getDocs(collection(db(ADA), "users", TUNDE, "tasks")));
    await assertFails(getDocs(collection(db(STRANGER), "users", ADA, "tasks")));
  });
  it("leaders can't read the owner's tasks unless they lead them", async () => {
    await assertFails(getDocs(collection(db(L1), "users", OWNER, "tasks")));
  });
});

describe("joining", () => {
  const join = (uid: string, code: string, officeId: string, role = "member", status = "pending") =>
    setDoc(doc(db(uid), "teams", T, "members", uid), member("New Person", officeId, role, status, code));

  it("a member joins with their office code and waits for approval", async () => {
    await assertSucceeds(join(NEW, "AAAA-1111", O1));
  });
  it("can't join as already approved, as a leader, or into another office", async () => {
    await assertFails(join(NEW, "AAAA-1111", O1, "member", "active"));
    await assertFails(join(NEW, "AAAA-1111", O1, "leader", "active"));
    await assertFails(join(NEW, "AAAA-1111", O2));
    await assertFails(join(NEW, "NOPE-NOPE", O1));
  });
  it("a one-time leader invite makes you that office's leader, once", async () => {
    const fNEW = db(NEW);
    const b = writeBatch(fNEW);
    b.set(doc(fNEW, "teams", T, "members", NEW), member("New Leader", O1, "leader", "active", "LEAD-ER11-CODE"));
    b.update(doc(fNEW, "invites", "LEAD-ER11-CODE"), { usedBy: NEW });
    await assertSucceeds(b.commit());
    const fSTRANGER = db(STRANGER);
    const b2 = writeBatch(fSTRANGER);
    b2.set(doc(fSTRANGER, "teams", T, "members", STRANGER), member("Another", O1, "leader", "active", "LEAD-ER11-CODE"));
    b2.update(doc(fSTRANGER, "invites", "LEAD-ER11-CODE"), { usedBy: STRANGER });
    await assertFails(b2.commit());
  });
  it("an expired leader invite doesn't work", async () => {
    const fNEW = db(NEW);
    const b = writeBatch(fNEW);
    b.set(doc(fNEW, "teams", T, "members", NEW), member("Late", O1, "leader", "active", "OLDL-EADE-RCOD"));
    b.update(doc(fNEW, "invites", "OLDL-EADE-RCOD"), { usedBy: NEW });
    await assertFails(b.commit());
  });
  it("a leader invite can't be claimed without becoming the leader it names", async () => {
    await assertFails(join(NEW, "LEAD-ER11-CODE", O1, "leader", "active"));
  });
  it("someone waiting sees only their own record", async () => {
    await join(NEW, "AAAA-1111", O1);
    await assertSucceeds(getDoc(doc(db(NEW), "teams", T, "members", NEW)));
    await assertFails(getDocs(collection(db(NEW), "teams", T, "members")));
    await assertSucceeds(getDoc(doc(db(NEW), "teams", T)));
  });
  it("anyone signed in can look up a code, but not list codes", async () => {
    await assertSucceeds(getDoc(doc(db(STRANGER), "invites", "AAAA-1111")));
    await assertFails(getDocs(collection(db(STRANGER), "invites")));
  });
});

describe("approving and managing", () => {
  beforeEach(async () => {
    await setDoc(doc(db(NEW), "teams", T, "members", NEW), member("New Person", O1, "member", "pending", "AAAA-1111"));
  });
  const approve = (by: string) => updateDoc(doc(db(by), "teams", T, "members", NEW), { status: "active", joinedAt: 2 });

  it("the office's own leader or the owner can approve", async () => {
    await assertSucceeds(approve(L1));
  });
  it("the owner can approve", async () => {
    await assertSucceeds(approve(OWNER));
  });
  it("another office's leader, a member, or yourself can't approve", async () => {
    await assertFails(approve(L2));
    await assertFails(approve(ADA));
    await assertFails(approve(NEW));
  });
  it("only the owner can make someone a leader or move them", async () => {
    await assertFails(updateDoc(doc(db(L1), "teams", T, "members", ADA), { role: "leader" }));
    await assertFails(updateDoc(doc(db(ADA), "teams", T, "members", ADA), { role: "leader" }));
    await assertFails(updateDoc(doc(db(ADA), "teams", T, "members", ADA), { officeId: O2 }));
    await assertSucceeds(updateDoc(doc(db(OWNER), "teams", T, "members", ADA), { role: "leader" }));
    await assertSucceeds(updateDoc(doc(db(OWNER), "teams", T, "members", TUNDE), { officeId: O1 }));
  });
  it("nobody can become owner or demote the owner", async () => {
    await assertFails(updateDoc(doc(db(OWNER), "teams", T, "members", ADA), { role: "owner" }));
    await assertFails(updateDoc(doc(db(L1), "teams", T, "members", OWNER), { role: "member" }));
    await assertFails(updateDoc(doc(db(L1), "teams", T), { ownerUid: L1 }));
  });
  it("you can edit your own profile only", async () => {
    await assertSucceeds(updateDoc(doc(db(ADA), "teams", T, "members", ADA), { name: "Ada B.", freeDay: "sat", birthday: "03-14" }));
    await assertFails(updateDoc(doc(db(ADA), "teams", T, "members", TUNDE), { name: "x" }));
    await assertFails(updateDoc(doc(db(L1), "teams", T, "members", ADA), { name: "x" }));
  });
  it("removing: leaders their own office's members, the owner anyone but themselves", async () => {
    await assertFails(deleteDoc(doc(db(L2), "teams", T, "members", ADA)));
    await assertSucceeds(deleteDoc(doc(db(L1), "teams", T, "members", ADA)));
    await assertFails(deleteDoc(doc(db(L1), "teams", T, "members", L2)));
    await assertSucceeds(deleteDoc(doc(db(OWNER), "teams", T, "members", L2)));
    await assertFails(deleteDoc(doc(db(L1), "teams", T, "members", OWNER)));
    // Approved members can't leave on their own; someone waiting for approval can cancel their request.
    await assertFails(deleteDoc(doc(db(TUNDE), "teams", T, "members", TUNDE)));
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "teams", T, "members", NEW), member("New Person", O1, "member", "pending", "AAAA-1111")));
    await assertSucceeds(deleteDoc(doc(db(NEW), "teams", T, "members", NEW)));
    // An older app's Leave button can't unlink an approved member from their team either...
    await assertFails(deleteDoc(doc(db(TUNDE), "users", TUNDE, "meta", "team")));
    // ...but once someone has been removed, they can clear it.
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), "teams", T, "members", TUNDE)));
    await assertSucceeds(deleteDoc(doc(db(TUNDE), "users", TUNDE, "meta", "team")));
  });
  it("WhatsApp numbers: yourself and your leaders only", async () => {
    await assertSucceeds(getDoc(doc(db(L1), "teams", T, "members", ADA, "private", "contact")));
    await assertSucceeds(getDoc(doc(db(OWNER), "teams", T, "members", ADA, "private", "contact")));
    await assertFails(getDoc(doc(db(L2), "teams", T, "members", ADA, "private", "contact")));
    await assertFails(getDoc(doc(db(TUNDE), "teams", T, "members", ADA, "private", "contact")));
  });
  it("WhatsApp numbers: the whole team on that member's birthday only", async () => {
    // Today in Nigeria time, the same clock the rules use.
    const lagos = new Date(Date.now() + 3_600_000);
    const mmdd = (d: Date) => `${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
    const setBirthday = (b: string | null) => env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), "teams", T, "members", ADA), { birthday: b }));
    const contact = (uid: string) => getDoc(doc(db(uid), "teams", T, "members", ADA, "private", "contact"));
    await setBirthday(mmdd(new Date(lagos.getTime() + 3 * 86_400_000)));
    await assertFails(contact(TUNDE));
    await setBirthday(null);
    await assertFails(contact(TUNDE));
    await setBirthday(mmdd(lagos));
    await assertSucceeds(contact(TUNDE));
    await assertSucceeds(contact(L2));
    await assertFails(setDoc(doc(db(TUNDE), "teams", T, "members", ADA, "private", "contact"), { whatsapp: "+2340000000000" }));
    await assertFails(getDoc(doc(db("stranger"), "teams", T, "members", ADA, "private", "contact")));
  });
  it("team settings and leader titles: owner only; office leaders can reset their own link", async () => {
    await assertSucceeds(updateDoc(doc(db(OWNER), "teams", T, "offices", O1), { leaderTitle: "Head of Office 1" }));
    await assertFails(updateDoc(doc(db(L1), "teams", T, "offices", O1), { leaderTitle: "Boss" }));
    await assertSucceeds(updateDoc(doc(db(L1), "teams", T, "offices", O1), { memberCode: "CCCC-3333" }));
    await assertFails(updateDoc(doc(db(L1), "teams", T, "offices", O2), { memberCode: "CCCC-3333" }));
    await assertFails(updateDoc(doc(db(L1), "teams", T), { name: "Mine" }));
  });
  it("invites: leaders create member codes for their office; only the owner creates leader codes", async () => {
    const inv = (kind: string, officeId: string, by: string) => ({ kind, teamId: T, officeId, usedBy: null, createdBy: by, expiresAt: kind === "leader" ? Date.now() + 1000 : null });
    await assertSucceeds(setDoc(doc(db(L1), "invites", "NEWC-ODE1"), inv("member", O1, L1)));
    await assertFails(setDoc(doc(db(L1), "invites", "NEWC-ODE2"), inv("member", O2, L1)));
    await assertFails(setDoc(doc(db(L1), "invites", "NEWC-ODE3"), inv("leader", O1, L1)));
    await assertSucceeds(setDoc(doc(db(OWNER), "invites", "NEWC-ODE4"), inv("leader", O2, OWNER)));
    await assertFails(setDoc(doc(db(ADA), "invites", "NEWC-ODE5"), inv("member", O1, ADA)));
  });
});

describe("creating a team", () => {
  it("you become owner of a team you create, with offices and codes, in one go", async () => {
    const f = db(STRANGER);
    const b = writeBatch(f);
    b.set(doc(f, "teams", "t2"), { name: "My Team", ownerUid: STRANGER, ownerName: "S", ownerTitle: "Overall Team Leader", checkInDeadline: "12:00", createdAt: 1 });
    b.set(doc(f, "teams", "t2", "members", STRANGER), member("S", null, "owner"));
    b.set(doc(f, "teams", "t2", "offices", "o1"), { name: "Office 1", leaderTitle: "Office 1 Team Leader", order: 0, memberCode: "ZZZZ-9999" });
    b.set(doc(f, "invites", "ZZZZ-9999"), { kind: "member", teamId: "t2", officeId: "o1", usedBy: null, createdBy: STRANGER, expiresAt: null });
    b.set(doc(f, "users", STRANGER, "meta", "team"), { teamId: "t2" });
    await assertSucceeds(b.commit());
  });
  it("you can't make yourself owner of someone else's team", async () => {
    await assertFails(setDoc(doc(db(STRANGER), "teams", T, "members", STRANGER), member("S", null, "owner")));
  });
});

describe("assigned tasks and goals", () => {
  const task = (by: string, extra: object = {}) => ({
    title: "Submit report", starred: false, order: 0, date: "2026-03-09", repeatDays: null, done: false, doneDate: null,
    doneDates: [], createdAt: 1, assignedBy: "a1", by, fromLabel: "Office 1 Team Leader", teamId: T, ...extra,
  });
  const put = (as: string, uid: string, data: object, coll = "tasks") => setDoc(doc(db(as), "users", uid, coll, "a1"), data);

  it("leaders assign to members they lead, not to others", async () => {
    await assertSucceeds(put(L1, ADA, task(L1)));
    await assertFails(put(L1, TUNDE, task(L1)));
    await assertSucceeds(put(OWNER, TUNDE, task(OWNER)));
    await assertFails(put(L2, ADA, task(L2)));
    await assertFails(put(ADA, TUNDE, task(ADA)));
    await assertFails(put(L1, ADA, task(OWNER))); // pretending someone else sent it
    await assertSucceeds(put(L1, ADA, { title: "Visits", target: 3, weekStart: "2026-03-09", repeat: false, count: 0, doneWeek: null, counts: {}, order: 0, createdAt: 1, assignedBy: "a1", by: L1, fromLabel: "Office 1 Team Leader", teamId: T }, "goals"));
  });
  it("members can only tick assigned tasks", async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "users", ADA, "tasks", "a1"), task(L1)));
    const ref = doc(db(ADA), "users", ADA, "tasks", "a1");
    await assertSucceeds(updateDoc(ref, { done: true, doneDate: "2026-03-09" }));
    await assertSucceeds(updateDoc(ref, { order: 3, starred: true }));
    await assertFails(updateDoc(ref, { title: "Something easier" }));
    await assertFails(deleteDoc(ref));
  });
  it("members can't make their own tasks look assigned", async () => {
    await assertFails(put(ADA, ADA, task(L1)));
    await assertSucceeds(setDoc(doc(db(ADA), "users", ADA, "tasks", "mine"), { title: "Mine", done: false }));
    await assertFails(updateDoc(doc(db(ADA), "users", ADA, "tasks", "mine"), { assignedBy: "x" }));
  });
  it("the sender or the owner can take an assigned task back", async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "users", ADA, "tasks", "a1"), task(L1)));
    await assertFails(deleteDoc(doc(db(L2), "users", ADA, "tasks", "a1")));
    await assertSucceeds(deleteDoc(doc(db(OWNER), "users", ADA, "tasks", "a1")));
  });
  it("leaders can't change a member's other data", async () => {
    await assertFails(setDoc(doc(db(L1), "users", ADA, "days", "2026-03-09"), { total: 1, done: 1 }));
    await assertFails(setDoc(doc(db(L1), "users", ADA, "meta", "settings"), { remindersOn: false }));
    await assertSucceeds(getDoc(doc(db(L1), "users", ADA, "days", "2026-03-09")));
  });
});

describe("dashboard status and assignments", () => {
  const status = (officeId: string | null) => ({ day: "2026-03-09", officeId, total: 3, done: 1, checkInAt: 1, checkOutAt: null, lastCheckInDay: "2026-03-09", streak: 2, goalsTotal: 0, goalsDone: 0, updatedAt: 1 });
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "teams", T, "status", ADA), status(O1));
      await setDoc(doc(ctx.firestore(), "teams", T, "status", TUNDE), status(O2));
    });
  });
  it("members write only their own status, with their real office", async () => {
    await assertSucceeds(setDoc(doc(db(ADA), "teams", T, "status", ADA), status(O1)));
    await assertFails(setDoc(doc(db(ADA), "teams", T, "status", ADA), status(O2)));
    await assertFails(setDoc(doc(db(ADA), "teams", T, "status", TUNDE), status(O2)));
  });
  it("office leaders read their office's statuses; the owner reads all", async () => {
    const { query, where } = await import("firebase/firestore");
    await assertSucceeds(getDocs(query(collection(db(L1), "teams", T, "status"), where("officeId", "==", O1))));
    await assertFails(getDocs(query(collection(db(L1), "teams", T, "status"), where("officeId", "==", O2))));
    await assertFails(getDocs(collection(db(L1), "teams", T, "status")));
    await assertSucceeds(getDocs(collection(db(OWNER), "teams", T, "status")));
    await assertFails(getDoc(doc(db(TUNDE), "teams", T, "status", ADA)));
  });
  it("assignments: leaders read them all; a member (as a sponsor) reads only their own", async () => {
    await assertSucceeds(setDoc(doc(db(L1), "teams", T, "assignments", "a1"), { by: L1, title: "x" }));
    await assertSucceeds(setDoc(doc(db(ADA), "teams", T, "assignments", "a2"), { by: ADA, title: "x" }));
    await assertFails(setDoc(doc(db(ADA), "teams", T, "assignments", "a3"), { by: L1, title: "x" }));
    await assertFails(setDoc(doc(db(STRANGER), "teams", T, "assignments", "a4"), { by: STRANGER, title: "x" }));
    await assertSucceeds(getDoc(doc(db(ADA), "teams", T, "assignments", "a2")));
    await assertFails(getDoc(doc(db(ADA), "teams", T, "assignments", "a1")));
    await assertSucceeds(getDoc(doc(db(L2), "teams", T, "assignments", "a1")));
    await assertFails(deleteDoc(doc(db(L2), "teams", T, "assignments", "a1")));
    await assertSucceeds(deleteDoc(doc(db(OWNER), "teams", T, "assignments", "a1")));
  });
});

describe("announcements and events", () => {
  const post = (by: string, officeId: string | null, extra: object = {}) =>
    ({ title: "Team meeting", body: "Friday at 3", officeId, by, fromLabel: "Mr. Joseph Alalade", ...extra });
  const ev = (by: string, officeId: string | null) => post(by, officeId, { day: "2026-03-14", time: "15:00" });
  it("the owner posts to everyone or an office; office leaders only to their own office; members can't post", async () => {
    await assertSucceeds(setDoc(doc(db(OWNER), "teams", T, "announcements", "a1"), post(OWNER, null)));
    await assertSucceeds(setDoc(doc(db(OWNER), "teams", T, "announcements", "a2"), post(OWNER, O2)));
    await assertSucceeds(setDoc(doc(db(L1), "teams", T, "announcements", "a3"), post(L1, O1)));
    await assertFails(setDoc(doc(db(L1), "teams", T, "announcements", "a4"), post(L1, null)));
    await assertFails(setDoc(doc(db(L1), "teams", T, "announcements", "a5"), post(L1, O2)));
    await assertFails(setDoc(doc(db(ADA), "teams", T, "announcements", "a6"), post(ADA, O1)));
    await assertFails(setDoc(doc(db(L1), "teams", T, "announcements", "a7"), post(OWNER, O1)));
    await assertSucceeds(setDoc(doc(db(L2), "teams", T, "events", "e1"), ev(L2, O2)));
    await assertFails(setDoc(doc(db(L2), "teams", T, "events", "e2"), { ...ev(L2, O2), day: "next friday" }));
  });
  it("members see whole-team posts and their own office's", async () => {
    const { query, where } = await import("firebase/firestore");
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "teams", T, "announcements", "all"), post(OWNER, null));
      await setDoc(doc(ctx.firestore(), "teams", T, "announcements", "o1"), post(L1, O1));
    });
    const col = (uid: string) => collection(db(uid), "teams", T, "announcements");
    await assertSucceeds(getDocs(query(col(TUNDE), where("officeId", "==", null))));
    await assertSucceeds(getDocs(query(col(ADA), where("officeId", "==", O1))));
    await assertFails(getDocs(query(col(TUNDE), where("officeId", "==", O1))));
    await assertFails(getDocs(col(ADA)));
    await assertSucceeds(getDocs(col(OWNER)));
    await assertFails(getDocs(query(col(STRANGER), where("officeId", "==", null))));
  });
  it("members mark announcements seen; the poster reads who has", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "teams", T, "announcements", "o1"), post(L1, O1));
    });
    await assertSucceeds(setDoc(doc(db(ADA), "teams", T, "announcements", "o1", "seen", ADA), { at: 1 }));
    await assertFails(setDoc(doc(db(TUNDE), "teams", T, "announcements", "o1", "seen", TUNDE), { at: 1 }));
    await assertFails(setDoc(doc(db(ADA), "teams", T, "announcements", "o1", "seen", L1), { at: 1 }));
    await assertSucceeds(getDocs(collection(db(L1), "teams", T, "announcements", "o1", "seen")));
    await assertSucceeds(getDocs(collection(db(OWNER), "teams", T, "announcements", "o1", "seen")));
    await assertFails(getDocs(collection(db(ADA), "teams", T, "announcements", "o1", "seen")));
    await assertFails(deleteDoc(doc(db(L2), "teams", T, "announcements", "o1")));
    await assertSucceeds(deleteDoc(doc(db(L1), "teams", T, "announcements", "o1")));
  });
});

describe("birthday celebrations", () => {
  const c = (from: string, to: string) => ({ from, to, day: "2026-03-14", fromName: "x" });
  it("anyone in the team can celebrate someone once a day, as themselves", async () => {
    await assertSucceeds(setDoc(doc(db(TUNDE), "teams", T, "cheers", `2026-03-14_${ADA}_${TUNDE}`), c(TUNDE, ADA)));
    await assertFails(setDoc(doc(db(TUNDE), "teams", T, "cheers", `2026-03-14_${ADA}_${TUNDE}`), c(TUNDE, ADA)));
    await assertFails(setDoc(doc(db(TUNDE), "teams", T, "cheers", `2026-03-14_${ADA}_${L1}`), c(L1, ADA)));
    await assertFails(setDoc(doc(db(TUNDE), "teams", T, "cheers", "anything"), c(TUNDE, ADA)));
    await assertFails(setDoc(doc(db(ADA), "teams", T, "cheers", `2026-03-14_${ADA}_${ADA}`), c(ADA, ADA)));
    await assertFails(setDoc(doc(db(STRANGER), "teams", T, "cheers", `2026-03-14_${ADA}_${STRANGER}`), c(STRANGER, ADA)));
  });
  it("the birthday person counts their celebrations; others see only their own", async () => {
    const { query, where } = await import("firebase/firestore");
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "teams", T, "cheers", `2026-03-14_${ADA}_${TUNDE}`), c(TUNDE, ADA));
    });
    const col = (uid: string) => collection(db(uid), "teams", T, "cheers");
    await assertSucceeds(getDocs(query(col(ADA), where("to", "==", ADA), where("day", "==", "2026-03-14"))));
    await assertSucceeds(getDocs(query(col(TUNDE), where("from", "==", TUNDE), where("day", "==", "2026-03-14"))));
    await assertFails(getDocs(query(col(L1), where("to", "==", ADA))));
  });
});

describe("leaderboard", () => {
  const e = (name: string, officeId: string | null) => ({ name, officeId, week: "2026-03-09", outs: 3, days: 4, onTime: 3, goalsDone: 1 });
  it("members publish only their own numbers, with their real office; the team reads them", async () => {
    await assertSucceeds(setDoc(doc(db(ADA), "teams", T, "board", ADA), e("Ada Bello", O1)));
    await assertFails(setDoc(doc(db(ADA), "teams", T, "board", ADA), e("Ada Bello", O2)));
    await assertFails(setDoc(doc(db(ADA), "teams", T, "board", TUNDE), e("Tunde", O2)));
    await assertSucceeds(getDocs(collection(db(TUNDE), "teams", T, "board")));
    await assertFails(getDocs(collection(db(STRANGER), "teams", T, "board")));
    await assertFails(deleteDoc(doc(db(TUNDE), "teams", T, "board", ADA)));
    await assertSucceeds(deleteDoc(doc(db(ADA), "teams", T, "board", ADA)));
  });
});

describe("profile pictures", () => {
  const pic = { data: "data:image/jpeg;base64,/9j/4AAQSkZJRg==", at: 1 };
  it("you set your own; the team sees it; outsiders don't", async () => {
    await assertSucceeds(setDoc(doc(db(ADA), "teams", T, "photos", ADA), pic));
    await assertFails(setDoc(doc(db(ADA), "teams", T, "photos", TUNDE), pic));
    await assertFails(setDoc(doc(db(STRANGER), "teams", T, "photos", STRANGER), pic));
    await assertSucceeds(getDocs(collection(db(TUNDE), "teams", T, "photos")));
    await assertFails(getDocs(collection(db(STRANGER), "teams", T, "photos")));
  });
  it("only small JPEG pictures", async () => {
    await assertFails(setDoc(doc(db(ADA), "teams", T, "photos", ADA), { data: "https://example.com/a.jpg", at: 1 }));
    await assertFails(setDoc(doc(db(ADA), "teams", T, "photos", ADA), { data: "data:image/jpeg;base64," + "A".repeat(70000), at: 1 }));
    await assertFails(setDoc(doc(db(ADA), "teams", T, "photos", ADA), { ...pic, extra: 1 }));
  });
  it("you, your office's leader or the owner can remove it; other members can't", async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "teams", T, "photos", ADA), pic));
    await assertFails(deleteDoc(doc(db(TUNDE), "teams", T, "photos", ADA)));
    await assertFails(deleteDoc(doc(db(L2), "teams", T, "photos", ADA)));
    await assertSucceeds(deleteDoc(doc(db(L1), "teams", T, "photos", ADA)));
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "teams", T, "photos", ADA), pic));
    await assertSucceeds(deleteDoc(doc(db(OWNER), "teams", T, "photos", ADA)));
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "teams", T, "photos", ADA), pic));
    await assertSucceeds(deleteDoc(doc(db(ADA), "teams", T, "photos", ADA)));
  });
});

describe("handing over the overall leader role", () => {
  const handOver = (f: Firestore, to: string, myRole: string, myOffice: string) => {
    const b = writeBatch(f);
    b.update(doc(f, "teams", T), { ownerUid: to, ownerName: "Mrs. Ada Bello" });
    b.update(doc(f, "teams", T, "members", to), { role: "owner", officeId: null });
    b.update(doc(f, "teams", T, "members", OWNER), { role: myRole, officeId: myOffice });
    return b.commit();
  };
  it("the owner hands over to an active member in one go", async () => {
    await assertSucceeds(handOver(db(OWNER), ADA, "leader", O1));
    // Now Ada runs the team and Joseph is Office 1's leader.
    await assertSucceeds(updateDoc(doc(db(ADA), "teams", T), { checkInDeadline: "11:00" }));
    await assertFails(updateDoc(doc(db(OWNER), "teams", T), { checkInDeadline: "10:00" }));
  });
  it("nobody else can, and it can't be done halfway", async () => {
    await assertFails(handOver(db(L1), L1, "member", O1));
    await assertFails(updateDoc(doc(db(OWNER), "teams", T), { ownerUid: ADA }));
    await assertFails(updateDoc(doc(db(OWNER), "teams", T, "members", ADA), { role: "owner", officeId: null }));
    const f = db(OWNER);
    const b = writeBatch(f);
    b.update(doc(f, "teams", T), { ownerUid: STRANGER, ownerName: "Someone" });
    await assertFails(b.commit());
  });
});

describe("sponsors", () => {
  const code = (c: string, uid: string) => ({ code: c, kind: "sponsor", teamId: T, uid, createdBy: uid, usedBy: null, expiresAt: null, createdAt: 1 });
  const makeCode = async (uid: string, c: string) => {
    const f = db(uid);
    const b = writeBatch(f);
    b.set(doc(f, "invites", c), code(c, uid));
    b.update(doc(f, "teams", T, "members", uid), { sponsorCode: c });
    await b.commit();
  };
  const ask = (uid: string, sponsor: string, via: string) =>
    updateDoc(doc(db(uid), "teams", T, "members", uid), { sponsorUid: sponsor, sponsorStatus: "pending", sponsorLine: [], sponsorVia: via });
  const accept = (sponsor: string, uid: string, line: string[]) =>
    updateDoc(doc(db(sponsor), "teams", T, "members", uid), { sponsorStatus: "accepted", sponsorLine: line });
  const clear = (as: string, uid: string) =>
    updateDoc(doc(db(as), "teams", T, "members", uid), { sponsorUid: null, sponsorStatus: null, sponsorLine: [], sponsorVia: null });
  const tasksOf = (as: string, uid: string) => getDocs(collection(db(as), "users", uid, "tasks"));

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "teams", T, "status", ADA), { officeId: O1, day: "2026-12-25" });
    });
  });

  it("a sponsor code is your own", async () => {
    await assertSucceeds(makeCode(TUNDE, "TUND-0001"));
    await assertFails(setDoc(doc(db(TUNDE), "invites", "FAKE-0001"), code("FAKE-0001", OWNER)));
    await assertFails(setDoc(doc(db(STRANGER), "invites", "FAKE-0002"), code("FAKE-0002", STRANGER)));
  });

  it("asking, accepting, and what a sponsor can then do", async () => {
    await makeCode(TUNDE, "TUND-0001");
    await makeCode(L2, "LEAD-0002");
    await assertFails(tasksOf(TUNDE, ADA));
    await assertFails(ask(ADA, TUNDE, "LEAD-0002")); // someone else's code
    await assertSucceeds(ask(ADA, TUNDE, "TUND-0001"));
    await assertFails(tasksOf(TUNDE, ADA)); // not until accepted
    await assertFails(updateDoc(doc(db(ADA), "teams", T, "members", ADA), { sponsorStatus: "accepted", sponsorLine: [TUNDE] }));
    await assertFails(accept(TUNDE, ADA, [TUNDE, OWNER])); // wrong line
    await assertSucceeds(accept(TUNDE, ADA, [TUNDE]));

    await assertSucceeds(tasksOf(TUNDE, ADA));
    await assertSucceeds(getDoc(doc(db(TUNDE), "teams", T, "status", ADA)));
    await assertSucceeds(getDoc(doc(db(TUNDE), "teams", T, "members", ADA, "private", "contact")));
    await assertSucceeds(setDoc(doc(db(TUNDE), "users", ADA, "tasks", "s1"), { title: "Call 3 prospects", assignedBy: "a1", by: TUNDE, teamId: T, fromLabel: "Tunde Okafor (Sponsor)" }));
    await assertSucceeds(setDoc(doc(db(TUNDE), "teams", T, "assignments", "a1"), { kind: "task", title: "Call 3 prospects", by: TUNDE, recipients: [ADA] }));
    await assertSucceeds(getDocs(query(collection(db(TUNDE), "teams", T, "assignments"), where("by", "==", TUNDE))));
    await assertFails(getDocs(collection(db(TUNDE), "teams", T, "assignments")));
    await assertSucceeds(deleteDoc(doc(db(TUNDE), "users", ADA, "tasks", "s1")));
    await assertFails(tasksOf(L2, ADA)); // not in the line (yet)

    // Fixed once accepted: the member can't drop or change it; only the owner can.
    await assertFails(clear(ADA, ADA));
    await assertFails(ask(ADA, L2, "LEAD-0002"));
    await assertFails(clear(TUNDE, ADA));
  });

  it("the whole line above sees a member, lines can't loop, and the owner can change it", async () => {
    await makeCode(TUNDE, "TUND-0001");
    await makeCode(L2, "LEAD-0002");
    await makeCode(ADA, "ADAB-0003");
    await ask(ADA, TUNDE, "TUND-0001");
    await accept(TUNDE, ADA, [TUNDE]);
    await ask(TUNDE, L2, "LEAD-0002");
    await assertSucceeds(accept(L2, TUNDE, [L2]));

    // Ada's line catches up with Tunde's new sponsor; anyone can do it, but only with the true line.
    await assertFails(updateDoc(doc(db(ADA), "teams", T, "members", ADA), { sponsorLine: [TUNDE, OWNER] }));
    await assertSucceeds(updateDoc(doc(db(ADA), "teams", T, "members", ADA), { sponsorLine: [TUNDE, L2] }));
    await assertSucceeds(tasksOf(L2, ADA)); // the sponsor's sponsor
    await assertFails(tasksOf(ADA, TUNDE)); // not the other way round

    // No loops: L2 can't ask Ada (who is below L2) to be their sponsor.
    await assertFails(ask(L2, ADA, "ADAB-0003"));

    // The owner can change or remove a sponsor.
    await assertFails(updateDoc(doc(db(STRANGER), "teams", T, "members", ADA), { sponsorUid: null }));
    await assertSucceeds(updateDoc(doc(db(OWNER), "teams", T, "members", ADA), { sponsorUid: L2, sponsorStatus: "accepted", sponsorLine: [L2], sponsorVia: null }));
    await assertFails(tasksOf(TUNDE, ADA));
    await assertSucceeds(clear(OWNER, ADA));
    await assertFails(tasksOf(L2, ADA));
  });

  it("someone whose sponsor left the team can let go of them", async () => {
    await makeCode(L2, "LEAD-0002");
    await ask(TUNDE, L2, "LEAD-0002");
    await accept(L2, TUNDE, [L2]);
    await assertFails(clear(TUNDE, TUNDE));
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), "teams", T, "members", L2)));
    await assertSucceeds(clear(TUNDE, TUNDE));
  });
});
