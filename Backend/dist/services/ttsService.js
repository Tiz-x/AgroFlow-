"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.textToSpeech = textToSpeech;
const msedge_tts_1 = require("msedge-tts");
const axios_1 = __importDefault(require("axios"));
// ── VOICES ────────────────────────────────────────────────────
const VOICES = {
    english: 'en-NG-EzinneNeural', // Nigerian English female
    pidgin: 'en-NG-EzinneNeural', // Pidgin — Nigerian English voice
};
// ── ENGLISH + PIDGIN — msedge-tts ────────────────────────────
async function edgeTTS(text, voice) {
    const tts = new msedge_tts_1.MsEdgeTTS();
    await tts.setMetadata(voice, msedge_tts_1.OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
    return new Promise((resolve, reject) => {
        const chunks = [];
        const { audioStream } = tts.toStream(text);
        audioStream.on('data', (chunk) => chunks.push(chunk));
        audioStream.on('end', () => resolve(Buffer.concat(chunks)));
        audioStream.on('error', reject);
    });
}
// ── YORUBA — HuggingFace Facebook MMS TTS ────────────────────
async function yorubaTTS(text) {
    const response = await axios_1.default.post('https://router.huggingface.co/hf-inference/models/facebook/mms-tts-yor', { inputs: text }, {
        headers: {
            Authorization: `Bearer ${process.env.HUGGINGFACE_TOKEN}`,
            'Content-Type': 'application/json',
        },
        responseType: 'arraybuffer',
        timeout: 30000,
    });
    return Buffer.from(response.data);
}
// ── MAIN EXPORT ───────────────────────────────────────────────
async function textToSpeech(text, language = 'english') {
    console.log(`🔊 TTS: language=${language}, text="${text.substring(0, 60)}"`);
    try {
        if (language === 'yoruba') {
            console.log('🇳🇬 Using HuggingFace MMS Yoruba TTS...');
            const audio = await yorubaTTS(text);
            return { audio, mimeType: 'audio/wav' };
        }
        const voice = VOICES[language] ?? VOICES.english;
        console.log(`🇳🇬 Using Edge TTS voice: ${voice}`);
        const audio = await edgeTTS(text, voice);
        return { audio, mimeType: 'audio/mpeg' };
    }
    catch (err) {
        console.error(`❌ TTS failed: ${err.message} — falling back to English`);
        const audio = await edgeTTS(text, 'en-NG-EzinneNeural');
        return { audio, mimeType: 'audio/mpeg' };
    }
}
