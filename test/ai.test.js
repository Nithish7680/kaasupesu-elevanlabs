// Tests for the keyed path's request builders and response readers. No network: these are pure functions.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { INTENTS, findDate } from '../src/parse.js';
import { TODAY } from '../src/lines.js';
import {
  MODEL, TTS_MODEL, TTS_VOICES, LISTEN_LANGUAGES, buildExtractRequest, buildClassifyRequest, readJsonResult,
  validateClassification, validateExtraction, buildTtsRequest, buildSttBody, readSttResult,
  STT_MODEL, buildElevenSttForm, readElevenSttResult, readBriefFacts, buildBriefRequest, validateBrief,
} from '../src/ai.js';

const answer = (json, extra = {}) => ({
  choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(json), refusal: null }, ...extra }],
});

test('the classification request asks GPT for one of the seven intents as strict JSON, with no reasoning', () => {
  const body = buildClassifyRequest('30 tareekh tak kar denge', 'By what date can you clear it?');
  assert.equal(body.model, MODEL);
  assert.equal(MODEL, 'gpt-6-luna');
  assert.equal(body.reasoning_effort, 'none');
  assert.equal(body.response_format.type, 'json_schema');
  assert.equal(body.response_format.json_schema.strict, true);
  const { schema } = body.response_format.json_schema;
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(schema.properties.intent.enum, INTENTS);
  assert.equal(body.messages[0].role, 'developer');
  assert.match(body.messages[1].content, /30 tareekh tak kar denge/);
});

test('the extraction request lists the known contacts and asks for names and dates in English letters', () => {
  const body = buildExtractRequest('Ramesh-ku call pannu', [{ name: 'Ramesh', business: 'Sharma Garments' }]);
  assert.match(body.messages[1].content, /Ramesh \(Sharma Garments\)/);
  assert.match(body.messages[0].content, /English letters/);
  assert.equal(body.response_format.json_schema.schema.additionalProperties, false);
});

test('every date example in the prompts is one the code can resolve', () => {
  const prompts = [buildExtractRequest('x', []), buildClassifyRequest('x', '')].map((body) => body.messages[0].content);
  const examples = prompts.flatMap((p) => [...p.matchAll(/for example "([^"]+)" or "([^"]+)"/g)].flatMap((m) => [m[1], m[2]]));
  assert.equal(examples.length, 4);
  for (const example of examples) {
    assert.ok(findDate(example, TODAY, 'past') || findDate(example, TODAY, 'future'), example);
  }
});

test('reads the JSON answer from the first choice', () => {
  const result = readJsonResult(
    answer({ intent: 'promised', date_text: '30th', reason: '', tone: 'calm' }),
    validateClassification,
  );
  assert.deepEqual(result, { intent: 'promised', dateText: '30th', reason: '', tone: 'calm' });
});

test('a refusal, a cut-off answer and bad JSON all fall back to the rules', () => {
  const ok = { intent: 'paid', date_text: '', reason: '', tone: 'calm' };
  const refused = answer(ok, { message: { role: 'assistant', content: null, refusal: 'I cannot help with that.' } });
  assert.equal(readJsonResult(refused, validateClassification), null);
  assert.equal(readJsonResult(answer(ok, { finish_reason: 'length' }), validateClassification), null);
  assert.equal(readJsonResult({ choices: [{ finish_reason: 'stop', message: { content: '{oops' } }] }, validateClassification), null);
  assert.equal(readJsonResult({ choices: [] }, validateClassification), null);
  assert.equal(readJsonResult(null, validateClassification), null);
});

test('labels outside the seven intents are rejected, and tone defaults to calm', () => {
  assert.equal(validateClassification({ intent: 'refund', date_text: '', reason: '', tone: 'calm' }), null);
  assert.equal(validateClassification({ intent: 'vague', date_text: '', reason: '', tone: 'furious' }).tone, 'calm');
});

test('an extraction is cleaned before the code uses it', () => {
  assert.deepEqual(
    validateExtraction({ contact_name: ' Ramesh ', business: 'Sharma Garments', amount_rupees: 40000, bill_date_text: 'October 12', call_language: 'hi' }),
    { contactName: 'Ramesh', business: 'Sharma Garments', amount: 40000, billDateText: 'October 12', language: 'hi' },
  );
  const odd = validateExtraction({ contact_name: '', business: '', amount_rupees: -5, bill_date_text: '', call_language: 'fr' });
  assert.equal(odd.amount, null);
  assert.equal(odd.language, null);
  assert.equal(validateExtraction('nope'), null);
});

