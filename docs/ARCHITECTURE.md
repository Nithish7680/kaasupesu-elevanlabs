# KaasuPesu: architecture

**Job of this file:** explain how KaasuPesu is put together and why it is shaped this way. What it must do is in
[PRD.md](PRD.md); the decisions behind each choice are logged in [CLAUDE.md](../CLAUDE.md).

## Principles

1. **A pure core, a thin shell.** Every decision lives in pure functions (`src/`), tested in Node without a
   browser or a network. The screen and the server only move data in and out.
2. **A model never writes what KaasuPesu says.** Every line that a buyer or the owner hears is a fixed string per
   language in `src/lines.js`. Models read and label what people say. The one text that a model writes is the good
   word and the headline of the Dashboard brief. Nobody hears them, and code refuses an answer with a digit.
3. **Code has the last word.** A model's label is checked against the eight intents and its dates are resolved
   again by code, so a model can't record a promise the buyer didn't make.
4. **Every AI part is optional.** With no keys, the app runs on browser speech and built-in rules. When a
   provider fails, the rules read the text, the browser's voice speaks, or the owner is asked to type.
5. **Nothing to install.** No framework, build step, database or npm dependencies; Node built-ins and vanilla JS.

## Components

```mermaid
flowchart LR
  subgraph Browser
    APP["public/app.js<br/>screen, mic, playback"]
    subgraph CORE["Pure modules, shared with the tests"]
      LINES["lines.js<br/>every line KaasuPesu says"]
      PARSE["parse.js<br/>amounts, dates, yes/no, intents"]
      FLOWS["flows.js<br/>ownerStep, callStep"]
      AUDIO["audio.js<br/>16 kHz WAV encoder"]
    end
    APP --> CORE
  end
  APP -- "/api/*" --> SERVER["server.js<br/>holds the keys"]
  SERVER --> AI["src/ai.js<br/>request builders, readers"]
  SERVER -- "speech to text" --> WISPR["Wispr Flow API"]
  SERVER -- "reading" --> OPENAI["OpenAI API"]
  SERVER -- "voice" --> ELEVEN["ElevenLabs API"]
```

| File | Responsibility | Tested by |
|---|---|---|
| `src/lines.js` | Seed contacts and bills, and every sentence KaasuPesu says, per language | `test/logic.test.js` |
| `src/parse.js` | Reads Roman-script text: amounts, dates, contacts, yes/no (also Tamil script and Devanagari), intents | `test/logic.test.js` |
| `src/flows.js` | The two conversations: `ownerStep` and `callStep` take a state and one input and return a new state and the lines to say | `test/logic.test.js` |
| `src/ai.js` | Builds OpenAI, Wispr and ElevenLabs requests, reads and validates their answers | `test/ai.test.js` |
| `src/audio.js` | Encodes 16 kHz mono PCM16 WAV for Wispr | `test/audio.test.js` |
| `src/followups.js` | Which bills KaasuPesu calls again by itself, and `mayCall`, the one guard before every call | `test/followups.test.js` |
| `src/stats.js` | The numbers on Bills: the unpaid amount, average days to pay, promises kept | `test/stats.test.js` |
| `src/roi.js` | The ROI meter: rupees recovered, days against the national average, interest saved at the owner's own rate | `test/roi.test.js` |
| `src/invoice.js` | The optional invoice number and the bill page | `test/invoice.test.js` |
| `src/audit.js` | The Audit tab: one row per call, with a level that rules set, the transcript, the owner's note, the speech scores and each saved field | `test/audit.test.js` |
| `src/groups.js` | The groups on Bills (Active calls, Unpaid, Call back, Paused, Paid), and the rows and the sheet on Contacts | `test/groups.test.js` |
| `src/sample.js` | The 12 sample buyers that the demo starts with. The sample calls replay through the call engine | `test/sample.test.js` |
| `src/audit-filters.js` | The Audit tab's filters: by disposition, and by month from the demo's date | `test/audit-filters.test.js` |
| `src/contact-entry.js` | A new contact: one spoken or typed line read into the fields, a check of the fields, and the simulated import | `test/contact-entry.test.js` |
| `src/dashboard.js` | The Dashboard tab: the owner's KPIs, the bills by group and by age, the promises due and the top dues | `test/dashboard.test.js` |
| `src/interest.js` | The MSME interest estimate and the RBI Bank Rate history | `test/interest.test.js` |
| `src/complaint.js` | When a complaint is ready, and the draft for the MSME ODR portal | `test/complaint.test.js` |
| `src/upi.js` | Checks a UPI ID and builds the `upi://pay` link | `test/upi.test.js` |
| `src/store.js` | The saved data: what is written, and the checks on load | `test/store.test.js` |
| `src/actions.js` | The owner's actions on a bill or a buyer: mark paid, pause, "don't call me again" | `test/actions.test.js` |
| `public/app.js`, `public/ui/` | The screen: the two phones, the demo date, the follow-up queue, the browser storage | `npm run check` (`scripts/check-demo.mjs`) |
| `server.js` | Serves six allowlisted files, holds the keys, forwards the four AI routes | curl checks in the verification log |
| `public/app.js` | Renders the three screens, records the mic, plays speech, keeps app state | headless browser runs in the verification log |

