import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { grammarAi, storyAi, transcribeClip, pronunciationAdvice } from './learning.server';
const lang = z.enum(['ka','en','he']);
export const explainGrammar = createServerFn({ method: 'POST' }).inputValidator((d) => z.object({ text: z.string().min(1).max(6000), word: z.string().max(100), target: lang }).parse(d)).handler(({ data }) => grammarAi(data.text, data.word, data.target));
export const generateStory = createServerFn({ method: 'POST' }).inputValidator((d) => z.object({ words: z.array(z.string().min(1).max(100)).min(1).max(20), language: lang, level: z.enum(['A1','A2','B1','B2','C1','C2']), topic: z.string().max(200) }).parse(d)).handler(({ data }) => storyAi(data.words, data.language, data.level, data.topic));
export const assessRecording = createServerFn({ method: 'POST' }).inputValidator((d) => z.object({ audio: z.string().min(1).max(8_000_000).regex(/^[A-Za-z0-9+/=]+$/), mime: z.enum(['audio/webm','audio/webm;codecs=opus','audio/mp4','audio/ogg','audio/ogg;codecs=opus']), language: lang, target: lang, expected: z.string().min(1).max(2000) }).parse(d)).handler(async ({ data }) => {
  const r = await transcribeClip(data.audio, data.mime, data.language);
  if (r.error || !r.transcript.trim()) return { transcript: r.transcript, tip: '', error: r.error ?? 'ჩანაწერში ხმა ვერ მოიძებნა.' };
  const advice = await pronunciationAdvice(data.expected, r.transcript, data.target);
  return { transcript: r.transcript, tip: advice.text, error: advice.error };
});
