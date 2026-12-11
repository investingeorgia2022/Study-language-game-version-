// XP, daily streak, goals and badges per profile, saved in this browser.
import { useSyncExternalStore } from "react";
import { scheduleLearningCloudPush } from "./learning-sync";

export type Activity = "quiz" | "scramble" | "cloze" | "pronounce" | "roots" | "alphabet" | "coach" | "write" | "mission" | "exchange" | "chat" | "correct" | "walk" | "read" | "lesson" | "arcade" | "wordquest";
/** roots = verified root families explored (for the root tree); missions = mission id → day it was last completed. */
export type ProgressState = { xp: number; days: Record<string, { xp: number; acts: Partial<Record<Activity, number>> }>; badges: string[]; roots?: string[]; missions?: Record<string, string> };
export type ProgressStore = Record<string, ProgressState>;
type Store = ProgressStore;
const KEY = "lv.progress";
const EMPTY: ProgressState = { xp: 0, days: {}, badges: [] };
let store: Store = {};
let loaded = false;
const subs = new Set<() => void>();

export const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/** Consecutive active days ending today (or yesterday if today has no activity yet). */
export function streak(days: ProgressState["days"], now = Date.now()): number {
  let t = now; let n = 0;
  if (!days[dayKey(t)]?.xp) t -= 86_400_000;
  while (days[dayKey(t)]?.xp) { n++; t -= 86_400_000; }
  return n;
}
export const level = (xp: number) => Math.floor(Math.sqrt(xp / 50)) + 1;
export const levelFloor = (lv: number) => (lv - 1) ** 2 * 50;

export const BADGES = [
  { id: "first", label: "პირველი ნაბიჯი", hint: "პირველი სავარჯიშო", test: (s: ProgressState) => s.xp > 0 },
  { id: "streak3", label: "3 დღე ზედიზედ", hint: "3-დღიანი სერია", test: (s: ProgressState) => streak(s.days) >= 3 },
  { id: "streak7", label: "კვირის ჩემპიონი", hint: "7-დღიანი სერია", test: (s: ProgressState) => streak(s.days) >= 7 },
  { id: "xp500", label: "500 XP", hint: "დააგროვე 500 XP", test: (s: ProgressState) => s.xp >= 500 },
  { id: "speaker", label: "მოლაპარაკე", hint: "10 სწორი გამოთქმა", test: (s: ProgressState) => total(s, "pronounce") >= 10 },
  { id: "rooter", label: "ფესვების მკვლევარი", hint: "5 ფესვის ანალიზი", test: (s: ProgressState) => total(s, "roots") >= 5 },
  { id: "exchange1", label: "პირველი გაცვლა", hint: "დაასრულე პირველი გაცვლითი სესია", test: (s: ProgressState) => total(s, "exchange") >= 1 },
  { id: "teacher", label: "სანიმუშო მასწავლებელი", hint: "გაუსწორე პარტნიორს 10 შეცდომა", test: (s: ProgressState) => total(s, "correct") >= 10 },
  { id: "dialogs10", label: "10 დიალოგი", hint: "დაასრულე 10 გაცვლითი სესია", test: (s: ProgressState) => total(s, "exchange") >= 10 },
] as const;
function total(s: ProgressState, a: Activity) { return Object.values(s.days).reduce((n, d) => n + (d.acts[a] ?? 0), 0); }

export const GOALS: { act: Activity; target: number; label: string }[] = [
  { act: "quiz", target: 10, label: "უპასუხე 10 კითხვას" },
  { act: "pronounce", target: 5, label: "წარმოთქვი 5 სიტყვა" },
  { act: "roots", target: 1, label: "გააანალიზე 1 ფესვი" },
];

/** Today's goals with what is done so far, and the share of the daily goal reached (0–100). */
export function dailyGoals(s: ProgressState, now = Date.now()) {
  const acts = s.days[dayKey(now)]?.acts ?? {};
  const items = GOALS.map((g) => ({ ...g, done: Math.min(g.target, acts[g.act] ?? 0) }));
  return { items, pct: Math.round((items.reduce((n, g) => n + g.done / g.target, 0) / items.length) * 100) };
}