## The two paths

| | Without keys (default) | With `OPENAI_API_KEY`, `ELEVENLABS_API_KEY` and `WISPR_API_KEY` |
|---|---|---|
| Hearing | Chrome's speech recognition, en-IN | Wispr Flow: 16 kHz WAV; listens for Tamil and English from the owner, or the buyer's language and English; contact names and the last question go as context |
| Reading | Rules in `parse.js` | OpenAI `gpt-6-luna`, Chat Completions, reasoning effort `none`, strict JSON schema; the rules re-check the answer |
| Speaking | The browser's voices | ElevenLabs `eleven_v4`, MP3, with a tone tag on each line (`[warmly]`, `[gently]`, `[calmly]`, `[cheerfully]`, added by the server): Tarini for Hindi, Yazhini for Tamil, Harini for English |

`GET /api/config` tells the browser which parts are on. Wispr is offered only when GPT reading is on, because Wispr
may write Tamil or Devanagari, which the rules can't read.

## One voice note, end to end (keyed path)

```mermaid
sequenceDiagram
  actor Owner
  participant App as Browser
  participant Server as server.js
  participant Wispr as Wispr Flow
  participant OpenAI
  participant ElevenLabs
  Owner->>App: holds the mic and speaks a Tanglish note
  App->>App: MediaRecorder, then toWav: 16 kHz mono PCM16
  App->>Server: POST /api/stt?lang=owner&asked=(last question)
  Server->>Wispr: base64 audio, languages [ta, en], names as context
  Wispr-->>Server: text
  Server-->>App: transcript
  App->>Server: POST /api/extract (transcript, contacts)
  Server->>OpenAI: Chat Completions, strict JSON schema
  OpenAI-->>Server: contact, amount, bill date, language
  Server-->>App: validated fields
  App->>App: ownerStep re-resolves the date and picks the next fixed line
  App->>Server: POST /api/tts (that line, ta-IN)
  Server->>ElevenLabs: text-to-speech with the Tamil voice
  App-->>Owner: read-back, spoken and shown
```

The buyer's side is the same loop: `/api/stt` with the call language, `/api/classify` for the intent, `callStep`
for the next line.

## The call as a state machine

```mermaid
stateDiagram-v2
  [*] --> awaitDate: opening, plus a missed promise or the legal line when they apply
  awaitDate --> awaitBillOffer: promised, with a date code can resolve
  awaitDate --> awaitPaidReference: paid
  awaitDate --> awaitCallbackTime: call later
  awaitDate --> awaitPaymentContact: wrong person
  awaitDate --> ended: dispute, or vague / unclear / silent twice
  awaitBillOffer --> ended: clear yes sends the bill, anything else sends nothing
  awaitPaidReference --> ended
  awaitCallbackTime --> ended
  awaitPaymentContact --> ended
  ended --> [*]
```

The owner's side moves through `idle`, `collecting` (asks only for what is missing), `askNumber` and
`confirmNumber` (an unknown contact), `choosingAmount` (a heard sound-alike amount), `confirming` (the read-back),
`correcting` (after "Illa") and `ready` (the call starts).

