// Server-side helpers for the keyed path: request builders and response readers for OpenAI, Wispr Flow and ElevenLabs.
// Pure functions, tested without network. Any failure returns null; the caller then falls back to the rules
// in parse.js, and flows.js re-checks whatever a model returns.
import { INTENTS } from './parse.js';
import { VOICE_TONES } from './lines.js';

export const MODEL = 'gpt-6-luna'; // OpenAI's most efficient current model; this is labelling, not reasoning
export const TTS_MODEL = 'eleven_v4'; // ElevenLabs' most emotive model: it takes audio tags such as [warmly]
export const TTS_STABILITY = 0.5; // the "Natural" setting: expressive, without drifting from the voice
export { VOICE_TONES };
export const OPENAI_CHAT_URL = 'https://api.openai.com/v1/chat/completions';
export const ELEVENLABS_TTS_URL = 'https://api.elevenlabs.io/v1/text-to-speech';
export const WISPR_STT_URL = 'https://platform-api.wisprflow.ai/api/v1/dash/api';
export const ELEVENLABS_STT_URL = 'https://api.elevenlabs.io/v1/speech-to-text';
export const STT_MODEL = 'scribe_v2';
export const TONES = Object.freeze(['calm', 'annoyed', 'unsure']);
export const LANGUAGE_CODES = Object.freeze(['hi-IN', 'ta-IN', 'en-IN']);
// What Wispr listens for: the owner speaks Tanglish; each buyer speaks their saved language, often mixed with English.
export const LISTEN_LANGUAGES = Object.freeze({ owner: ['ta', 'en'], hi: ['hi', 'en'], ta: ['ta', 'en'], en: ['en'] });
// The voice KaasuPesu speaks each language with (the owner's choice, 13 Dec): two ElevenLabs library voices made for
// calls, and the owner's own cloned voice for English.
const HINDI_VOICE = '6V9kz8WiEZCuxIP4zw8F'; // Vidya, firm yet courteous, made for recovery and collections
const TAMIL_VOICE = 'V9LCAAi4tTlqe9JadbCo'; // Nila, warm and natural Tamil customer care
const ENGLISH_VOICE = 'le66jexmEWZtAIET5ppr'; // Nithish, the owner's own cloned voice (Indian English)
export const TTS_VOICES = Object.freeze({ 'hi-IN': HINDI_VOICE, 'ta-IN': TAMIL_VOICE, 'en-IN': ENGLISH_VOICE });

const MAX_OUTPUT_TOKENS = 400;
const LIMITS = { name: 60, business: 80, dateText: 60, reason: 120 };

// Names and dates come back in English letters because the code re-reads them with the Roman-script rules.
const EXTRACT_SYSTEM = `You read the transcript of a short voice note from an Indian small-business owner who wants an unpaid bill chased. It is usually Tanglish (Tamil mixed with English), may be in Tamil script, English letters or both, and may be transcribed imperfectly.
Return:
- contact_name: the person to call, in English letters ('' if not said)
- business: the buyer's business name, in English letters ('' if not said)
- amount_rupees: the unpaid amount in rupees as a whole number (0 if not said)
- bill_date_text: the bill date in English words or digits, for example "October 12" or "12th" ('' if not said)
- call_language: hi, ta or en if the owner asked for a calling language, otherwise ''
Use only what the transcript says. Never guess a value.`;

const CLASSIFY_SYSTEM = `You label one reply from a buyer's accounts person, said on a phone call about an unpaid bill. Replies are often Hinglish, Tanglish or English, in Devanagari, Tamil script or English letters.
intent, exactly one of:
- promised: gives a specific payment date
- vague: no specific date ("next week", "soon", "let's see")
- paid: says it is already paid
- dispute: complains about the goods or the bill
- call_later: asks to be called at another time
- wrong_person: says they don't handle payments
- stop_calling: asks not to be called again
- unclear: anything else
date_text: the payment date the buyer said, in English words or digits, for example "30 November" or "30th" ('' if none).
reason: for dispute, the complaint in a few English words; for call_later, when to call, in English letters; otherwise ''.
tone: calm, annoyed or unsure.`;

const EXTRACT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['contact_name', 'business', 'amount_rupees', 'bill_date_text', 'call_language'],
  properties: {
    contact_name: { type: 'string' },
    business: { type: 'string' },
    amount_rupees: { type: 'integer' },
    bill_date_text: { type: 'string' },
    call_language: { type: 'string', enum: ['hi', 'ta', 'en', ''] },
  },
};

