// Teams: an owner (overall team leader), offices with their own team leaders, and members.
// Firestore layout and who may do what: see firestore.rules.
import { useEffect, useState } from "react";
import {
  CollectionReference, DocumentReference, DocumentSnapshot, QuerySnapshot, collection, deleteDoc, doc, getDoc, onSnapshot, setDoc,
  updateDoc, writeBatch,
} from "firebase/firestore";
import { db } from "./firebase";
import { firebaseConfig } from "./firebase-config";

export type Role = "owner" | "leader" | "member";
export type FreeDay = "sat" | "sun" | "none";

export interface Team {
  id: string;
  name: string;
  ownerUid: string;
  ownerName: string;
  /** Shown on the owner's badge, e.g. "Overall Team Leader". */
  ownerTitle: string;
  /** "HH:MM", the daily check-in deadline. */
  checkInDeadline: string;
  createdAt: number;
}

export interface Office {
  id: string;
  name: string;
  /** Shown on its leaders' badges, e.g. "Office 1 Team Leader". */
  leaderTitle: string;
  order: number;
  /** The current member invite code for this office. */
  memberCode: string | null;
}

export interface Member {
  uid: string;
  name: string;
  officeId: string | null;
  role: Role;
  status: "pending" | "active";
  freeDay: FreeDay;
  /** "MM-DD", only when the member chose to show it to the team. */
  birthday: string | null;
  invite: string | null;
  joinedAt: number;
}

export interface Invite {
  code: string;
  kind: "member" | "leader";
  teamId: string;
  teamName: string;
  ownerName: string;
  ownerTitle: string;
  officeId: string;
  officeName: string;
  leaderTitle: string;
  createdBy: string;
  createdAt: number;
  /** Leader invites only: when it stops working. */
  expiresAt: number | null;
  usedBy: string | null;
}

export interface Profile {
  name: string;
  freeDay: FreeDay;
  birthday: string | null;
  whatsapp: string;
}

export const LEADER_INVITE_DAYS = 7;
/** The download and join web page (Firebase Hosting). */
export const SITE = `https://${firebaseConfig.projectId}.web.app`;
export const joinLink = (code: string) => `${SITE}/join/${code}`;

const teamRef = (t: string) => doc(db, "teams", t);
const officesCol = (t: string) => collection(db, "teams", t, "offices");
const officeRef = (t: string, o: string) => doc(db, "teams", t, "offices", o);
const membersCol = (t: string) => collection(db, "teams", t, "members");
const memberRef = (t: string, uid: string) => doc(db, "teams", t, "members", uid);
const contactRef = (t: string, uid: string) => doc(db, "teams", t, "members", uid, "private", "contact");
const inviteRef = (code: string) => doc(db, "invites", code);
const pointerRef = (uid: string) => doc(db, "users", uid, "meta", "team");

// ---------- Codes ----------

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O or 1/I, easy to read out

/** A random code in groups of four, e.g. "K7P4-M3QX" (8 characters) or "K7P4-M3QX-H2JD" (12). */
export function newCode(length = 8): string {
  const bytes = crypto.getRandomValues(new Uint32Array(length));
  const chars = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
  return chars.match(/.{1,4}/g)!.join("-");
}

/** Tidies a code as typed or pasted: "k7p4 m3qx" → "K7P4-M3QX". */
export function normalizeCode(input: string): string {
  const chars = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return (chars.match(/.{1,4}/g) ?? []).join("-");
}

// ---------- Reading ----------

/**
 * Like onSnapshot, but if the rules refuse the listener, tries again a little later. Right after you create
 * or join a team, the app starts listening before the server has saved your membership, so the first try
 * can be refused. Returns a function that stops listening.
 */
function listen<T extends DocumentReference | CollectionReference>(
  ref: T,
  next: (s: T extends DocumentReference ? DocumentSnapshot : QuerySnapshot) => void,
  onDenied?: () => void,
): () => void {
  let stop = () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  let delay = 1000;
  let closed = false;
  const start = () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    stop = onSnapshot(ref as any, (s: any) => { delay = 1000; next(s); }, () => {
      onDenied?.();
      if (!closed) timer = setTimeout(start, delay);
      delay = Math.min(delay * 2, 30_000);
    });
  };
  start();
  return () => { closed = true; clearTimeout(timer); stop(); };
}