export const ACTIVITY_LABEL: Record<Activity, string> = { quiz: "ვიქტორინა", scramble: "ასოების აწყობა", cloze: "გამოტოვებული სიტყვა", pronounce: "გამოთქმა", roots: "ფესვები", alphabet: "ანბანი", coach: "ხმამაღლა კითხვა", write: "ასოების წერა", mission: "მისიები", exchange: "გაცვლითი სესია", chat: "ჩათის შეტყობინება", correct: "შეცდომის გასწორება", walk: "აუდიო გასეირნება", read: "კითხვა", lesson: "გაკვეთილი", arcade: "ინტერაქტიული თამაში", wordquest: "WordQuest" };

/** Practice in the last 7 days (oldest first, ending today): XP per day, the total, active days and exercises done per activity. */
export function weekSummary(s: ProgressState, now = Date.now()) {
  const days = Array.from({ length: 7 }, (_, i) => { const date = dayKey(now - (6 - i) * 86_400_000); return { date, xp: s.days[date]?.xp ?? 0 }; });
  const acts: Partial<Record<Activity, number>> = {};
  for (const d of days) for (const [a, n] of Object.entries(s.days[d.date]?.acts ?? {})) acts[a as Activity] = (acts[a as Activity] ?? 0) + n;
  return { days, xp: days.reduce((n, d) => n + d.xp, 0), activeDays: days.filter((d) => d.xp > 0).length, acts };
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try { store = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Store; } catch { store = {}; }
}
export function getProgress(pid: string): ProgressState { load(); return store[pid] ?? EMPTY; }
export function getAllProgressStore(): Store { load(); return store; }

export function mergeProgressStates(a: ProgressState, b: ProgressState): ProgressState {
  const days: ProgressState["days"] = {};
  const dayKeys = new Set([...Object.keys(a.days ?? {}), ...Object.keys(b.days ?? {})]);
  for (const k of dayKeys) {
    const da = a.days?.[k];
    const db = b.days?.[k];
    const acts: Partial<Record<Activity, number>> = {};
    const actKeys = new Set([...Object.keys(da?.acts ?? {}), ...Object.keys(db?.acts ?? {})]);
    for (const act of actKeys) {
      acts[act as Activity] = Math.max(da?.acts?.[act as Activity] ?? 0, db?.acts?.[act as Activity] ?? 0);
    }
    days[k] = { xp: Math.max(da?.xp ?? 0, db?.xp ?? 0), acts };
  }
  const daysXp = Object.values(days).reduce((sum, d) => sum + (d.xp ?? 0), 0);
  const badges = [...new Set([...(a.badges ?? []), ...(b.badges ?? [])])];
  const roots = [...new Set([...(a.roots ?? []), ...(b.roots ?? [])])];
  const missions: Record<string, string> = {};
  for (const mId of new Set([...Object.keys(a.missions ?? {}), ...Object.keys(b.missions ?? {})])) {
    const ma = a.missions?.[mId];
    const mb = b.missions?.[mId];
    missions[mId] = ma && mb ? (ma >= mb ? ma : mb) : (ma ?? mb)!;
  }
  const merged: ProgressState = {
    xp: Math.max(a.xp ?? 0, b.xp ?? 0, daysXp),
    days,
    badges,
    ...(roots.length ? { roots } : {}),
    ...(Object.keys(missions).length ? { missions } : {}),
  };
  const unlocked = BADGES.filter((badge) => !merged.badges.includes(badge.id) && badge.test(merged)).map((badge) => badge.id);
  if (unlocked.length) merged.badges = [...merged.badges, ...unlocked];
  return merged;
}

export function mergeProgressStore(localStore: Store, remoteStore: Store): Store {
  const merged: Store = {};
  for (const pid of new Set([...Object.keys(localStore), ...Object.keys(remoteStore)])) {
    const la = localStore[pid];
    const rb = remoteStore[pid];
    merged[pid] = la && rb ? mergeProgressStates(la, rb) : (la ?? rb ?? EMPTY);
  }
  return merged;
}

