// The live link's AI routes on Vercel (api/ai.js), called the way Vercel calls them: a Web Request in, a Response
// out. Keys come from the Vercel project's Environment Variables; without them every route answers as the keyless
// demo does. Provider calls are stubbed, so no test touches the network or spends credits.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as ai from '../src/ai.js';
import handler, { RATE_LIMIT } from '../api/ai.js';

const KEY_NAMES = ['OPENAI_API_KEY', 'ELEVENLABS_API_KEY', 'WISPR_API_KEY'];
const KEYS = { OPENAI_API_KEY: 'sk-test', ELEVENLABS_API_KEY: 'el-test' };
const realFetch = globalThis.fetch;
let visitor = 0;

function setKeys(keys = {}) {
  for (const name of KEY_NAMES) process.env[name] = keys[name] ?? '';
}

// Each call comes from a new visitor unless an address is given, so the rate limit never leaks between tests.
function call(route, { method = 'POST', body, type = 'application/json', ip } = {}) {
  const headers = { 'x-real-ip': ip ?? `203.0.113.${(visitor += 1)}` };
  const init = { method, headers };
  if (body !== undefined) {
    headers['content-type'] = type;
    init.body = typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body);
  }
  const query = route === null ? '' : `?route=${route}`;
  return handler.fetch(new Request(`https://kaasupesu.example/api/ai${query}`, init));
}

async function expectJson(responsePromise, status, body) {
  const response = await responsePromise;
  assert.equal(response.status, status);
  assert.deepEqual(await response.json(), body);
}

const noNetwork = () => {
  throw new Error('a provider was called');
};

afterEach(() => {
  globalThis.fetch = realFetch;
  setKeys();
});

test('config with no keys turns every AI path off, as the keyless demo', async () => {
  setKeys();
  await expectJson(call('config', { method: 'GET' }), 200, { stt: false, tts: false, llm: false });
});

test('config with the keys turns on ElevenLabs listening, GPT reading and the ElevenLabs voice, never Wispr', async () => {
  setKeys({ ...KEYS, WISPR_API_KEY: 'wispr-test' });
  await expectJson(call('config', { method: 'GET' }), 200, { stt: 'elevenlabs', tts: true, llm: true });
});

test('config with only the ElevenLabs key leaves listening off, as the local server does: the rules cannot read Tamil script', async () => {
  setKeys({ ELEVENLABS_API_KEY: 'el-test' });
  await expectJson(call('config', { method: 'GET' }), 200, { stt: false, tts: true, llm: false });
});

// The smallest body that passes the WAV check: "RIFF", a size, "WAVE".
function fakeWav(extra = 8) {
  const bytes = new Uint8Array(12 + extra);
  bytes.set(new TextEncoder().encode('RIFF'), 0);
  bytes.set(new TextEncoder().encode('WAVE'), 8);
  return bytes;
}

test('each AI route answers 503 without its key', async () => {
  setKeys();
  globalThis.fetch = noNetwork;
  await expectJson(call('tts', { body: { text: 'Vanakkam', language: 'ta-IN' } }), 503, { error: 'tts_not_configured' });
  await expectJson(call('extract', { body: { text: 'Ramesh-ku call pannu' } }), 503, { error: 'llm_not_configured' });
  await expectJson(call('classify', { body: { text: '30 tareekh tak' } }), 503, { error: 'llm_not_configured' });
  await expectJson(call('brief', { body: { part: 'morning', business: 'x', toCall: 0, calls: [] } }), 503, { error: 'llm_not_configured' });
  await expectJson(call('stt&lang=owner', { body: fakeWav(), type: 'audio/wav' }), 503, { error: 'stt_not_configured' });
});

test('unknown routes and wrong methods answer 404', async () => {
  setKeys(KEYS);
  globalThis.fetch = noNetwork;
  await expectJson(call('stt', { method: 'GET' }), 404, { error: 'not_found' });
  await expectJson(call('tts', { method: 'GET' }), 404, { error: 'not_found' });
  await expectJson(call('constructor', { method: 'GET' }), 404, { error: 'not_found' });
  await expectJson(call(null, { method: 'GET' }), 404, { error: 'not_found' });
});