const CLASSIFY_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['intent', 'date_text', 'reason', 'tone'],
  properties: {
    intent: { type: 'string', enum: [...INTENTS] },
    date_text: { type: 'string' },
    reason: { type: 'string' },
    tone: { type: 'string', enum: [...TONES] },
  },
};

// A labelling task: no reasoning, and a short answer that must match the JSON schema.
function request(system, content, name, schema) {
  return {
    model: MODEL,
    reasoning_effort: 'none',
    max_completion_tokens: MAX_OUTPUT_TOKENS,
    messages: [{ role: 'developer', content: system }, { role: 'user', content }],
    response_format: { type: 'json_schema', json_schema: { name, strict: true, schema } },
  };
}

export function buildExtractRequest(text, contacts) {
  const known = contacts.map((c) => `${c.name} (${c.business})`).join(', ') || 'none';
  return request(EXTRACT_SYSTEM, `Known contacts: ${known}\n\nVoice note transcript:\n${text}`, 'owner_note', EXTRACT_SCHEMA);
}

export function buildClassifyRequest(text, asked) {
  const content = `KaasuPesu asked: ${asked || 'By what date can you clear the bill?'}\n\nThe buyer replied:\n${text}`;
  return request(CLASSIFY_SYSTEM, content, 'buyer_reply', CLASSIFY_SCHEMA);
}

// Only a finished, non-refused answer that parses and validates is used.
export function readJsonResult(response, validate) {
  const choice = response?.choices?.[0];
  const content = choice?.message?.content;
  if (choice?.finish_reason !== 'stop' || choice.message?.refusal || typeof content !== 'string') return null;
  try {
    return validate(JSON.parse(content));
  } catch {
    return null;
  }
}

const clean = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

export function validateClassification(x) {
  if (!x || typeof x !== 'object' || !INTENTS.includes(x.intent)) return null;
  return {
    intent: x.intent,
    dateText: clean(x.date_text, LIMITS.dateText),
    reason: clean(x.reason, LIMITS.reason),
    tone: TONES.includes(x.tone) ? x.tone : 'calm',
  };
}

export function validateExtraction(x) {
  if (!x || typeof x !== 'object') return null;
  const amount = Number.isInteger(x.amount_rupees) && x.amount_rupees > 0 && x.amount_rupees < 1e9 ? x.amount_rupees : null;
  return {
    contactName: clean(x.contact_name, LIMITS.name),
    business: clean(x.business, LIMITS.business),
    amount,
    billDateText: clean(x.bill_date_text, LIMITS.dateText),
    language: ['hi', 'ta', 'en'].includes(x.call_language) ? x.call_language : null,
  };
}

// --- The Dashboard brief ------------------------------------------------------------------------------
// GPT words two lines at the top of the owner's Dashboard: a good word and the day's headline. The code picks whom
// to call and why (src/dashboard.js); GPT only words it, and an answer with any digit is refused, so every amount,
// date and count on the screen still comes from the code. Nothing here is spoken to a buyer.

export const BRIEF_PARTS = Object.freeze(['morning', 'afternoon', 'evening']);
const BRIEF_LIMITS = Object.freeze({ business: 80, name: 60, reason: 80, calls: 3, toCall: 999, goodWord: 100, headline: 180 });

const BRIEF_SYSTEM = `You write two short lines for the top of a dashboard that an Indian small-business owner opens to chase unpaid bills from buyers. The owner reads them in one glance.
- good_word: one warm, encouraging sentence for the owner for this part of the day, at most 12 words. Plain English; you may use one Tamil word in English letters. No flattery and no emoji.
- headline: one sentence of at most 22 words that says what matters today: how many buyers to call, whom to start with, and why.
Use only the facts given. Never invent a name, a reason, a date or an amount. Never write digits: the screen shows the amounts and dates. Write a count as a word.`;

const BRIEF_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['good_word', 'headline'],
  properties: { good_word: { type: 'string' }, headline: { type: 'string' } },
};

/** The facts the browser sends, cut to what the brief needs, or null when the part of the day or the count is wrong. */
export function readBriefFacts(body) {
  if (!body || typeof body !== 'object' || !BRIEF_PARTS.includes(body.part)) return null;
  const { toCall } = body;
  if (!Number.isInteger(toCall) || toCall < 0 || toCall > BRIEF_LIMITS.toCall) return null;
  const calls = (Array.isArray(body.calls) ? body.calls : []).slice(0, BRIEF_LIMITS.calls)
    .map((c) => ({ name: clean(c?.name, BRIEF_LIMITS.name), reason: clean(c?.reason, BRIEF_LIMITS.reason) }))
    .filter((c) => c.name);
  return { part: body.part, business: clean(body.business, BRIEF_LIMITS.business), toCall, calls };
}

