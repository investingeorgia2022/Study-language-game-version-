// In-memory hand-off of confirmed text into the Reader (never persisted).
let pending: string | null = null;
export function sendToReader(text: string) { pending = text; }
export function takePendingText(): string | null { const t = pending; pending = null; return t; }
// Reader -> read-aloud coach in listen-then-repeat mode.
let shadow = false;
export function sendToShadow(text: string) { pending = text; shadow = true; }
export function takeShadow(): boolean { const s = shadow; shadow = false; return s; }
// Scanned or exchanged real-world text -> AI teacher role-play scene.
let scene: string | null = null;
let sceneTargetLang: "he" | "ka" | "en" | null = null;
export function sendScene(text: string, targetLang?: "he" | "ka" | "en") {
  scene = text;
  sceneTargetLang = targetLang ?? null;
}
export function takeScene(): string | null { const s = scene; scene = null; return s; }
export function takeSceneTargetLang(): "he" | "ka" | "en" | null {
  const l = sceneTargetLang;
  sceneTargetLang = null;
  return l;
}
// Scan / Read / Library -> Life-to-Lesson workflow.
export type LifeLessonDraft = {
  text: string;
  sourceType: "photo" | "pdf" | "document" | "text" | "audio";
  title?: string;
  languages?: string[];
  paragraphs?: { text: string; confidence?: number }[];
  previews?: string[];
};
let lifeDraft: LifeLessonDraft | null = null;
export function sendToLifeLesson(draft: LifeLessonDraft) { lifeDraft = draft; }
export function takeLifeLessonDraft(): LifeLessonDraft | null { const d = lifeDraft; lifeDraft = null; return d; }

