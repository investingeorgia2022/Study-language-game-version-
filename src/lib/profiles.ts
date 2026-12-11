// Family profiles (parent + children) with daily learning stats, stored in this browser.
import { useSyncExternalStore } from "react";

export type Permissions = { aiTeacher: boolean; screen: boolean; library: boolean };
/** seconds = reading time, read = words read, words = words saved, reviews = SM-2 cards reviewed. */
export type DayStat = { seconds: number; words: number; reviews: number; read: number };
const ZERO: DayStat = { seconds: 0, words: 0, reviews: 0, read: 0 };
export type Profile = {
  id: string; name: string; kind: "parent" | "child"; ageGroup: "4-7" | "8-12" | "13-17" | "adult";
  dailyGoalMin: number; permissions: Permissions; stats: Record<string, DayStat>; lastActive: number;
};
type State = { profiles: Profile[]; activeId: string; pin: string | null };

const KEY = "lv.family";
const PARENT: Profile = { id: "parent", name: "მშობელი", kind: "parent", ageGroup: "adult", dailyGoalMin: 15, permissions: { aiTeacher: true, screen: true, library: true }, stats: {}, lastActive: 0 };
const DEFAULT: State = { profiles: [PARENT], activeId: "parent", pin: null };
let state: State = DEFAULT;
let loaded = false;
const subs = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try { const r = localStorage.getItem(KEY); if (r) state = { ...DEFAULT, ...(JSON.parse(r) as State) }; } catch { /* ignore */ }
}
function commit(next: State) { state = next; if (typeof window !== "undefined") { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ } } subs.forEach((f) => f()); }
const subscribe = (f: () => void) => { subs.add(f); return () => subs.delete(f); };

export type Family = State;
export const subscribeFamily = subscribe;
/** Replace everything (used by cloud sync). */
export function replaceFamily(next: State) { load(); commit({ ...DEFAULT, ...next }); }
export function getFamily(): State { load(); return state; }
export function useFamily(): State { return useSyncExternalStore(subscribe, getFamily, () => DEFAULT); }
export function getActiveProfile(): Profile { const s = getFamily(); return s.profiles.find((p) => p.id === s.activeId) ?? s.profiles[0] ?? PARENT; }
export function useActiveProfile(): Profile {
  const s = useFamily();
  return s.profiles.find((p) => p.id === s.activeId) ?? s.profiles[0] ?? PARENT;
}

export const today = (d = new Date()) => d.toISOString().slice(0, 10);

export function addChild(name: string, ageGroup: Profile["ageGroup"]) {
  const s = getFamily();
  const p: Profile = { id: `c${Date.now()}`, name, kind: "child", ageGroup, dailyGoalMin: 10, permissions: { aiTeacher: ageGroup !== "4-7", screen: false, library: true }, stats: {}, lastActive: 0 };
  commit({ ...s, profiles: [...s.profiles, p] });
}
export function updateProfile(id: string, patch: Partial<Profile>) {
  const s = getFamily();
  commit({ ...s, profiles: s.profiles.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
}
export function removeProfile(id: string) {
  const s = getFamily();
  if (id === "parent") return;
  commit({ ...s, profiles: s.profiles.filter((p) => p.id !== id), activeId: s.activeId === id ? "parent" : s.activeId });
}
export function setActive(id: string) { commit({ ...getFamily(), activeId: id }); }
export function setPin(pin: string | null) { commit({ ...getFamily(), pin }); }

export function bump(field: keyof DayStat, amount = 1) {
  const s = getFamily();
  const p = getActiveProfile();
  const d = today();
  const cur = { ...ZERO, ...p.stats[d] };
  const stats = { ...p.stats, [d]: { ...cur, [field]: cur[field] + amount } };
  commit({ ...s, profiles: s.profiles.map((x) => (x.id === p.id ? { ...x, stats, lastActive: Date.now() } : x)) });
}

/** Can the active profile use a feature? Parents always can. */
export function allowed(p: Profile, perm: keyof Permissions) { return p.kind === "parent" || p.permissions[perm]; }

export function lastDays(p: Profile, n = 7) {
  const out: { date: string; stat: DayStat }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = today(new Date(Date.now() - i * 86_400_000));
    out.push({ date: d, stat: { ...ZERO, ...p.stats[d] } });
  }
  return out;
}

// ---- Parental lock: a blocked feature opens for a short time after the parent PIN is entered. ----
export const UNLOCK_MS = 15 * 60_000;
/** Access rule: allowed by permission, or temporarily unlocked with the PIN until `unlockedUntil`. */
export function canAccess(p: Profile, perm: keyof Permissions, unlockedUntil = 0, now = Date.now()) {
  return allowed(p, perm) || unlockedUntil > now;
}
const unlocks = new Map<string, number>(); // memory only: a reload locks again
export function unlockedUntil(profileId: string, perm: keyof Permissions) { return unlocks.get(`${profileId}:${perm}`) ?? 0; }
/** Returns true and opens the feature for UNLOCK_MS when the PIN matches. */
export function unlockWithPin(perm: keyof Permissions, pin: string, now = Date.now()): boolean {
  const s = getFamily();
  if (!s.pin || pin !== s.pin) return false;
  unlocks.set(`${s.activeId}:${perm}`, now + UNLOCK_MS);
  return true;
}

// ---- Parent check for sensitive changes: once the PIN is entered, changes stay open for UNLOCK_MS. ----
let parentUntil = 0; // memory only: a reload asks again
/** True when no PIN is set, or the PIN was entered within the last UNLOCK_MS. */
export function parentVerified(now = Date.now()) { return !getFamily().pin || parentUntil > now; }
export function verifyParentPin(pin: string, now = Date.now()): boolean {
  const s = getFamily();
  if (!s.pin || pin !== s.pin) return false;
  parentUntil = now + UNLOCK_MS;
  return true;
}
