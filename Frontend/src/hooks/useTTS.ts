import { useCallback, useRef } from 'react';
import { BASE_URL } from '../services/apiConfig';

// ── Text → speakable chunks ───────────────────────────────────
// Every request has a fixed cost (connection + network) however short the text
// is, so tiny chunks finish playing before the next one arrives and you hear
// pauses. Longer chunks give the next request time to finish while one plays.
const FIRST_CHUNK_MIN = 120;     // characters, roughly 8 seconds of speech
const NEXT_CHUNK_MIN  = 260;     // characters
const LOOKAHEAD       = 4;       // fetch up to 4 chunks at the same time
const MAX_BUFFER_WAIT_MS = 3000; // most we wait for chunk 2 before speaking chunk 1
// To go back to one request per reply (no chunking), set both minimums to 100000.

function splitIntoChunks(text: string): string[] {
  const clean = text
    .replace(/[*#`_~]/g, '')                                          // markdown symbols
    .replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')  // emojis
    .replace(/[ \t]+/g, ' ')
    .trim();
  if (!clean) return [];

  // Split after . ! ? only when followed by whitespace, so "2.5kg" stays whole.
  // Newlines also split, which keeps numbered steps on their own line.
  const sentences = clean
    .replace(/([.!?]+)\s+/g, '$1\n')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  // Merge tiny pieces (like the "1." in a numbered list) into real chunks.
  const chunks: string[] = [];
  let buf = '';
  for (const s of sentences) {
    buf = buf ? `${buf} ${s}` : s;
    const min = chunks.length === 0 ? FIRST_CHUNK_MIN : NEXT_CHUNK_MIN;
    if (buf.length >= min) {
      chunks.push(buf);
      buf = '';
    }
  }
  if (buf) {
    if (chunks.length) chunks[chunks.length - 1] += ` ${buf}`;
    else chunks.push(buf);
  }
  return chunks;
}

// ── Ask the server for one chunk of audio ─────────────────────
async function fetchChunkUrl(
  text: string,
  language: string,
  signal: AbortSignal,
): Promise<string> {
  const token = localStorage.getItem('agf_token');

  const res = await fetch(`${BASE_URL}/voice/speak`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ text, language }),
    signal,
  });

  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) {
    throw new Error(data?.error ?? `Speech request failed (${res.status})`);
  }

  const bytes = Uint8Array.from(atob(data.audio), (c) => c.charCodeAt(0));
  return URL.createObjectURL(new Blob([bytes], { type: data.mimeType }));
}

// ── Last-resort voice built into the browser ──────────────────
function browserSpeak(text: string, onEnd?: () => void) {
  if (!('speechSynthesis' in window)) { onEnd?.(); return; }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const voices = window.speechSynthesis.getVoices();
  const voice =
    voices.find((v) => v.lang.replace('_', '-').toLowerCase() === 'en-ng') ??
    voices.find((v) => v.lang.toLowerCase().startsWith('en'));
  if (voice) { u.voice = voice; u.lang = voice.lang; } else { u.lang = 'en-NG'; }
  u.onend = () => onEnd?.();
  u.onerror = () => onEnd?.();
  window.speechSynthesis.speak(u);
}

export function useTTS() {
  const audioRef    = useRef<HTMLAudioElement | null>(null);
  const runRef      = useRef(0);                        // bumps on every speak/stop
  const abortRef    = useRef<AbortController | null>(null);
  const stopPlayRef = useRef<(() => void) | null>(null);

  const stop = useCallback(() => {
    runRef.current += 1;                 // marks any run in progress as stale
    abortRef.current?.abort();           // cancels chunk requests still in flight
    abortRef.current = null;
    stopPlayRef.current?.();             // stops the chunk that is playing
    stopPlayRef.current = null;
    window.speechSynthesis?.cancel();
  }, []);

  const speak = useCallback(async (
    text: string,
    language: string = 'english',
    onEnd?: () => void,
  ) => {
    stop();
    const t0 = performance.now();
    const runId = runRef.current;
    const isCurrent = () => runRef.current === runId;

    const chunks = splitIntoChunks(text);
    if (chunks.length === 0) { onEnd?.(); return; }

    const controller = new AbortController();
    abortRef.current = controller;

    // One audio element, reused for every chunk (also friendlier to iOS).
    const playUrl = (url: string) =>
      new Promise<void>((resolve, reject) => {
        const audio = audioRef.current ?? new Audio();
        audioRef.current = audio;
        audio.onended = () => { stopPlayRef.current = null; resolve(); };
        audio.onerror = () => { stopPlayRef.current = null; reject(new Error('Audio playback failed')); };
        stopPlayRef.current = () => {
          audio.onended = null;
          audio.onerror = null;
          audio.pause();
          resolve();
        };
        audio.src = url;
        audio.play().catch((e) => { stopPlayRef.current = null; reject(e); });
      });

    // Start fetching chunks early so the next one is ready when this one ends.
    const urls: string[] = [];
    const jobs = new Map<number, Promise<string>>();
    const start = (i: number) => {
      if (i >= chunks.length || jobs.has(i)) return;
      const job = fetchChunkUrl(chunks[i], language, controller.signal).then((u) => {
        if (isCurrent()) urls.push(u);
        else URL.revokeObjectURL(u);
        return u;
      });
      job.catch(() => { /* handled when awaited below */ });
      jobs.set(i, job);
    };
    for (let i = 0; i < Math.min(LOOKAHEAD, chunks.length); i++) start(i);

    let spoken = 0; // how many chunks finished playing
    try {
      for (let i = 0; i < chunks.length; i++) {
        start(i); // no-op if already started
        const job = jobs.get(i);
        if (!job) return;
        const waitedFrom = performance.now();
        const url = await job;
        const waitedMs = Math.round(performance.now() - waitedFrom);
        if (!isCurrent()) return;
        start(i + LOOKAHEAD);

        // Before the very first chunk, let chunk 2 catch up (never longer than
        // MAX_BUFFER_WAIT_MS) so the first boundary doesn't have a pause.
        if (i === 0 && chunks.length > 1) {
          const second = jobs.get(1);
          if (second) {
            await Promise.race([
              second.then(() => undefined, () => undefined),
              new Promise<void>((resolve) => setTimeout(resolve, MAX_BUFFER_WAIT_MS)),
            ]);
            if (!isCurrent()) return;
          }
        }

        if (import.meta.env.DEV) {
          if (i === 0) {
            console.log(`🔊 TTS speaking after ${Math.round(performance.now() - t0)}ms (${chunks.length} chunk${chunks.length > 1 ? 's' : ''})`);
          } else {
            console.log(`🔊 TTS pause before chunk ${i + 1}: ${waitedMs}ms`);
          }
        }
        await playUrl(url);
        if (!isCurrent()) return;
        spoken = i + 1;
      }
      onEnd?.();
    } catch (err: any) {
      if (!isCurrent() || err?.name === 'AbortError') return;
      console.error('TTS error:', err?.message);
      const rest = chunks.slice(spoken).join(' ');
      // An English browser voice can't read Yoruba, so don't try.
      if (language === 'yoruba') onEnd?.();
      else browserSpeak(rest, onEnd);
    } finally {
      urls.forEach((u) => URL.revokeObjectURL(u));
    }
  }, [stop]);

  return { speak, stop };
}