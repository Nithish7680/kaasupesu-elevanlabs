// The server's address rule, checked on a real child process. With no keys, any address gets the page, because a
// judge may open the Docker port by IP. With any key set, only 127.0.0.1 and localhost, so a DNS-rebinding page
// can't spend it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const SERVER = fileURLToPath(new URL('../server.js', import.meta.url));

// Keys are always given explicitly, so a developer's own .env never decides the result.
function start(port, keys = {}) {
  const env = { ...process.env, PORT: String(port), HOST: '127.0.0.1', OPENAI_API_KEY: '', WISPR_API_KEY: '', ELEVENLABS_API_KEY: '', ...keys };
  const child = spawn(process.execPath, [SERVER], { env, stdio: ['ignore', 'pipe', 'inherit'] });
  return new Promise((resolve, reject) => {
    child.stdout.on('data', (chunk) => {
      if (String(chunk).includes('KaasuPesu prototype')) resolve(child);
    });
    child.on('exit', (code) => reject(new Error(`server exited with code ${code}`)));
  });
}

function statusFor(port, host) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: '/', headers: { host } }, (res) => {
      res.resume();
      resolve(res.statusCode);
    }).on('error', reject);
  });
}

const configFor = async (port) => (await fetch(`http://127.0.0.1:${port}/api/config`)).json();

test('with no keys, the page opens at any address, as a judge may open the Docker port by IP', async (t) => {
  const child = await start(8791);
  t.after(() => child.kill());
  assert.equal(await statusFor(8791, '192.168.1.20:8791'), 200);
  assert.equal(await statusFor(8791, 'localhost:8791'), 200);
  const tts = await fetch('http://127.0.0.1:8791/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"text":"hello","language":"en-IN"}' });
  assert.equal(tts.status, 503); // no ElevenLabs key: the browser's voice speaks
  const brief = await fetch('http://127.0.0.1:8791/api/brief', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"part":"morning","business":"x","toCall":0,"calls":[]}' });
  assert.equal(brief.status, 503); // no OpenAI key: the Dashboard shows the rules' brief
});

test('the server sends only the files on its list: the keys file, its own code and the notes answer 404', async (t) => {
  const port = 8795;
  const child = await start(port);
  t.after(() => child.kill());
  const paths = ['/.env', '/server.js', '/package.json', '/CLAUDE.md', '/docs/submission.md', '/test/server.test.js', '/..%2Fpackage.json'];
  for (const path of paths) {
    const response = await fetch(`http://127.0.0.1:${port}${path}`);
    assert.equal(response.status, 404, path);
  }
});

test('with an OpenAI key set, only 127.0.0.1 and localhost are answered, and the voice stays off', async (t) => {
  const child = await start(8792, { OPENAI_API_KEY: 'test-placeholder' });
  t.after(() => child.kill());
  assert.deepEqual(await configFor(8792), { stt: false, tts: false, llm: true });
  assert.equal(await statusFor(8792, '192.168.1.20:8792'), 403);
  assert.equal(await statusFor(8792, 'localhost:8792'), 200);
  assert.equal(await statusFor(8792, '127.0.0.1:8792'), 200);
});

test('an ElevenLabs key alone turns on only the voice, and the address rule with it', async (t) => {
  const child = await start(8794, { ELEVENLABS_API_KEY: 'test-placeholder' });
  t.after(() => child.kill());
  assert.deepEqual(await configFor(8794), { stt: false, tts: true, llm: false });
  assert.equal(await statusFor(8794, '192.168.1.20:8794'), 403);
  const odd = await fetch('http://127.0.0.1:8794/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"text":"hello","language":"en-IN","tone":"shouting"}' });
  assert.equal(odd.status, 400); // a tone the lines never use is refused before ElevenLabs is asked
});

test('with the OpenAI and ElevenLabs keys, ElevenLabs listens, and /api/stt checks the audio before ElevenLabs is asked', async (t) => {
  const child = await start(8796, { OPENAI_API_KEY: 'test-placeholder', ELEVENLABS_API_KEY: 'test-placeholder' });
  t.after(() => child.kill());
  assert.deepEqual(await configFor(8796), { stt: 'elevenlabs', tts: true, llm: true });
  const notWav = await fetch('http://127.0.0.1:8796/api/stt?lang=owner', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: 'hello' });
  assert.equal(notWav.status, 415);
  const badLang = await fetch('http://127.0.0.1:8796/api/stt?lang=fr', { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: 'RIFF' });
  assert.equal(badLang.status, 400);
  const badBrief = await fetch('http://127.0.0.1:8796/api/brief', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"part":"night","toCall":0}' });
  assert.equal(badBrief.status, 400); // refused before OpenAI is asked
});

// Every `import ... from '...'` and bare `import '...'` in a module, as URL paths resolved against the module's own.
const IMPORT = /(?:^|[\s;])(?:import|export)\s(?:[^'"]*?\sfrom\s*)?['"]([^'"]+)['"]/g;
const importsOf = (source, from) => [...source.matchAll(IMPORT)].map((m) => new URL(m[1], `http://page${from}`).pathname);

test('the server serves every module the page imports, directly or through another module', async (t) => {
  const port = 8797;
  const child = await start(port);
  t.after(() => child.kill());
  const page = await (await fetch(`http://127.0.0.1:${port}/`)).text();
  const entry = page.match(/<script type="module" src="([^"]+)"/)?.[1];
  assert.equal(entry, '/app.js');
  const seen = new Set();
  const missing = [];
  const queue = [entry];
  while (queue.length) {
    const url = queue.shift();
    if (seen.has(url)) continue;
    seen.add(url);
    const response = await fetch(`http://127.0.0.1:${port}${url}`);
    if (response.status !== 200 || !response.headers.get('content-type')?.startsWith('text/javascript')) {
      missing.push(`${url} (${response.status})`);
      continue;
    }
    queue.push(...importsOf(await response.text(), url));
  }
  assert.deepEqual(missing, [], `not served: ${missing.join(', ')}`);
  assert.ok(seen.has('/src/flows.js') && seen.size > 4, `only ${[...seen].join(', ')} were found`);
});