test('bad input is refused before any provider is called', async () => {
  setKeys(KEYS);
  globalThis.fetch = noNetwork;
  await expectJson(call('tts', { body: { text: 'Hello', language: 'fr-FR' } }), 400, { error: 'bad_language' });
  await expectJson(call('tts', { body: { text: 'Hello', language: 'en-IN', tone: '[shouting]' } }), 400, { error: 'bad_tone' });
  await expectJson(call('tts', { body: { text: 'x'.repeat(1001), language: 'en-IN' } }), 400, { error: 'bad_text' });
  await expectJson(call('extract', { body: 'text=hi', type: 'text/plain' }), 415, { error: 'json_required' });
  await expectJson(call('extract', { body: '{not json' }), 400, { error: 'bad_json' });
  await expectJson(call('classify', { body: { text: 'y'.repeat(20 * 1024) } }), 413, { error: 'too_large' });
  await expectJson(call('brief', { body: { part: 'night', business: 'x', toCall: 0, calls: [] } }), 400, { error: 'bad_brief' });
  await expectJson(call('stt&lang=owner', { body: { text: 'hi' } }), 415, { error: 'wav_required' });
  await expectJson(call('stt&lang=fr', { body: fakeWav(), type: 'audio/wav' }), 400, { error: 'bad_language' });
  await expectJson(call('stt&lang=constructor', { body: fakeWav(), type: 'audio/wav' }), 400, { error: 'bad_language' });
  await expectJson(call('stt&lang=owner', { body: new Uint8Array(20), type: 'audio/wav' }), 400, { error: 'not_wav' });
  await expectJson(call('stt&lang=owner', { body: fakeWav(4 * 1024 * 1024), type: 'audio/wav' }), 413, { error: 'too_large' });
});

test('the listening route sends the WAV to ElevenLabs Scribe with the key and the contact names, and returns the transcript', async () => {
  setKeys(KEYS);
  let answer = { text: ' Ramesh-ku 40,000 baakki ', language_code: 'tam' };
  const sent = [];
  globalThis.fetch = async (url, init) => {
    sent.push({ url, init });
    return Response.json(answer);
  };
  await expectJson(call('stt&lang=owner&asked=Yaarukku%3F', { body: fakeWav(), type: 'audio/wav' }), 200, { transcript: 'Ramesh-ku 40,000 baakki', language: 'ta' });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, ai.ELEVENLABS_STT_URL);
  assert.equal(sent[0].init.headers['xi-api-key'], 'el-test');
  assert.equal(sent[0].init.headers['Content-Type'], undefined); // the form sets its own multipart type
  assert.ok(sent[0].init.body instanceof FormData);
  assert.ok(sent[0].init.body.getAll('keyterms').includes('Ramesh'));
  answer = { detail: 'no text' };
  await expectJson(call('stt&lang=ta', { body: fakeWav(), type: 'audio/wav' }), 502, { error: 'stt_unusable' });
});

test('the brief route sends the capped facts to GPT and returns its two lines only when they have no digit and name the first buyer', async () => {
  setKeys(KEYS);
  let answer = { good_word: 'Kaasu varum.', headline: 'Two buyers to call. Start with Priya.' };
  let sent = null;
  globalThis.fetch = async (url, init) => {
    sent = JSON.parse(init.body);
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(answer) } }] });
  };
  const facts = { part: 'morning', business: 'Lakshmi Fabrics', toCall: 2, calls: [{ name: 'Priya', reason: 'Promise of 15 Nov missed' }] };
  await expectJson(call('brief', { body: facts }), 200, { goodWord: 'Kaasu varum.', headline: 'Two buyers to call. Start with Priya.' });
  assert.ok(sent.messages[1].content.includes('Priya: Promise of 15 Nov missed'));
  answer = { good_word: 'Kaasu varum.', headline: 'Call Priya about ₹25,000.' };
  await expectJson(call('brief', { body: facts }), 502, { error: 'llm_unusable' });
  answer = { good_word: 'Kaasu varum.', headline: 'Two buyers to call. Start with Ramesh.' };
  await expectJson(call('brief', { body: facts }), 502, { error: 'llm_unusable' }); // not the first buyer on the list
});

test('the voice route sends the line to ElevenLabs with the key in its header and returns MP3 audio', async () => {
  setKeys(KEYS);
  const sent = [];
  globalThis.fetch = async (url, init) => {
    sent.push({ url, init });
    return new Response(new Uint8Array([1, 2, 3]));
  };
  await expectJson(call('tts', { body: { text: 'Hello Ramesh ji', language: 'en-IN', tone: 'warmly' } }), 200, { audio: 'AQID', mime: 'audio/mpeg' });
  assert.equal(sent.length, 1);
  assert.ok(String(sent[0].url).startsWith(ai.ELEVENLABS_TTS_URL));
  assert.equal(sent[0].init.headers['xi-api-key'], 'el-test');
});

