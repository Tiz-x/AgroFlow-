import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import axios from 'axios';

// ── VOICES ──────────
const VOICES = {
  english: 'en-NG-EzinneNeural',  // Nigerian English female
  pidgin:  'en-NG-EzinneNeural',
};

const EDGE_TIMEOUT_MS = 15000;
const MAX_CACHE = 50;
const cache = new Map<string, Buffer>();

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    p.then(
      (v) => { clearTimeout(t); resolve(v); },
      (e) => { clearTimeout(t); reject(e); },
    );
  });
}

// ── ENGLISH + PIDGIN — msedge-tts ────────────────────────────
async function edgeTTS(text: string, voice: string): Promise<Buffer> {
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
    return await new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      const { audioStream } = tts.toStream(text);
      audioStream.on('data', (chunk: Buffer) => chunks.push(chunk));
      audioStream.on('end', () =>
        chunks.length ? resolve(Buffer.concat(chunks)) : reject(new Error('Edge TTS returned no audio')),
      );
      audioStream.on('error', reject);
    });
  } finally {
    try { tts.close(); } catch { /* socket already closed */ }
  }
}

// ── YORUBA — HuggingFace Facebook MMS TTS ────────────────────
async function yorubaTTS(text: string): Promise<Buffer> {
  const response = await axios.post(
    'https://router.huggingface.co/hf-inference/models/facebook/mms-tts-yor',
    { inputs: text },
    {
      headers: {
        Authorization: `Bearer ${process.env.HUGGINGFACE_TOKEN}`,
        'Content-Type': 'application/json',
      },
      responseType: 'arraybuffer',
      timeout: 30000,
    },
  );
  return Buffer.from(response.data);
}

// ── MAIN EXPORT ───────────────────────────────────────────────
export async function textToSpeech(
  text: string,
  language: 'english' | 'yoruba' | 'pidgin' = 'english',
): Promise<{ audio: Buffer; mimeType: string }> {
  console.log(`🔊 TTS: language=${language}, text="${text.substring(0, 60)}"`);

  if (language === 'yoruba') {
    const audio = await yorubaTTS(text);
    return { audio, mimeType: 'audio/wav' };
  }

  const voice = VOICES[language as keyof typeof VOICES] ?? VOICES.english;
  const key = `${voice}:${text}`;

  const hit = cache.get(key);
  if (hit) return { audio: hit, mimeType: 'audio/mpeg' };

  const audio = await withTimeout(edgeTTS(text, voice), EDGE_TIMEOUT_MS, 'Edge TTS');

  cache.set(key, audio);
  if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value as string);

  return { audio, mimeType: 'audio/mpeg' };
}