## Data

| Thing | Fields |
|---|---|
| Contact | `id`, `name`, `business`, `city`, `language` (hi, ta, en), `phone`, `callName`, `ownerRef`, `pronoun`, `aliases`, `paused`, `doNotCall` |
| Bill | `id`, `contactId`, `amount`, `billDate`, `promisedDate`, `paid`, `disputed`, `language`, `calls`, `paidDate`, `paidSource`, `promises` (each `date`, `madeOn`), `complaint` |
| Call record | `time`, `turns` (each with `who`, the line or text, and `at`, seconds into the call), `summary` (`intent`, `detail`, `tone`, `nextStep`, `keyMoment`, `voiceNote`), `date`, `outcome`, `promisedDate`, `auto` |

App state is never changed in place: each step returns a new object, and the screen swaps it in and re-renders.
Only the microphone handles and the speech queue are mutable. The demo starts on 20 November 2026, and the screen
keeps its own date, which the owner moves with "Next day" and "+1 week". The browser's storage keeps the date, the
bills, the contacts and the UPI ID (`src/store.js`, version 1). On load the code checks the saved data, and it
starts again from the seed data when a check fails. "Reset demo" clears the saved data.

## The AI agent layer

KaasuPesu uses general models as they are: no model is fine-tuned. The work is in the agent layer around them. Each
step has a fallback, so the demo also runs with no key.

| Step | Part | What it does | Fallback or limit |
|---|---|---|---|
| 1. Listen | `src/audio.js`, `src/ai.js`, `/api/stt` in `server.js` | Turns speech in a 16 kHz WAV file into text, with the contact names as hints. | Chrome's speech recognition, or typed text |
| 2. Read | `src/ai.js` (GPT with a strict JSON schema) | Reads the owner's note, and labels the buyer's reply as one of 8 reply types. | The rules in `src/parse.js` |
| 3. Check | `src/ai.js`, `src/parse.js` | Checks each label against the 8 reply types, and works out each date again. A negated or hedged date, or one more than 90 days ahead, is vague, not a promise. | An answer that fails the check goes to the rules. A vague reply gets a question for a date. |
| 4. Decide | `src/flows.js` (`ownerStep`, `callStep`) | Chooses the next step. A read-back and a yes come before any call. | None needed: it uses no model |
| 5. Speak | `src/lines.js`, `src/ai.js` (ElevenLabs) | Speaks fixed lines with a tone tag. A model never writes what KaasuPesu says. | The browser's voice |
| 6. Follow up | `src/followups.js` | Calls again after a missed promise, a call-back request or a reply with no date, at most 3 times for a bill. | It never calls about a paid or disputed bill, or a buyer who is paused or asked not to be called |
| 7. Report | `src/flows.js` (`summarizeCall`), `src/audit.js`, `src/dashboard.js` | Writes the summary from fixed lines, and sets an Audit level by rules that anyone can check. | None needed: it uses no model |
| 8. Brief | `src/dashboard.js` (`ownerBrief`), `src/ai.js`, `/api/brief` | Picks whom to call today by the follow-up rules. GPT words a good word and a headline from facts with no digit. | Code refuses an answer with a digit or a long line, and the rules' words stay |

We tuned and measured the layer in three ways. Each mistake in the owner's rehearsals became a test that failed first,
then a fix. ElevenLabs spoke each form of an amount and a date, and two OpenAI transcription models checked what it
said. On 6 lines outside the script, GPT with these checks read all 6 correctly, and the rules alone read 4. The
verification log in [CLAUDE.md](../CLAUDE.md) has the details and the dates.

## Security

- The server listens on `HOST`, 127.0.0.1 by default. When a key is set, it answers only `Host: 127.0.0.1:PORT`
  or `localhost:PORT`, so a DNS-rebinding page can't spend it. Without keys there is nothing to spend, so any
  address is answered: a judge may open the port by IP. The Docker image listens on 0.0.0.0 and never has a key:
  `docker-compose.yml` passes none, and `.dockerignore` keeps `.env` out of the image.