export interface TeamState {
  loaded: boolean;
  teamId: string | null;
  team: Team | null;
  offices: Office[];
  members: Member[];
  /** Your own record in the team; null if you were removed or declined. */
  me: Member | null;
  whatsapp: string;
}

const EMPTY: TeamState = { loaded: false, teamId: null, team: null, offices: [], members: [], me: null, whatsapp: "" };

export function useTeam(uid: string): TeamState {
  const [teamId, setTeamId] = useState<string | null | undefined>(undefined);
  const [state, setState] = useState<TeamState>(EMPTY);

  useEffect(() => onSnapshot(pointerRef(uid), (s) => setTeamId((s.data()?.teamId as string) ?? null), () => setTeamId(null)), [uid]);

  useEffect(() => {
    if (teamId === undefined) return;
    if (teamId === null) {
      setState({ ...EMPTY, loaded: true });
      return;
    }
    setState({ ...EMPTY, teamId });
    const patch = (p: Partial<TeamState>) => setState((s) => ({ ...s, ...p }));
    const subs: (() => void)[] = [];
    let othersOn = false;

    subs.push(onSnapshot(memberRef(teamId, uid), (s) => {
      const me = s.exists() ? ({ ...(s.data() as Omit<Member, "uid">), uid }) : null;
      patch({ me, loaded: true });
      // The full member list is only readable once you're approved.
      if (me?.status === "active" && !othersOn) {
        othersOn = true;
        subs.push(listen(membersCol(teamId), (ms) =>
          patch({ members: ms.docs.map((d) => ({ ...(d.data() as Omit<Member, "uid">), uid: d.id })) })));
      }
    }, () => patch({ me: null, loaded: true })));
    subs.push(listen(teamRef(teamId), (s) => patch({ team: s.exists() ? ({ ...(s.data() as Omit<Team, "id">), id: s.id }) : null })));
    subs.push(listen(officesCol(teamId), (s) =>
      patch({ offices: s.docs.map((d) => ({ ...(d.data() as Omit<Office, "id">), id: d.id })).sort((a, b) => a.order - b.order) })));
    subs.push(listen(contactRef(teamId, uid), (s) => patch({ whatsapp: (s.data()?.whatsapp as string) ?? "" })));
    return () => subs.forEach((u) => u());
  }, [uid, teamId]);

  return state;
}

/** Listens to one member's WhatsApp number (leaders only). */
export function useContact(teamId: string, uid: string | null): string {
  const [n, setN] = useState("");
  useEffect(() => {
    setN("");
    if (!uid) return;
    return listen(contactRef(teamId, uid), (s) => setN((s.data()?.whatsapp as string) ?? ""), () => setN(""));
  }, [teamId, uid]);
  return n;
}

// ---------- Who leads whom ----------

export const isLeader = (m: Member | null) => !!m && m.status === "active" && (m.role === "owner" || m.role === "leader");

/** Offices this person manages: all for the owner, their own for an office team leader. */
export function officesLedBy(me: Member | null, offices: Office[]): Office[] {
  if (!isLeader(me)) return [];
  return me!.role === "owner" ? offices : offices.filter((o) => o.id === me!.officeId);
}

/** The people who can see this member's lists: the owner and their office's team leaders. */
export function leadersOf(m: Member, members: Member[]): Member[] {
  return members.filter((x) => x.status === "active" && x.uid !== m.uid
    && (x.role === "owner" || (x.role === "leader" && x.officeId === m.officeId)));
}

export function badgeFor(m: Member, team: Team | null, offices: Office[]): string | null {
  if (m.status !== "active") return null;
  if (m.role === "owner") return `👑 ${team?.ownerTitle ?? "Overall Team Leader"}`;
  if (m.role === "leader") return `⭐ ${offices.find((o) => o.id === m.officeId)?.leaderTitle ?? "Team Leader"}`;
  return null;
}

// ---------- Setting up a team (owner) ----------