test('the ElevenLabs request speaks each line with the voice for its language, as MP3, in the tone the line asks for', () => {
  const hindi = buildTtsRequest('नमस्ते', 'hi-IN', { tone: 'warmly' });
  assert.equal(TTS_MODEL, 'eleven_v4'); // ElevenLabs' most emotive model; it takes audio tags, at v3's price
  // The tone goes in as an audio tag; "Natural" stability keeps the voice expressive without drifting.
  assert.deepEqual(hindi.body, { text: '[warmly] नमस्ते', model_id: TTS_MODEL, voice_settings: { stability: 0.5 } });
  assert.equal(hindi.url, `https://api.elevenlabs.io/v1/text-to-speech/${TTS_VOICES['hi-IN']}?output_format=mp3_44100_128`);
  assert.equal(buildTtsRequest('नमस्ते', 'hi-IN').body.text, 'नमस्ते'); // no tone, no tag
  assert.equal(TTS_VOICES['hi-IN'], '6V9kz8WiEZCuxIP4zw8F'); // Vidya, firm yet courteous, made for collections
  assert.equal(TTS_VOICES['ta-IN'], 'V9LCAAi4tTlqe9JadbCo'); // Nila, warm and natural Tamil customer care
  assert.equal(TTS_VOICES['en-IN'], 'le66jexmEWZtAIET5ppr'); // Nithish, the owner's own cloned voice
  assert.ok(buildTtsRequest('வணக்கம்', 'ta-IN', { format: 'pcm_16000' }).url.endsWith('output_format=pcm_16000'));
  assert.throws(() => buildTtsRequest('hello', 'fr-FR'));
  assert.throws(() => buildTtsRequest('hello', 'en-IN', { tone: 'shouting' })); // only the tones the lines use
});

test('the Wispr body sends base64 WAV, the languages to listen for, the names and the question just asked', () => {
  const wav = new Uint8Array([82, 73, 70, 70]); // "RIFF"
  const body = buildSttBody(wav, LISTEN_LANGUAGES.hi, { dictionary: ['Ramesh'], asked: 'Kis tareekh tak?' });
  assert.equal(Buffer.from(body.audio, 'base64').toString('latin1'), 'RIFF');
  assert.deepEqual(body.language, ['hi', 'en']);
  assert.equal(body.context.app.type, 'ai');
  assert.deepEqual(body.context.dictionary_context, ['Ramesh']);
  assert.deepEqual(body.context.conversation.messages, [{ role: 'assistant', content: 'Kis tareekh tak?' }]);
  assert.equal(buildSttBody(wav, LISTEN_LANGUAGES.en, { dictionary: [] }).context.conversation, undefined);
  assert.deepEqual(LISTEN_LANGUAGES, { owner: ['ta', 'en'], hi: ['hi', 'en'], ta: ['ta', 'en'], en: ['en'] });
});

test('Wispr answers are read defensively', () => {
  assert.deepEqual(readSttResult({ text: ' 30 tareekh ', detected_language: 'hi' }), { transcript: '30 tareekh', language: 'hi' });
  assert.equal(readSttResult({ detail: 'No audio data provided!' }), null);
  assert.equal(readSttResult(null), null);
});

test('the ElevenLabs form sends the WAV to Scribe v2 with the names to spell right, and lets Scribe hear the mix of languages', async () => {
  const wav = new Uint8Array([82, 73, 70, 70]); // "RIFF"
  const form = buildElevenSttForm(wav, { keyterms: ['Ramesh', 'Sharma Garments'] });
  assert.equal(STT_MODEL, 'scribe_v2');
  assert.equal(form.get('model_id'), 'scribe_v2');
  assert.deepEqual(form.getAll('keyterms'), ['Ramesh', 'Sharma Garments']);
  assert.equal(form.get('tag_audio_events'), 'false'); // "(laughs)" in a transcript would reach the rules as words
  assert.equal(form.has('language_code'), false); // Tanglish and Hinglish: one fixed language would lose the English words
  const file = form.get('file');
  assert.equal(file.type, 'audio/wav');
  assert.equal(Buffer.from(await file.arrayBuffer()).toString('latin1'), 'RIFF');
  assert.deepEqual(buildElevenSttForm(wav, { keyterms: [] }).getAll('keyterms'), []);
});

