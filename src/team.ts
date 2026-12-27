// Teams: an owner (overall team leader), offices with their own team leaders, and members.
// Firestore layout and who may do what: see firestore.rules.
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  CollectionReference, DocumentReference, DocumentSnapshot, Query, QuerySnapshot, collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, query,
  setDoc, updateDoc, where, writeBatch,
} from "firebase/firestore";
import { BoardEntry, MemberStatus, expectedLine, lineUpdates, sameLine, waNumber } from "./logic";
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
  /** Monday the team's first 12 weeks start; later ones follow every 12 weeks. Unset = DEFAULT_TEAM_START. */
  twelveStart?: string;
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
  /** Your own sponsor code (people you sponsor type it in). */
  sponsorCode?: string;
  /** Your sponsor: asked (pending) until they accept. Once accepted, only the owner changes it. */
  sponsorUid?: string | null;
  sponsorStatus?: "pending" | "accepted" | null;
  /** Everyone above you: your sponsor, their sponsor, and so on. They can all see your day. */
  sponsorLine?: string[];
  sponsorVia?: string | null;
}

export interface Invite {
  code: string;
  kind: "member" | "leader" | "sponsor";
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
        subs.push(listen(photosCol(teamId), (ps) => setPhotos(Object.fromEntries(ps.docs.map((d) => [d.id, d.data().data as string])))));
      }
    }, () => patch({ me: null, loaded: true })));
    subs.push(listen(teamRef(teamId), (s) => patch({ team: s.exists() ? ({ ...(s.data() as Omit<Team, "id">), id: s.id }) : null })));
    subs.push(listen(officesCol(teamId), (s) =>
      patch({ offices: s.docs.map((d) => ({ ...(d.data() as Omit<Office, "id">), id: d.id })).sort((a, b) => a.order - b.order) })));
    subs.push(listen(contactRef(teamId, uid), (s) => patch({ whatsapp: (s.data()?.whatsapp as string) ?? "" })));
    // Your own photo, also while you wait for approval (the whole list comes once you're in).
    subs.push(listen(photoRef(teamId, uid), (s) => { if (!othersOn) setPhotos(s.exists() ? { [uid]: s.data()!.data as string } : {}); }));
    return () => { subs.forEach((u) => u()); setPhotos({}); };
  }, [uid, teamId]);

  return state;
}