function inviteData(kind: Invite["kind"], code: string, team: Pick<Team, "id" | "name" | "ownerName" | "ownerTitle">, office: Pick<Office, "id" | "name" | "leaderTitle">, by: string, expiresAt: number | null): Invite {
  return {
    code, kind, teamId: team.id, teamName: team.name, ownerName: team.ownerName, ownerTitle: team.ownerTitle,
    officeId: office.id, officeName: office.name, leaderTitle: office.leaderTitle,
    createdBy: by, createdAt: Date.now(), expiresAt, usedBy: null,
  };
}

/** Creates a team with you as its owner, its offices, and a member code for each office. */
export async function createTeam(uid: string, p: { teamName: string; ownerName: string; offices: string[] }): Promise<string> {
  const tRef = doc(collection(db, "teams"));
  const team: Omit<Team, "id"> = {
    name: p.teamName.trim(), ownerUid: uid, ownerName: p.ownerName.trim(), ownerTitle: "Overall Team Leader",
    checkInDeadline: "12:00", createdAt: Date.now(),
  };
  const b = writeBatch(db);
  b.set(tRef, team);
  b.set(memberRef(tRef.id, uid), {
    name: team.ownerName, officeId: null, role: "owner", status: "active", freeDay: "none", birthday: null, invite: null, joinedAt: Date.now(),
  });
  p.offices.map((n) => n.trim()).filter(Boolean).forEach((name, i) => {
    const oRef = doc(officesCol(tRef.id));
    const code = newCode();
    const office = { name, leaderTitle: `${name} Team Leader`, order: i, memberCode: code };
    b.set(oRef, office);
    b.set(inviteRef(code), inviteData("member", code, { ...team, id: tRef.id }, { ...office, id: oRef.id }, uid, null));
  });
  b.set(pointerRef(uid), { teamId: tRef.id });
  await b.commit();
  return tRef.id;
}

export async function addOffice(uid: string, team: Team, name: string, order: number) {
  const oRef = doc(officesCol(team.id));
  const code = newCode();
  const office = { name: name.trim(), leaderTitle: `${name.trim()} Team Leader`, order, memberCode: code };
  const b = writeBatch(db);
  b.set(oRef, office);
  b.set(inviteRef(code), inviteData("member", code, team, { ...office, id: oRef.id }, uid, null));
  await b.commit();
}

export function updateTeam(teamId: string, patch: Partial<Pick<Team, "name" | "ownerName" | "ownerTitle" | "checkInDeadline">>) {
  return updateDoc(teamRef(teamId), patch);
}

export function updateOffice(teamId: string, officeId: string, patch: Partial<Pick<Office, "name" | "leaderTitle">>) {
  return updateDoc(officeRef(teamId, officeId), patch);
}

/** A new member code for an office; the old one stops working. */
export async function resetMemberCode(uid: string, team: Team, office: Office): Promise<string> {
  const code = newCode();
  const b = writeBatch(db);
  if (office.memberCode) b.delete(inviteRef(office.memberCode));
  b.set(inviteRef(code), inviteData("member", code, team, office, uid, null));
  b.update(officeRef(team.id, office.id), { memberCode: code });
  await b.commit();
  return code;
}

/** A one-time code that makes whoever uses it this office's team leader. */
export async function createLeaderInvite(uid: string, team: Team, office: Office): Promise<string> {
  const code = newCode(12);
  await setDoc(inviteRef(code), inviteData("leader", code, team, office, uid, Date.now() + LEADER_INVITE_DAYS * 86_400_000));
  return code;
}

// ---------- Joining ----------

export type LookupResult = { ok: true; invite: Invite } | { ok: false; reason: "notFound" | "used" | "expired" };

export async function lookupInvite(code: string): Promise<LookupResult> {
  const c = normalizeCode(code);
  if (c.length < 9) return { ok: false, reason: "notFound" };
  const s = await getDoc(inviteRef(c));
  if (!s.exists()) return { ok: false, reason: "notFound" };
  const invite = s.data() as Invite;
  if (invite.kind === "leader" && invite.usedBy) return { ok: false, reason: "used" };
  if (invite.expiresAt && invite.expiresAt < Date.now()) return { ok: false, reason: "expired" };
  return { ok: true, invite };
}