test('ElevenLabs answers are read defensively, with the language as a two-letter code', () => {
  assert.deepEqual(readElevenSttResult({ text: ' 30 tareekh ', language_code: 'hin' }), { transcript: '30 tareekh', language: 'hi' });
  assert.deepEqual(readElevenSttResult({ text: 'ஆமா', language_code: 'tam' }), { transcript: 'ஆமா', language: 'ta' });
  assert.deepEqual(readElevenSttResult({ text: 'yes', language_code: 'fra' }), { transcript: 'yes', language: null });
  assert.deepEqual(readElevenSttResult({ text: 'yes', language_code: 'constructor' }), { transcript: 'yes', language: null });
  assert.equal(readElevenSttResult({ detail: { status: 'missing_permissions' } }), null);
  assert.equal(readElevenSttResult(null), null);
});

// The Dashboard brief: GPT words the good word and the headline from facts the code chose; code keeps every number.
const BRIEF_FACTS = Object.freeze({
  part: 'afternoon', business: 'Lakshmi Fabrics', toCall: 2,
  calls: [{ name: 'Priya', reason: 'missed a promise' }, { name: 'John', reason: 'not called yet, past the legal limit' }],
});

test('the brief request asks GPT, with no reasoning and a strict schema, for a good word and a headline from the facts', () => {
  const body = buildBriefRequest(BRIEF_FACTS);
  assert.equal(body.model, MODEL);
  assert.equal(body.reasoning_effort, 'none');
  assert.equal(body.response_format.json_schema.strict, true);
  assert.deepEqual(body.response_format.json_schema.schema.required, ['good_word', 'headline']);
  const user = body.messages[1].content;
  ['afternoon', 'Lakshmi Fabrics', 'Priya: missed a promise', 'John: not called yet, past the legal limit', 'Buyers to call today: two']
    .forEach((part) => assert.ok(user.includes(part), part));
  assert.equal(/\d/.test(user), false, 'no digit for GPT to copy');
  assert.ok(buildBriefRequest({ ...BRIEF_FACTS, toCall: 0 }).messages[1].content.includes('Buyers to call today: none'));
  assert.ok(buildBriefRequest({ ...BRIEF_FACTS, toCall: 37 }).messages[1].content.includes('Buyers to call today: more than twenty'));
  assert.match(body.messages[0].content, /Never write digits/);
});

test('readBriefFacts keeps only what the brief needs, caps it, and refuses a bad part of the day or count', () => {
  assert.deepEqual(readBriefFacts(BRIEF_FACTS), BRIEF_FACTS);
  const long = readBriefFacts({ ...BRIEF_FACTS, business: 'B'.repeat(500), extra: 'x',
    calls: [...Array(9)].map((_, i) => ({ name: `N${'n'.repeat(200)}${i}`, reason: 'r'.repeat(300), amount: 5 })) });
  assert.equal(long.business.length, 80);
  assert.equal(long.calls.length, 3);
  assert.deepEqual(Object.keys(long.calls[0]), ['name', 'reason']);
  assert.ok(long.calls[0].name.length <= 60 && long.calls[0].reason.length <= 80);
  assert.equal('extra' in long, false);
  [{ ...BRIEF_FACTS, part: 'night' }, { ...BRIEF_FACTS, toCall: -1 }, { ...BRIEF_FACTS, toCall: 1.5 }, { ...BRIEF_FACTS, toCall: 5000 }, null, 'x']
    .forEach((bad) => assert.equal(readBriefFacts(bad), null, JSON.stringify(bad)));
});

test('validateBrief keeps two clean lines that name the first buyer, and refuses digits, line breaks, empty or long lines', () => {
  const ok = { good_word: 'Kaasu varum. Steady calls bring the money home.', headline: 'Two buyers need a call today. Start with Priya, whose promise slipped.' };
  const check = (x) => validateBrief(x, BRIEF_FACTS);
  assert.deepEqual(readJsonResult(answer(ok), check), { goodWord: ok.good_word, headline: ok.headline });
  assert.equal(readJsonResult(answer({ ...ok, headline: 'Two buyers need a call today. Start with John.' }), check), null, 'not the first buyer');
  assert.equal(readJsonResult(answer({ ...ok, headline: 'No calls today. Rest easy.' }), (x) => validateBrief(x, { ...BRIEF_FACTS, toCall: 0, calls: [] })) === null, false);
  [
    { ...ok, headline: 'Call Priya about ₹25,000 today.' },
    { ...ok, headline: 'Priya promised the 15th.' },
    { ...ok, headline: 'Priya promised the ௧௫th.' },
    { ...ok, good_word: 'Good day.\nCall now.' },
    { ...ok, headline: '   ' },
    { ...ok, headline: 'word '.repeat(40) },
    { ...ok, good_word: 'x'.repeat(101) },
    { good_word: ok.good_word },
  ].forEach((bad) => assert.equal(readJsonResult(answer(bad), check), null, JSON.stringify(bad)));
});