/** Listens to one member's WhatsApp number (leaders only); null while loading. */
export function useContact(teamId: string, uid: string | null): string | null {
  const [n, setN] = useState<string | null>(null);
  useEffect(() => {
    setN(null);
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

export function updateTeam(teamId: string, patch: Partial<Pick<Team, "name" | "ownerName" | "ownerTitle" | "checkInDeadline" | "twelveStart">>) {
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

export type LookupResult = { ok: true; invite: Invite } | { ok: false; reason: "notFound" | "used" | "expired" | "sponsor" };

export async function lookupInvite(code: string): Promise<LookupResult> {
  const c = normalizeCode(code);
  if (c.length < 9) return { ok: false, reason: "notFound" };
  const s = await getDoc(inviteRef(c));
  if (!s.exists()) return { ok: false, reason: "notFound" };
  const invite = s.data() as Invite;
  if (invite.kind === "sponsor") return { ok: false, reason: "sponsor" };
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
export async function leaveTeam(uid: string, teamId: string, sponsorCode?: string) {
  if (sponsorCode) await deleteDoc(inviteRef(sponsorCode)).catch(() => {});
  await deleteDoc(contactRef(teamId, uid)).catch(() => {});
  await deleteDoc(photoRef(teamId, uid)).catch(() => {});
  await deleteDoc(doc(db, "teams", teamId, "board", uid)).catch(() => {});
  await deleteDoc(doc(db, "teams", teamId, "status", uid)).catch(() => {});
  await deleteDoc(memberRef(teamId, uid)).catch(() => {});
  await removeAssignedItems(uid, teamId);
  await deleteDoc(pointerRef(uid));
}

/** Once you're out of a team, the tasks and goals its leaders gave you are removed from your lists. */
async function removeAssignedItems(uid: string, teamId: string) {
  for (const c of ["tasks", "goals"]) {
    const s = await getDocs(query(collection(db, "users", uid, c), where("teamId", "==", teamId))).catch(() => null);
    await Promise.all((s?.docs ?? []).map((d) => deleteDoc(d.ref).catch(() => {})));
  }
}

/** After being removed or declined: forget the team. */
export async function clearTeam(uid: string, teamId: string | null) {
  if (teamId) await removeAssignedItems(uid, teamId);
  await deleteDoc(pointerRef(uid));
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
export async function removeMember(teamId: string, uid: string, members: Member[] = []) {
  await deleteDoc(contactRef(teamId, uid)).catch(() => {});
  await deleteDoc(photoRef(teamId, uid)).catch(() => {});
  await deleteDoc(doc(db, "teams", teamId, "board", uid)).catch(() => {});
  await deleteDoc(statusRef(teamId, uid)).catch(() => {});
  await deleteDoc(memberRef(teamId, uid));
  // The people they sponsored no longer have a sponsor (the owner can give them a new one).
  for (const m of members.filter((x) => x.sponsorUid === uid)) {
    await updateDoc(memberRef(teamId, m.uid), NO_SPONSOR).catch(() => {});
    await fixLinesBelow(teamId, m.uid, [], members.filter((x) => x.uid !== uid).map((x) => (x.uid === m.uid ? { ...x, ...NO_SPONSOR } : x)));
  }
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
  const to = phone ? waNumber(phone) : "";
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

// ---------- Dashboard status ----------

const statusRef = (t: string, uid: string) => doc(db, "teams", t, "status", uid);

/** Saves your check-in status for the dashboard. */
export function saveStatus(teamId: string, uid: string, s: MemberStatus) {
  return setDoc(statusRef(teamId, uid), s);
}

/** Everyone's status in the offices you lead (the owner sees all). */
export function useStatuses(teamId: string | null, me: Member | null): Record<string, MemberStatus> {
  const [out, setOut] = useState<Record<string, MemberStatus>>({});
  const owner = me?.role === "owner";
  const office = me?.officeId ?? null;
  const leads = isLeader(me);
  useEffect(() => {
    setOut({});
    if (!teamId || !leads) return;
    const col = collection(db, "teams", teamId, "status");
    const q = owner ? col : query(col, where("officeId", "==", office));
    return listenQuery(q, (s) => {
      const m: Record<string, MemberStatus> = {};
      s.docs.forEach((d) => (m[d.id] = d.data() as MemberStatus));
      setOut(m);
    });
  }, [teamId, owner, office, leads]);
  return out;
}

function listenQuery(q: Query, next: (s: QuerySnapshot) => void): () => void {
  let stop = () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  let delay = 1000;
  const start = () => {
    stop = onSnapshot(q, (s) => { delay = 1000; next(s); }, () => {
      if (!closed) timer = setTimeout(start, delay);
      delay = Math.min(delay * 2, 30_000);
    });
  };
  start();
  return () => { closed = true; clearTimeout(timer); stop(); };
}

// ---------- Assigning tasks and weekly goals ----------

export interface Assignment {
  id: string;
  kind: "task" | "goal";
  title: string;
  by: string;
  fromLabel: string;
  recipients: string[];
  /** Tasks: the day (or first day), and repeat weekdays. Goals: the week and how many times. */
  date: string | null;
  repeatDays: number[] | null;
  weekStart: string | null;
  target: number | null;
  repeat: boolean;
  createdAt: number;
}

/** How you appear on tasks you assign: your badge title. */
export function fromLabelFor(me: Member, team: Team, offices: Office[]): string {
  if (me.role === "owner") return team.ownerName;
  return offices.find((o) => o.id === me.officeId)?.leaderTitle ?? me.name;
}

export async function assign(teamId: string, me: Member, label: string, a: Omit<Assignment, "id" | "by" | "fromLabel" | "createdAt">): Promise<string> {
  const ref = doc(collection(db, "teams", teamId, "assignments"));
  const now = Date.now();
  const tag = { assignedBy: ref.id, by: me.uid, fromLabel: label, teamId };
  await setDoc(ref, { ...a, by: me.uid, fromLabel: label, createdAt: now });
  // One write per member: each is checked by the rules on its own (a big batch would exceed their limits).
  await Promise.all(a.recipients.map((uid) => {
    const target = doc(db, "users", uid, a.kind === "task" ? "tasks" : "goals", ref.id);
    return a.kind === "task"
      ? setDoc(target, {
          title: a.title, starred: false, order: -1, date: a.date, repeatDays: a.repeatDays, done: false, doneDate: null, doneDates: [],
          createdAt: now, ...tag,
        })
      : setDoc(target, {
          title: a.title, target: a.target ?? 1, weekStart: a.weekStart, repeat: a.repeat, count: 0, doneWeek: null, counts: {},
          order: -1, createdAt: now, ...tag,
        });
  }));
  return ref.id;
}

/** Takes an assignment back: removes it from everyone's lists. */
export async function unassign(teamId: string, a: Assignment) {
  await Promise.all(a.recipients.map((uid) =>
    deleteDoc(doc(db, "users", uid, a.kind === "task" ? "tasks" : "goals", a.id)).catch(() => {})));
  await deleteDoc(doc(db, "teams", teamId, "assignments", a.id));
}

/** Leaders get every assignment; anyone else (a sponsor) gets the ones they made. */
export function useAssignments(teamId: string | null, leads: boolean, uid?: string): Assignment[] {
  const [list, setList] = useState<Assignment[]>([]);
  useEffect(() => {
    if (!teamId || (!leads && !uid)) return;
    const col = collection(db, "teams", teamId, "assignments");
    return listenQuery(leads ? query(col) : query(col, where("by", "==", uid)), (s) =>
      setList(s.docs.map((d) => ({ ...(d.data() as Omit<Assignment, "id">), id: d.id })).sort((a, b) => b.createdAt - a.createdAt)));
  }, [teamId, leads, uid]);
  return list;
}

/** Each recipient's copy of an assignment (to see who has done it). */
export async function assignmentCopies(a: Assignment): Promise<Record<string, Record<string, unknown> | null>> {
  const out: Record<string, Record<string, unknown> | null> = {};
  await Promise.all(a.recipients.map(async (uid) => {
    try {
      const s = await getDoc(doc(db, "users", uid, a.kind === "task" ? "tasks" : "goals", a.id));
      out[uid] = s.exists() ? s.data() : null;
    } catch {
      out[uid] = null; // no longer in your office
    }
  }));
  return out;
}

// ---------- Announcements and upcoming events ----------

export interface Post {
  id: string;
  title: string;
  body: string;
  /** null: the whole team. */
  officeId: string | null;
  by: string;
  fromLabel: string;
  createdAt: number;
}
export type Announcement = Post;
export interface TeamEvent extends Post {
  day: string;
  time: string | null;
}

/** Posts this person can see: the owner sees all; others see whole-team posts and their office's. */
function useVisible<T extends Post>(teamId: string | null, me: Member | null, coll: "announcements" | "events"): T[] {
  const [out, setOut] = useState<T[]>([]);
  const active = me?.status === "active";
  const owner = me?.role === "owner";
  const office = me?.officeId ?? null;
  useEffect(() => {
    setOut([]);
    if (!teamId || !active) return;
    const col = collection(db, "teams", teamId, coll);
    const parts: Record<string, T[]> = {};
    const publish = () => setOut(Object.values(parts).flat().sort((a, b) => b.createdAt - a.createdAt));
    const read = (key: string) => (s: QuerySnapshot) => { parts[key] = s.docs.map((d) => ({ ...(d.data() as Omit<T, "id">), id: d.id }) as T); publish(); };
    if (owner) return listenQuery(col, read("all"));
    const stops = [listenQuery(query(col, where("officeId", "==", null)), read("team"))];
    if (office) stops.push(listenQuery(query(col, where("officeId", "==", office)), read("office")));
    return () => stops.forEach((f) => f());
  }, [teamId, active, owner, office, coll]);
  return out;
}
export const useAnnouncements = (teamId: string | null, me: Member | null) => useVisible<Announcement>(teamId, me, "announcements");
export const useEvents = (teamId: string | null, me: Member | null) => useVisible<TeamEvent>(teamId, me, "events");

export function postAnnouncement(teamId: string, p: Omit<Announcement, "id" | "createdAt">) {
  return setDoc(doc(collection(db, "teams", teamId, "announcements")), { ...p, createdAt: Date.now() });
}
export function deleteAnnouncement(teamId: string, id: string) {
  return deleteDoc(doc(db, "teams", teamId, "announcements", id));
}
export function postEvent(teamId: string, p: Omit<TeamEvent, "id" | "createdAt">) {
  return setDoc(doc(collection(db, "teams", teamId, "events")), { ...p, createdAt: Date.now() });
}
export function deleteEvent(teamId: string, id: string) {
  return deleteDoc(doc(db, "teams", teamId, "events", id));
}

const seenRef = (t: string, a: string, uid: string) => doc(db, "teams", t, "announcements", a, "seen", uid);

/** Whether I've marked this announcement as seen (null while loading). */
export function useSeenByMe(teamId: string, annId: string, uid: string): boolean | null {
  const [seen, setSeen] = useState<boolean | null>(null);
  useEffect(() => onSnapshot(seenRef(teamId, annId, uid), (d) => setSeen(d.exists()), () => setSeen(false)), [teamId, annId, uid]);
  return seen;
}
export function markSeen(teamId: string, annId: string, uid: string) {
  return setDoc(seenRef(teamId, annId, uid), { at: Date.now() }).catch(() => {});
}
/** Who has seen an announcement (for its poster and leaders). */
export function useSeenBy(teamId: string, annId: string): string[] {
  const [uids, setUids] = useState<string[]>([]);
  useEffect(() => listenQuery(collection(db, "teams", teamId, "announcements", annId, "seen"), (s) => setUids(s.docs.map((d) => d.id))), [teamId, annId]);
  return uids;
}

/** The members a post is for: everyone active (or that office's members), apart from whoever posted it. */
export function audienceOf(p: Pick<Post, "officeId" | "by">, members: Member[]): Member[] {
  return members.filter((m) => m.status === "active" && m.uid !== p.by && m.role !== "owner" && (p.officeId == null || m.officeId === p.officeId));
}

// ---------- Birthdays: 🎉 Celebrate ----------

const cheersCol = (t: string) => collection(db, "teams", t, "cheers");

/** Who celebrated me today. */
export function useCheersForMe(teamId: string | null, uid: string, day: string, enabled: boolean): { from: string; fromName: string }[] {
  const [list, setList] = useState<{ from: string; fromName: string }[]>([]);
  useEffect(() => {
    setList([]);
    if (!teamId || !enabled) return;
    return listenQuery(query(cheersCol(teamId), where("to", "==", uid), where("day", "==", day)),
      (s) => setList(s.docs.map((d) => ({ from: d.data().from as string, fromName: (d.data().fromName as string) ?? "" }))));
  }, [teamId, uid, day, enabled]);
  return list;
}
/** Who I've celebrated today. */
export function useMyCheers(teamId: string | null, uid: string, day: string, enabled: boolean): string[] {
  const [to, setTo] = useState<string[]>([]);
  useEffect(() => {
    setTo([]);
    if (!teamId || !enabled) return;
    return listenQuery(query(cheersCol(teamId), where("from", "==", uid), where("day", "==", day)), (s) => setTo(s.docs.map((d) => d.data().to as string)));
  }, [teamId, uid, day, enabled]);
  return to;
}
export function cheer(teamId: string, me: Member, to: string, day: string) {
  return setDoc(doc(cheersCol(teamId), `${day}_${to}_${me.uid}`), { from: me.uid, to, day, fromName: me.name });
}

// ---------- Weekly leaderboard (opt-in) ----------

const boardRef = (t: string, uid: string) => doc(db, "teams", t, "board", uid);

export function useBoard(teamId: string | null, enabled: boolean): BoardEntry[] {
  const [out, setOut] = useState<BoardEntry[]>([]);
  useEffect(() => {
    setOut([]);
    if (!teamId || !enabled) return;
    return listenQuery(collection(db, "teams", teamId, "board"), (s) => setOut(s.docs.map((d) => ({ ...(d.data() as Omit<BoardEntry, "uid">), uid: d.id }))));
  }, [teamId, enabled]);
  return out;
}
/** Whether I'm on the leaderboard (null while loading). */
export function useOnBoard(teamId: string | null, uid: string): boolean | null {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    setOn(null);
    if (!teamId) return;
    return onSnapshot(boardRef(teamId, uid), (d) => setOn(d.exists()), () => setOn(false));
  }, [teamId, uid]);
  return on;
}
export function saveBoard(teamId: string, e: BoardEntry) {
  const { uid, ...rest } = e;
  return setDoc(boardRef(teamId, uid), { ...rest, updatedAt: Date.now() });
}
export function leaveBoard(teamId: string, uid: string) {
  return deleteDoc(boardRef(teamId, uid));
}

// ---------- Handing over the overall leader role ----------

/** The owner makes another active member the overall team leader, and becomes a leader or member of an office. */
export async function handOver(teamId: string, me: Member, to: Member, newOwnerName: string, myRole: "leader" | "member", myOfficeId: string) {
  const b = writeBatch(db);
  b.update(teamRef(teamId), { ownerUid: to.uid, ownerName: newOwnerName.trim() || to.name });
  b.update(memberRef(teamId, to.uid), { role: "owner", officeId: null });
  b.update(memberRef(teamId, me.uid), { role: myRole, officeId: myOfficeId });
  await b.commit();
}

// ---------- Sponsors ----------

const NO_SPONSOR = { sponsorUid: null, sponsorStatus: null, sponsorLine: [], sponsorVia: null };

/** Your sponsor code, made the first time you ask for it. */
export async function mySponsorCode(teamId: string, me: Member): Promise<string> {
  if (me.sponsorCode) return me.sponsorCode;
  for (let i = 0; i < 3; i++) {
    const code = newCode();
    if ((await getDoc(inviteRef(code)).catch(() => null))?.exists()) continue;
    const b = writeBatch(db);
    b.set(inviteRef(code), { code, kind: "sponsor", teamId, uid: me.uid, createdBy: me.uid, usedBy: null, expiresAt: null, createdAt: Date.now() });
    b.update(memberRef(teamId, me.uid), { sponsorCode: code });
    await b.commit();
    return code;
  }
  throw new Error("Couldn't make a code. Try again.");
}

export function sponsorCodeText(teamName: string, name: string, code: string) {
  return `Add me as your sponsor in LumiTrack 🤝\n\nOpen LumiTrack → Settings → My sponsor, and enter my code: ${code}\n\n— ${name}, ${teamName}`;
}

/** Ask the owner of a sponsor code to be your sponsor. Returns an error to show, or null when asked. */
export async function askSponsor(t: TeamState, input: string): Promise<string | null> {
  const me = t.me!;
  const code = normalizeCode(input);
  if (code.length < 9) return "Type the sponsor code your sponsor gave you.";
  const s = await getDoc(inviteRef(code)).catch(() => null);
  const inv = s?.exists() ? (s.data() as { kind: string; teamId: string; uid: string }) : null;
  if (!inv || inv.kind !== "sponsor") return "That code isn't a sponsor code. Check it with your sponsor.";
  if (inv.teamId !== t.teamId) return "That code is for a different team.";
  if (inv.uid === me.uid) return "That's your own code. Ask your sponsor for theirs.";
  const sponsor = t.members.find((m) => m.uid === inv.uid && m.status === "active");
  if (!sponsor) return "That person is no longer in the team.";
  if ((sponsor.sponsorLine ?? []).includes(me.uid)) return `${sponsor.name} is someone you sponsor (or in your line), so they can't be your sponsor.`;
  await updateDoc(memberRef(t.teamId!, me.uid), { sponsorUid: sponsor.uid, sponsorStatus: "pending", sponsorLine: [], sponsorVia: code });
  return null;
}

/** Withdraw a request that hasn't been accepted (or decline one, as the person asked). */
export function cancelSponsor(teamId: string, uid: string) {
  return updateDoc(memberRef(teamId, uid), NO_SPONSOR);
}

/** Accept someone's request: you (and everyone above you) can then see their day. */
export async function acceptSponsee(t: TeamState, m: Member) {
  const me = t.me!;
  const line = [me.uid, ...(me.sponsorLine ?? [])];
  await updateDoc(memberRef(t.teamId!, m.uid), { sponsorStatus: "accepted", sponsorLine: line });
  await fixLinesBelow(t.teamId!, m.uid, line, t.members.map((x) => (x.uid === m.uid ? { ...x, sponsorStatus: "accepted" as const, sponsorLine: line } : x)));
}

/** The owner: give someone a sponsor, change it, or remove it (sponsorUid null). */
export async function setSponsor(t: TeamState, m: Member, sponsorUid: string | null) {
  const s = sponsorUid ? t.members.find((x) => x.uid === sponsorUid) : null;
  const patch = s
    ? { sponsorUid: s.uid, sponsorStatus: "accepted" as const, sponsorLine: [s.uid, ...(s.sponsorLine ?? [])], sponsorVia: null }
    : NO_SPONSOR;
  await updateDoc(memberRef(t.teamId!, m.uid), patch);
  await fixLinesBelow(t.teamId!, m.uid, patch.sponsorLine, t.members.map((x) => (x.uid === m.uid ? { ...x, ...patch } : x)));
}

/** Brings the lines of everyone below `root` up to date, top down (each write is checked on its own). */
async function fixLinesBelow(teamId: string, root: string, rootLine: string[], members: Member[]) {
  for (const u of lineUpdates(root, rootLine, members)) {
    await updateDoc(memberRef(teamId, u.uid), { sponsorLine: u.line }).catch(() => {});
  }
}

/**
 * Keeps your own sponsor link healthy when you open the app: lets go of a sponsor who left the team,
 * and catches your line up if someone above you changed.
 */
export async function healMySponsor(t: TeamState) {
  const me = t.me;
  if (!me || me.status !== "active" || !t.teamId || !t.members.length) return;
  if (me.sponsorUid && !t.members.some((x) => x.uid === me.sponsorUid && x.status === "active")) {
    await updateDoc(memberRef(t.teamId, me.uid), NO_SPONSOR).catch(() => {});
    return;
  }
  const want = expectedLine(me, t.members);
  if (me.sponsorStatus === "accepted" && !sameLine(me.sponsorLine, want)) {
    await updateDoc(memberRef(t.teamId, me.uid), { sponsorLine: want }).catch(() => {});
  }
}

/** Each person's check-in status, one listener per person (for the people you sponsor). */
export function useStatusesOf(teamId: string | null, uids: string[]): Record<string, MemberStatus> {
  const [out, setOut] = useState<Record<string, MemberStatus>>({});
  const key = uids.join(",");
  useEffect(() => {
    setOut({});
    if (!teamId || !key) return;
    const subs = key.split(",").map((uid) => listen(statusRef(teamId, uid), (s) =>
      setOut((o) => { const n = { ...o }; if (s.exists()) n[uid] = s.data() as MemberStatus; else delete n[uid]; return n; })));
    return () => subs.forEach((u) => u());
  }, [teamId, key]);
  return out;
}

// ---------- Profile pictures ----------
// A small square JPEG (about 10 KB) stored as text in teams/{t}/photos/{uid}: the whole team can see it.

const photosCol = (t: string) => collection(db, "teams", t, "photos");
const photoRef = (t: string, uid: string) => doc(db, "teams", t, "photos", uid);
export const PHOTO_SIZE = 192;

let photos: Record<string, string> = {};
const photoListeners = new Set<() => void>();
function setPhotos(p: Record<string, string>) { photos = p; photoListeners.forEach((l) => l()); }
const subscribePhotos = (l: () => void) => { photoListeners.add(l); return () => { photoListeners.delete(l); }; };

/** A team member's photo (a data URL), or undefined if they haven't added one. */
export function usePhoto(uid: string | null | undefined): string | undefined {
  const map = useSyncExternalStore(subscribePhotos, () => photos);
  return uid ? map[uid] : undefined;
}

/** Shrinks a picked image to a centred square JPEG. */
export async function photoFromFile(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error("That file isn't a picture we can read.")); i.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement("canvas");
    c.width = c.height = PHOTO_SIZE;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE);
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
    for (const q of [0.82, 0.7, 0.55]) {
      const data = c.toDataURL("image/jpeg", q);
      if (data.length < 45000) return data;
    }
    throw new Error("That picture is too detailed. Try another one.");
  } finally { URL.revokeObjectURL(url); }
}

export function savePhoto(teamId: string, uid: string, data: string) {
  return setDoc(photoRef(teamId, uid), { data, at: Date.now() });
}
/** Remove your own photo, or (leaders and the owner) someone else's. */
export function removePhoto(teamId: string, uid: string) {
  return deleteDoc(photoRef(teamId, uid));
}