test('the reading routes return only answers that pass the same checks as the local server', async () => {
  setKeys(KEYS);
  let answer = { intent: 'promised', date_text: '30th', reason: '', tone: 'calm' };
  let auth = '';
  globalThis.fetch = async (url, init) => {
    auth = init.headers.Authorization;
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(answer) } }] });
  };
  const response = await call('classify', { body: { text: '30 tareekh tak kar denge', asked: 'Kab tak?' } });
  assert.equal(response.status, 200);
  const label = await response.json();
  assert.equal(label.intent, 'promised');
  assert.equal(label.dateText, '30th');
  assert.equal(auth, 'Bearer sk-test');
  answer = { intent: 'maybe' };
  await expectJson(call('classify', { body: { text: 'dekhte hain' } }), 502, { error: 'llm_unusable' });
});

test('a provider failure answers 502 and the reply never holds the key', async () => {
  setKeys(KEYS);
  globalThis.fetch = async () => new Response('invalid key el-test', { status: 401 });
  const response = await call('tts', { body: { text: 'Hello', language: 'en-IN' } });
  assert.equal(response.status, 502);
  const text = await response.text();
  assert.deepEqual(JSON.parse(text), { error: 'elevenlabs_unavailable' });
  assert.ok(!text.includes('el-test'));
});

test('one visitor gets RATE_LIMIT.max AI calls a window, and config is never limited', async () => {
  setKeys();
  globalThis.fetch = noNetwork;
  const ip = '198.51.100.7';
  for (let i = 0; i < RATE_LIMIT.max; i += 1) {
    assert.equal((await call('tts', { body: { text: 'Hi', language: 'en-IN' }, ip })).status, 503);
  }
  await expectJson(call('tts', { body: { text: 'Hi', language: 'en-IN' }, ip }), 429, { error: 'rate_limited' });
  assert.equal((await call('config', { method: 'GET', ip })).status, 200);
  assert.equal((await call('tts', { body: { text: 'Hi', language: 'en-IN' } })).status, 503);
});

test('vercel.json sends the AI routes to the function; .vercelignore keeps server.js and .env off the live link', () => {
  const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.ok(config.rewrites.some((r) => r.source === '/api/:route' && r.destination === '/api/ai?route=:route'));
  assert.ok(!config.rewrites.some((r) => r.destination.includes('no-keys-config')));
  assert.ok(config.functions['api/ai.js'].maxDuration >= 30);
  const ignore = readFileSync(new URL('../.vercelignore', import.meta.url), 'utf8').split(/\r?\n/).map((l) => l.trim());
  assert.ok(ignore.includes('/*'));
  assert.ok(ignore.includes('!/api') && ignore.includes('!/package.json'));
  assert.ok(!ignore.some((l) => l.startsWith('!') && /server\.js|\.env/.test(l)));
});

// The live link serves the repo's own folders as they are (outputDirectory '.'), so /src/*.js is a file there;
// the screen's files under public/ are reached only through a rewrite.
const IMPORT = /(?:^|[\s;])(?:import|export)\s(?:[^'"]*?\sfrom\s*)?['"]([^'"]+)['"]/g;
const importsOf = (source, from) => [...source.matchAll(IMPORT)].map((m) => new URL(m[1], `http://page${from}`).pathname);

function fileOnLiveLink(url, rewrites) {
  for (const { source, destination } of rewrites) {
    const names = [...source.matchAll(/:(\w+)/g)].map((m) => m[1]);
    const match = new RegExp(`^${source.replace(/:\w+/g, '([^/]+)')}$`).exec(url);
    if (match) return names.reduce((dest, name, i) => dest.replace(`:${name}`, match[i + 1]), destination).slice(1);
  }
  return url.startsWith('/src/') ? url.slice(1) : null;
}

test('vercel.json reaches every module the page imports, the screen modules under public/ui through one rewrite', () => {
  const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.ok(config.rewrites.some((r) => r.source === '/ui/:file' && r.destination === '/public/ui/:file'));
  const seen = new Set();
  const unreachable = [];
  const queue = ['/app.js'];
  while (queue.length) {
    const url = queue.shift();
    if (seen.has(url)) continue;
    seen.add(url);
    const file = fileOnLiveLink(url, config.rewrites);
    let source = null;
    try {
      source = file ? readFileSync(new URL(`../${file}`, import.meta.url), 'utf8') : null;
    } catch {
      source = null;
    }
    if (source === null) unreachable.push(url);
    else queue.push(...importsOf(source, url));
  }
  assert.deepEqual(unreachable, []);
  assert.ok(seen.has('/src/flows.js'));
});
