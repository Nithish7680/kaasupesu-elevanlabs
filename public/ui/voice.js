// KaasuPesu's voice: the ElevenLabs audio when the server has the key, else the browser's own voice. Every line of
// both phones plays in turn on one queue. The page tells this module, through connectVoice, whether sound is on,
// whether the server has a voice, and which run of the demo it is on ("Reset demo" starts a new one).
import { postJson } from '/ui/net.js';

const SPEECH_TIMEOUT_MS = 20000;

let read = () => ({ sound: false, tts: false, run: 0 });
export function connectVoice(getState) {
  read = getState;
}

let speechQueue = Promise.resolve();
const ttsCache = new Map();

// Eleven v4 takes one to five seconds a line, so every line's audio is asked for at once and played in turn: the next
// line is ready while this one plays.
export function speakAll(lines) {
  const { run, sound, tts } = read();
  if (sound && tts) {
    for (const line of lines) {
      if (line?.speak) ttsUrl(line.speak).catch((err) => console.warn('ElevenLabs voice not ready:', err.message));
    }
  }
  // A line still waiting when "Reset demo" is pressed is not spoken.
  for (const line of lines) speechQueue = speechQueue.then(() => (run === read().run ? speakLine(line) : undefined));
  return speechQueue;
}

async function speakLine(line, force = false) {
  const { sound, tts } = read();
  if ((!sound && !force) || !line?.speak) return;
  if (tts) {
    try {
      await playUrl(await ttsUrl(line.speak));
      return;
    } catch (err) {
      console.warn('ElevenLabs voice unavailable, using the browser voice:', err.message);
    }
  }
  await browserSpeak(line);
}

// ElevenLabs answers 429 (concurrent_limit_exceeded) past three requests at once on the owner's plan, so at most two
// are in flight, in the order the lines will play; a freed slot passes straight to the next line waiting.
const TTS_MAX_PARALLEL = 2;
let ttsInFlight = 0;
const ttsWaiting = [];

function takeTtsSlot() {
  if (ttsInFlight < TTS_MAX_PARALLEL) {
    ttsInFlight += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => ttsWaiting.push(resolve));
}

function freeTtsSlot() {
  const next = ttsWaiting.shift();
  if (next) next();
  else ttsInFlight -= 1;
}

// One request per distinct line, shared by everyone waiting for it; a failed one is asked again next time.
export function ttsUrl(speak) {
  const key = `${speak.lang}|${speak.tone ?? ''}|${speak.text}`;
  if (!ttsCache.has(key)) {
    const pending = takeTtsSlot()
      .then(() => postJson('/api/tts', { text: speak.text, language: speak.lang, tone: speak.tone ?? null }).finally(freeTtsSlot))
      .then(({ audio, mime }) => `data:${mime};base64,${audio}`);
    pending.catch(() => ttsCache.delete(key));
    ttsCache.set(key, pending);
  }
  return ttsCache.get(key);
}

function playUrl(url) {
  return new Promise((resolve) => {
    const audio = new Audio(url);
    audio.onended = resolve;
    audio.onerror = resolve;
    audio.play().catch(resolve);
  });
}

// Without a voice for the line's language, speak the Roman line (Tanglish, or the English gloss) in en-IN.
function browserSpeak(line) {
  return new Promise((resolve) => {
    if (!('speechSynthesis' in window)) {
      resolve();
      return;
    }
    const voices = speechSynthesis.getVoices();
    if (!voices.length) {
      resolve(); // no voices installed: show the text, don't wait on speech that will never end
      return;
    }
    const lang = line.speak.lang;
    const native = voices.find((v) => v.lang === lang) ?? voices.find((v) => v.lang?.startsWith(lang.slice(0, 2)));
    const english = voices.find((v) => v.lang === 'en-IN') ?? voices.find((v) => v.lang?.startsWith('en'));
    const utterance = new SpeechSynthesisUtterance(native ? line.speak.text : line.fallback);
    utterance.lang = native ? native.lang : 'en-IN';
    const voice = native ?? english;
    if (voice) utterance.voice = voice;
    const timer = setTimeout(resolve, SPEECH_TIMEOUT_MS);
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    utterance.onend = done;
    utterance.onerror = done;
    speechSynthesis.speak(utterance);
  });
}

export async function playTurns(turns, from) {
  for (const turn of turns.slice(from)) {
    if (turn.silent) continue;
    if (turn.audioUrl) await playUrl(turn.audioUrl);
    else if (turn.line) await speakLine(turn.line, true);
    else await browserSpeak({ speak: { lang: 'en-IN', text: turn.text }, fallback: turn.text });
  }
}