// The count in words, as the answer must have no digit and GPT copies what it is given.
const COUNT_WORDS = Object.freeze(['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty']);
const countInWords = (n) => COUNT_WORDS[n] ?? 'more than twenty';

export function buildBriefRequest(facts) {
  const list = facts.calls.map((c) => `- ${c.name}: ${c.reason}`).join('\n') || '- nobody';
  const content = `Part of the day: ${facts.part}\nBusiness: ${facts.business}\nBuyers to call today: ${countInWords(facts.toCall)}\nFirst on the list, most urgent first:\n${list}`;
  return request(BRIEF_SYSTEM, content, 'owner_brief', BRIEF_SCHEMA);
}

// One line, not empty, not too long, and no digit in any script.
const briefLine = (value, max) => {
  const text = typeof value === 'string' ? value.trim() : '';
  return text && text.length <= max && !/[\p{Nd}\r\n]/u.test(text) ? text : null;
};

// The headline must also name the first buyer on the list, so it says what the list below says.
export function validateBrief(x, facts) {
  if (!x || typeof x !== 'object') return null;
  const goodWord = briefLine(x.good_word, BRIEF_LIMITS.goodWord);
  const headline = briefLine(x.headline, BRIEF_LIMITS.headline);
  const first = facts?.calls?.[0]?.name;
  if (headline && first && !headline.toLowerCase().includes(first.toLowerCase())) return null;
  return goodWord && headline ? { goodWord, headline } : null;
}

// Wispr Flow speech-to-text: base64 16 kHz WAV, the languages to expect, and context that helps it get names
// and short answers right: the contact names, and the question KaasuPesu just asked.
export function buildSttBody(wavBytes, languages, { dictionary, asked = '' }) {
  const conversation = asked ? { conversation: { id: 'kaasupesu', messages: [{ role: 'assistant', content: asked }] } } : {};
  return {
    audio: Buffer.from(wavBytes).toString('base64'),
    language: languages,
    context: { app: { name: 'KaasuPesu', type: 'ai' }, dictionary_context: dictionary, ...conversation },
  };
}

export function readSttResult(json) {
  if (typeof json?.text !== 'string') return null;
  return { transcript: json.text.trim(), language: typeof json.detected_language === 'string' ? json.detected_language : null };
}

// ElevenLabs Scribe speech-to-text: the same 16 kHz WAV as a multipart form, with the names Scribe should spell
// right. No language is set: the owner speaks Tanglish and buyers mix English in, so Scribe detects it.
export function buildElevenSttForm(wavBytes, { keyterms }) {
  const form = new FormData();
  form.append('model_id', STT_MODEL);
  form.append('tag_audio_events', 'false');
  for (const term of keyterms) form.append('keyterms', term);
  form.append('file', new Blob([wavBytes], { type: 'audio/wav' }), 'note.wav');
  return form;
}

// Scribe names the language in three letters (ISO 639-3); the app uses two.
const SCRIBE_LANGUAGES = Object.freeze({ eng: 'en', hin: 'hi', tam: 'ta' });

export function readElevenSttResult(json) {
  if (typeof json?.text !== 'string') return null;
  const code = json.language_code;
  return { transcript: json.text.trim(), language: Object.hasOwn(SCRIBE_LANGUAGES, code) ? SCRIBE_LANGUAGES[code] : null };
}

// ElevenLabs text-to-speech: the voice for the line's language, MP3 unless a format is given, and the line's tone as
// an audio tag in front of the text. The model speaks the language of the script it is given.
export function buildTtsRequest(text, languageCode, { tone = null, format = 'mp3_44100_128' } = {}) {
  if (!LANGUAGE_CODES.includes(languageCode)) throw new Error(`unsupported language: ${languageCode}`);
  if (tone !== null && !VOICE_TONES.includes(tone)) throw new Error(`unsupported tone: ${tone}`);
  const body = { text: tone ? `[${tone}] ${text}` : text, model_id: TTS_MODEL, voice_settings: { stability: TTS_STABILITY } };
  return { url: `${ELEVENLABS_TTS_URL}/${TTS_VOICES[languageCode]}?output_format=${format}`, body };
}