- Keys live in `.env` on the server. `/api/config` returns three booleans; the browser never sees a key.
- Only the files in the server's `STATIC` list are served: the page, its scripts in `public/ui/`, and the `src/`
  modules the page imports. A test follows every import from `public/app.js` and fails when a file is not served.
  `.env`, `server.js` and `src/ai.js` answer 404.
- Text from the browser's storage goes through checks in `src/store.js`. The checks are types, ISO dates, known
  outcomes, a valid UPI ID, and a length limit on each text. The `upi://pay` link is built only from a
  checked UPI ID, and every value in it is percent-encoded.
- Every input is checked: JSON up to 16 KB, audio up to 5 MB and must be WAV, text up to 2,000 characters,
  `lang` against an allowlist with `Object.hasOwn`, and the context question cut to 300 characters.
- Responses carry a Content-Security-Policy, `nosniff`, `no-referrer` and `no-store`. Provider calls time out
  after 20 seconds.
- The live link on Vercel gets only `public/`, `src/`, `api/`, `package.json` and `vercel.json` (`.vercelignore`);
  `server.js` and `.env` never go there. Its one function, `api/ai.js`, reads `OPENAI_API_KEY` and
  `ELEVENLABS_API_KEY` from the Vercel project's Environment Variables, applies the same input checks as the
  server, offers no Wispr route, and allows 300 AI calls an hour per visitor address in each instance. A public
  link spends its keys for anyone who opens it, so they should carry a spend limit.

### How each control is tested

| Control | Test or check |
|---|---|
| The keys stay on the server, and an error reply never holds a key | `test/vercel.test.js`, and a key scan before each push |
| The server sends only the files on its list | `test/server.test.js` for the local server, `test/vercel.test.js` for the live link |
| With a key set, the local server answers only `localhost` and `127.0.0.1` | `test/server.test.js` |
| Bad input is refused before any AI call | `test/vercel.test.js`, `test/server.test.js` |
| One visitor gets at most 300 AI calls an hour on the live link | `test/vercel.test.js` |
| A damaged or edited save loads the demo data again, never broken data | `test/store.test.js` |
| Docker never gets keys | `docker-compose.yml` passes no keys, and `.dockerignore` keeps `.env` out. The verification log in [CLAUDE.md](../CLAUDE.md) has the check. |
| The app uses no outside packages | `package.json` lists no dependencies |

## When things fail

| Failure | What happens |
|---|---|
| No keys | Browser speech recognition, the rules and the browser's voices; the line at the top says so and ends "OpenAI key not set", and the server's startup log says "OpenAI key not set" and "ElevenLabs key not set" |
| The page is opened by IP, not `localhost` or HTTPS, so Chrome blocks the microphone | Pressing the mic says "The microphone works only on localhost or HTTPS: open http://localhost:8787, or type."; typing still works |
| Reading fails: a provider error, refusal, cut-off or off-schema answer | The rules read the text instead, and a short notice says so |
| Speaking fails | The browser's voice speaks the same line |
| Transcribing fails, or the audio can't be decoded | "Could not transcribe that. Type instead."; it counts as a failed recording |
| A recording under one second, or an empty transcript | "Sariya kekkala, innoru thadava sollunga."; after two, a text box |
| Two unclear replies or two silences on a call | "I'll call back later", logged as unclear |
| A model labels a reply "promised" without a date code can resolve | Treated as vague; no promise is recorded |
| The saved data does not pass the checks on load | The demo starts from the seed data, and a short note says so |
| The browser does not keep data | The demo works, and a short note says that a reload starts again |
| A call is due for a paused buyer, a buyer who asked not to be called, or a paid or disputed bill | No call starts. One line tells the owner why. |

## Known limits

- The rules read Roman script only, plus Tamil-script and Devanagari yes/no; free speech in native script needs
  GPT reading on.
- Each line's voice is made in one request, so KaasuPesu speaks about a second after the line appears (0.7 to
  1.1 seconds on 28 Nov). ElevenLabs' Flash v2.5 is faster and costs half as much, but reads numbers less well.
- The Hindi and Tamil lines need a native speaker's review before anyone hears them for real.