export function replaceProgressStore(next: Store) {
  load();
  store = next;
  if (typeof window !== "undefined") {
    localStorage.setItem(KEY, JSON.stringify(store));
  }
  subs.forEach((f) => f());
}

/** Pure reducer: add XP for an activity and unlock any newly earned badges. */
export function applyXp(s: ProgressState, act: Activity, xp: number, now = Date.now()): { next: ProgressState; unlocked: string[] } {
  const k = dayKey(now);
  const d = s.days[k] ?? { xp: 0, acts: {} };
  const next: ProgressState = { ...s, xp: s.xp + xp, days: { ...s.days, [k]: { xp: d.xp + xp, acts: { ...d.acts, [act]: (d.acts[act] ?? 0) + 1 } } } };
  const unlocked = BADGES.filter((b) => !s.badges.includes(b.id) && b.test(next)).map((b) => b.id);
  next.badges = [...s.badges, ...unlocked];
  return { next, unlocked };
}
export function earn(pid: string, act: Activity, xp: number): string[] {
  const { next, unlocked } = applyXp(getProgress(pid), act, xp);
  patch(pid, next);
  return unlocked;
}
function patch(pid: string, next: ProgressState) {
  store = { ...store, [pid]: next };
  if (typeof window !== "undefined") {
    localStorage.setItem(KEY, JSON.stringify(store));
  }
  subs.forEach((f) => f());
  scheduleLearningCloudPush();
}
/** Remember a root family the learner explored, so the root tree can grow a branch for it. */
export function learnRoot(pid: string, letters: string) {
  const s = getProgress(pid);
  if (!s.roots?.includes(letters)) patch(pid, { ...s, roots: [...(s.roots ?? []), letters] });
}

const DAY = 86_400_000;
/** Day key of the Sunday that starts the week containing `now`. */
export function weekStartKey(now = Date.now()) { return dayKey(now - new Date(now).getDay() * DAY); }
/** A real-life mission counts as done until the week ends. */
export function missionDone(s: ProgressState, id: string, now = Date.now()) { const d = s.missions?.[id]; return d !== undefined && d >= weekStartKey(now); }
export function completeMission(pid: string, id: string, now = Date.now()) {
  const s = getProgress(pid);
  patch(pid, { ...s, missions: { ...s.missions, [id]: dayKey(now) } });
}

export const FAMILY_WEEK_XP = 300;
/** Shared family goal: XP of all profiles this week, and days on which at least two of them practised. */
export function familyMission(states: ProgressState[], now = Date.now(), target = FAMILY_WEEK_XP) {
  const start = weekStartKey(now), end = dayKey(now);
  let weekXp = 0;
  for (const s of states) for (const [k, d] of Object.entries(s.days)) if (k >= start && k <= end) weekXp += d.xp;
  const together = (k: string) => states.filter((s) => (s.days[k]?.xp ?? 0) > 0).length >= 2;
  let t = now, run = 0;
  if (!together(dayKey(t))) t -= DAY;
  while (together(dayKey(t))) { run++; t -= DAY; }
  // Longest run ever: walk every day from the first recorded one.
  const first = states.flatMap((s) => Object.keys(s.days)).sort()[0];
  let best = 0;
  if (first) {
    const [y, m, d] = first.split("-").map(Number);
    let cur = 0;
    for (let x = new Date(y ?? 0, (m ?? 1) - 1, d ?? 1, 12).getTime(); dayKey(x) <= end; x += DAY) { cur = together(dayKey(x)) ? cur + 1 : 0; best = Math.max(best, cur); }
  }
  return { weekXp, target, pct: Math.min(100, Math.round((weekXp / target) * 100)), together: run, best, badge: best >= 7 };
}

export function useProgress(pid: string): ProgressState {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => getProgress(pid), () => EMPTY);
}
/** Progress of several profiles at once (family goal). */
export function useAllProgress(pids: string[]): ProgressState[] {
  useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => store, () => store);
  return pids.map((p) => getProgress(p));
}