/** Members wait for approval; someone using a leader invite joins straight away as that office's leader. */
export async function joinTeam(uid: string, invite: Invite, p: Profile) {
  const leader = invite.kind === "leader";
  const b = writeBatch(db);
  b.set(memberRef(invite.teamId, uid), {
    name: p.name.trim(), officeId: invite.officeId, role: leader ? "leader" : "member", status: leader ? "active" : "pending",
    freeDay: p.freeDay, birthday: p.birthday, invite: invite.code, joinedAt: Date.now(),
  });
  if (leader) b.update(inviteRef(invite.code), { usedBy: uid });
  b.set(pointerRef(uid), { teamId: invite.teamId });
  await b.commit();
  // Separate write: it's your own private record, allowed once your member record exists.
  if (p.whatsapp.trim()) await setDoc(contactRef(invite.teamId, uid), { whatsapp: p.whatsapp.trim() });
}

/** Leave the team (or cancel a request). Your own tasks and history stay yours. */
export async function leaveTeam(uid: string, teamId: string) {
  await deleteDoc(contactRef(teamId, uid)).catch(() => {});
  await deleteDoc(memberRef(teamId, uid)).catch(() => {});
  await deleteDoc(pointerRef(uid));
}

/** After being removed or declined: forget the team. */
export function clearTeam(uid: string) {
  return deleteDoc(pointerRef(uid));
}

export function updateProfile(teamId: string, uid: string, p: Pick<Profile, "name" | "freeDay" | "birthday">) {
  return updateDoc(memberRef(teamId, uid), { name: p.name.trim(), freeDay: p.freeDay, birthday: p.birthday });
}

export function saveWhatsapp(teamId: string, uid: string, whatsapp: string) {
  return whatsapp.trim() ? setDoc(contactRef(teamId, uid), { whatsapp: whatsapp.trim() }) : deleteDoc(contactRef(teamId, uid));
}

// ---------- Managing members (leaders) ----------

export function approve(teamId: string, uid: string) {
  return updateDoc(memberRef(teamId, uid), { status: "active", joinedAt: Date.now() });
}

/** Decline a request or remove a member. */
export async function removeMember(teamId: string, uid: string) {
  await deleteDoc(contactRef(teamId, uid)).catch(() => {});
  await deleteDoc(memberRef(teamId, uid));
}

/** Owner only: make someone an office's team leader or a member, or move them to another office. */
export function setRole(teamId: string, uid: string, role: "leader" | "member", officeId: string) {
  return updateDoc(memberRef(teamId, uid), { role, officeId });
}

// ---------- Sharing ----------

export function memberInviteText(team: Team, office: Office, code: string) {
  return `You're invited to join ${team.name} · ${office.name} on LumiTrack.\n\n` +
    `Tap this link to install the app and join:\n${joinLink(code)}\n\n` +
    `Or, in the app, go to Settings → Team → Join a team and enter this code: ${code}\n\n` +
    `Your request will be approved by ${office.leaderTitle} or ${team.ownerName}.`;
}

export function leaderInviteText(team: Team, office: Office, code: string) {
  return `You're invited to be ${office.leaderTitle} in ${team.name} on LumiTrack.\n\n` +
    `Tap this link to install the app and join:\n${joinLink(code)}\n\n` +
    `Or, in the app, go to Settings → Team → Join a team and enter this code: ${code}\n\n` +
    `This invite is just for you. It works once and expires in ${LEADER_INVITE_DAYS} days.`;
}

/** A WhatsApp link that opens a chat picker (or a chat with `phone`) with the text typed in. */
export function whatsappLink(text: string, phone?: string) {
  const to = phone ? phone.replace(/[^0-9]/g, "") : "";
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}

/** Opens a web link (e.g. WhatsApp) outside the app. */
export function openExternal(url: string) {
  // In the Android app, navigating to an outside link hands it to the phone (WhatsApp, the browser);
  // on the desktop, window.open goes to the default browser.
  if ((window as { Capacitor?: { getPlatform(): string } }).Capacitor?.getPlatform() === "android") window.location.href = url;
  else window.open(url, "_blank", "noopener");
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export const FREE_DAYS: { id: FreeDay; label: string }[] = [
  { id: "sat", label: "Saturday" },
  { id: "sun", label: "Sunday" },
  { id: "none", label: "None" },
];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const monthNames = MONTHS;
/** "03-14" → "14 Mar" */
export function birthdayLabel(b: string | null) {
  if (!b) return "";
  const [m, d] = b.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}
