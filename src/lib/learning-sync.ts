// Client-side offline-first cloud sync coordinator for Vocabulary (SM-2) and Learning Progress.
import { supabase } from "@/integrations/supabase/client";
import { loadCloudLearningState, syncCloudLearningState } from "./learning-sync.functions";
import { getAllProgressStore, mergeProgressStore, replaceProgressStore } from "./progress";
import { getVocab, mergeVocab, replaceVocab } from "./vocab";

const PENDING_DELETE_KEY = "lv.vocab.deleted.v1";

type PendingDelete = { profileId: string; itemId: string };

let timer: ReturnType<typeof setTimeout> | null = null;
let hydrating = false;

function readPendingDeletes(): PendingDelete[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(PENDING_DELETE_KEY);
    return raw ? (JSON.parse(raw) as PendingDelete[]) : [];
  } catch {
    return [];
  }
}

function writePendingDeletes(list: PendingDelete[]) {
  if (typeof window === "undefined") return;
  try {
    if (list.length === 0) localStorage.removeItem(PENDING_DELETE_KEY);
    else localStorage.setItem(PENDING_DELETE_KEY, JSON.stringify(list));
  } catch {
    /* ignore storage quota errors */
  }
}

export function queueCloudVocabDelete(profileId: string, itemId: string) {
  if (typeof window === "undefined") return;
  const current = readPendingDeletes();
  if (!current.some((d) => d.profileId === profileId && d.itemId === itemId)) {
    writePendingDeletes([...current, { profileId, itemId }].slice(-200));
  }
  scheduleLearningCloudPush();
}

export async function pushLearningStateToCloud(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return false;
    const vocab = getVocab();
    const progressByProfile = getAllProgressStore();
    const deleted = readPendingDeletes();
    await syncCloudLearningState({
      data: {
        vocab: vocab.map((v) => ({ ...v, profileId: v.profileId ?? "parent" })),
        progressByProfile,
        ...(deleted.length ? { deletedVocabKeys: deleted } : {}),
      },
    });
    if (deleted.length) writePendingDeletes([]);
    return true;
  } catch {
    return false;
  }
}

export function scheduleLearningCloudPush() {
  if (typeof window === "undefined" || hydrating) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void pushLearningStateToCloud();
  }, 1500);
}

export async function hydrateLearningCloudSync(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return false;
    hydrating = true;
    const remote = await loadCloudLearningState();
    const pendingDeletes = readPendingDeletes();
    const deleteSet = new Set(pendingDeletes.map((d) => `${d.profileId}|${d.itemId}`));

    const filteredRemoteVocab = remote.vocab.filter(
      (v) => !deleteSet.has(`${v.profileId ?? "parent"}|${v.id}`),
    );
    const mergedVocab = mergeVocab(getVocab(), filteredRemoteVocab);
    const mergedProgress = mergeProgressStore(getAllProgressStore(), remote.progressByProfile);

    replaceVocab(mergedVocab);
    replaceProgressStore(mergedProgress);

    await syncCloudLearningState({
      data: {
        vocab: mergedVocab.map((v) => ({ ...v, profileId: v.profileId ?? "parent" })),
        progressByProfile: mergedProgress,
        ...(pendingDeletes.length ? { deletedVocabKeys: pendingDeletes } : {}),
      },
    });
    if (pendingDeletes.length) writePendingDeletes([]);
    return true;
  } catch {
    return false;
  } finally {
    hydrating = false;
  }
}
