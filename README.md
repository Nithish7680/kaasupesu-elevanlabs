# KaasuPesu

KaasuPesu ("kaasu pesu" is Tamil for "talk money") chases unpaid bills for small Indian suppliers. The owner
speaks a short note in Tanglish. KaasuPesu reads the bill back, phones the buyer in the buyer's own language, and
reports back with a short summary the owner can read instead of replaying the call.

Calls and WhatsApp messages are simulated in this prototype; nothing real is sent.

**Demo video (2:39):** [youtu.be/us8WZ4UzxjA](https://youtu.be/us8WZ4UzxjA)

## Try it in two minutes

One command, with Docker and no keys:

```bash
docker compose up
```

Or, with Node 22 or later and no install step: `npm start`.

Open **http://localhost:8787** in desktop Chrome and allow the microphone. Chrome allows the microphone only on
`localhost` or HTTPS, so use that address rather than the machine's IP. The page shows two phones side by side: the
owner's (Owner chat and Bills) and the buyer's (KaasuPesu's call and the WhatsApp bill); on a narrow screen they stack.

1. **Owner chat.** Say: *"Delhi-la Sharma Garments kitta forty thousand baakki irukku. October 12 bill. Avanga
   accountant Ramesh-ku call pannu."* With [Wispr Flow](https://wisprflow.ai), click the text box, hold your Flow
   shortcut, speak, then press Enter. Without it, hold **No Wispr Flow? Hold to talk** and speak to Chrome. (Or
   tap **Say the script**.)
   Because forty thousand and fourteen thousand sound alike, KaasuPesu asks which one you said, then reads the
   bill back. Say **"Aamaa"** to confirm.
2. **Call.** KaasuPesu phones Ramesh in Hindi on the buyer's phone, and the cursor moves to the buyer's box. You play Ramesh: speak
   with Wispr Flow, or tap the mic, and say *"30 tareekh tak kar denge"*
   (or tap the sample reply). It repeats the date and offers the bill; say *"haan, bhej do"*: a WhatsApp
   notification drops in on the buyer's phone, and the simulated WhatsApp bill with a UPI button appears.
3. **Summary.** In Owner chat, on the owner's phone, there is a Tanglish voice note and a summary card; "Promise at 0:xx" replays
   that moment of the call.
4. **Bills.** On the owner's Bills tab, "Call again" on Priya's missed promise rings the buyer's phone in Tamil. John's 66-day-old bill gets the line about
   the MSME law's 45-day limit.

The demo starts on 20 November 2026, so it is the same on every run.

### After the first call

These parts follow the Round 1 idea after the first call. They work with no keys.

5. **Move the date.** Under the story, "Next day" and "+1 week" move the demo's date. "Reset demo" goes back to the
   start.
6. **Follow-ups.** KaasuPesu calls again by itself after a missed promise, at a callback time, or when a bill
   passes 45 days. The buyer's phone shows the tag "Automatic follow-up" and the reason. It makes one call at a time and at
   most three automatic calls for a bill. It never calls on page load. The owner makes the first call to a buyer.
7. **"Don't call me again."** On the buyer's phone, tap the sample reply that asks not to be called again (in
   Hindi, *"mujhe dobara call mat karna"*). KaasuPesu says sorry, ends the call and tells the owner. After that, it
   does not call that buyer again.
8. **The owner's controls.** On Bills: "Mark paid", "Pause calls" and "Resume calls". In Owner chat, say it:
   *"John pay pannittaaru"*, then *"Aamaa"*. KaasuPesu reads back each command and waits for a yes.
9. **Interest and the complaint.** A bill past 45 days shows an interest estimate under the MSME law. The
   interest is compound, with monthly rests, at three times the RBI Bank Rate. When the calls fail, "Complaint draft" opens a
   draft for the MSME ODR portal. The owner can approve the draft. Nothing is filed.
10. **UPI.** On the Settings tab, type the supplier's UPI ID. The "Pay now" button in the WhatsApp bill then becomes a
    `upi://pay` link for the bill's amount.
11. **Numbers.** The top of Bills shows the unpaid amount, the average days to payment and the promises kept.
12. **The ROI meter.** Mark a bill paid on Bills. Type your own yearly borrowing rate on the Settings tab. The
    meter shows the rupees recovered, the days against the 73-day national average, and the interest saved. It shows
    no interest figure until you type a rate. The figure is an estimate.
13. **The invoice number.** Press "Bill page" on a bill. Type an invoice number. The number shows on the bill, in the
    WhatsApp bill and in the complaint draft. The number is optional.
15. **The Audit tab.** Press "Audit" on the owner's phone. Each call has one row with a level: High, Medium or Low.
    Rules set the level, and the row lists the reasons. Press "Transcript and data" to see the owner's note, the
    whole transcript and each saved field by its name. A spoken message shows the score of the browser's speech
    recognition, if the browser gives one. One row of buttons filters the calls by disposition, such
    as Promised or Dispute. A second row filters them by date: This month or Last month. "Transcript and data" opens
    a sheet, and Close shuts it.
16. **Groups on Bills.** Each bill is in one group: Active calls (a promise that is not past), Unpaid, Call back (the
    buyer asked to be called later), Paused and Paid. A row of buttons above the bills shows one group, or all.
17. **The Contacts tab.** Each buyer has one row: the amount due, the number of bills, and whether KaasuPesu can call
    the buyer. Tap a row to open the buyer's sheet: their totals and one card for each bill, with its last call.
    Close shuts the sheet. A search box finds buyers by name, business or city. "Filters" opens a panel from the
    right, with the language, the call state and the last activity: This month or Last month. Each filter that is on
    shows as a pill, and its × removes it. CRM tags show the language, the city, the call state, a bill past 45 days and an open
    promise. In the sheet, "Bills" and "Calls" open those tabs with only that buyer, and "Call now" starts a call.
    "Add" opens a sheet. Say or type one line, such as "Suresh, Suresh Textiles, Tiruppur, Tamil", and
    KaasuPesu fills the fields. Check them, then press Save. "Import CSV", the arrow button, shows a sample file of 10 buyers and adds
    them. KaasuPesu simulates the import and reads no file.
18. **The Settings tab.** It shows which AI parts are on, and it holds the borrowing rate and the UPI ID. The demo
    starts with 12 sample buyers, with bills in every group. "Reset demo" brings them back.
19. **The Dashboard tab.** It shows the owner's numbers in one place. The top card has the amount outstanding, the
    amount past 45 days and the amount recovered. It also has the average days to pay, the promises kept and the
    follow-ups due. Two bar charts show the bills by group and the unpaid bills by age. Two lists show the promises
    due and the largest dues. The app opens on the Dashboard. Its buttons open Owner chat, Bills, Contacts, Add
    contact and Audit. A tap on a group bar opens Bills with that group. A tap on a buyer opens Bills with only
    that buyer.

The date of the demo shows beside the clock, on the laptop and on the phone. KaasuPesu works from that date.

The browser keeps the bills, the date, the UPI ID, the borrowing rate and the invoice numbers after a reload. Press "Reset demo" before you show the demo.

## Where the AI is

The AI agent layer, step by step with its fallbacks, is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#the-ai-agent-layer).
No model is fine-tuned.

The AI hears and understands people. The code decides what happens next. KaasuPesu speaks only approved lines.

- **Understanding.** GPT (`gpt-6-luna`) reads the owner's Tanglish note: who to call, how much, the bill date and
  the calling language. It also labels each reply from the buyer: promised, vague, paid, dispute, call later, wrong
  person, unclear or "don't call me again", with the date and the tone. The requests are built in
  [src/ai.js](src/ai.js).
- **Checking.** The code accepts only those eight labels and works out every date again itself. A "promise"
  without a date it can resolve counts as vague. If the AI fails or no key is set, the built-in rules in
  [src/parse.js](src/parse.js) take over.
- **Speaking.** Every line KaasuPesu says is a fixed string per language in [src/lines.js](src/lines.js), spoken
  by an ElevenLabs voice, with an Indian voice for each language. A model never writes these lines, for three reasons:
  - The Round 1 spec quotes KaasuPesu's lines word for word, and each quoted line is a test.
  - On a call to a customer about money, a model could invent an amount, a date or a legal threat, and one bad
    line could cost the owner that customer.
  - The line about the MSME law has to be exactly right every time.
- **The Dashboard brief.** The code picks whom to call today and why. With the OpenAI key, GPT words a good word and
  a headline from those facts. The code gives GPT no digit and refuses an answer with a digit, so every amount and
  date on the screen comes from the code. Nobody hears these two lines. With no key, the built-in rules write them.

What GPT adds, checked on 28 Nov by typing lines that aren't in the script into the app's own conversation code,
with a real OpenAI key (see the verification log in [CLAUDE.md](CLAUDE.md)):

| Line not in the script | Built-in rules only | With GPT |
|---|---|---|
| Owner: "Ramesh-ku oru call podu, Sharma Garments Delhi. Naarpadhu aayiram innum varala, October 12 bill." | Asks for the amount again: "Evvalavu baakki irukku?" | Reads the bill back: "Sharma Garments, ₹40,000, October 12 bill." |
| Buyer: "Main accounts nahi dekhta, Suresh ji se baat kariye" | Hears no date and asks "Could you give me a date that works for you?" | Understands it's the wrong person: "Oh, sorry to bother you. Could you tell me who handles payments?" |
| Four more: "agle mahine 5 tareekh tak pakka kar denge", a complaint about defects, "kal hi NEFT kar diya tha" and an English note | Right | Right |

The rules already cover the scripted demo and close variants. GPT catches what they miss, such as numbers said
in Tamil or a buyer who isn't the right person.

## Two ways it runs

| | Without keys (default) | With keys in `.env` |
|---|---|---|
| Hearing speech | Wispr Flow (the app) types into the box; or the mic button, with Chrome's speech recognition (en-IN) | The same; with `WISPR_API_KEY` too, the mic button records for the Wispr Flow API, told which languages to expect and the names to listen for |
| Reading the note and the replies | Built-in rules (`src/parse.js`) | OpenAI `gpt-6-luna` with strict JSON output, re-checked by the same rules |
| KaasuPesu's voice | The browser's voices | ElevenLabs Eleven v4 (`eleven_v4`), a voice for each language (Vidya for Hindi and Nila for Tamil, two library voices made for calls, and the owner's own cloned voice for English), and a tone on each line: warm, gentle about a missed promise, calm for the MSME law, cheerful when the buyer commits |

To turn on the keyed path, copy `.env.example` to `.env` and add `OPENAI_API_KEY` and `ELEVENLABS_API_KEY` (and
`WISPR_API_KEY`, once Wispr has approved your access), then run `npm start`, and `npm run smoke` to check the keys. `docker compose up` never
uses keys. Wispr is used only when the OpenAI key is set too. The line at the top of the app shows which path is
on, and ends "OpenAI key not set" without one. Keys stay on the server and never reach the browser.

The live link on Vercel runs the same listening (ElevenLabs Scribe), voice and reading through one Vercel Function, [api/ai.js](api/ai.js), when
`OPENAI_API_KEY` and `ELEVENLABS_API_KEY` are set in the Vercel project's Settings → Environment Variables (then
redeploy). Anyone with the link spends those keys, so use keys with a spend limit. Without them the link is the
keyless demo.

### Environment variables

All of them are optional: the app starts and works with none, and `docker compose up` passes none in.

| Variable | What it does | Default |
|---|---|---|
| `OPENAI_API_KEY` | Turns on GPT reading | Empty: the built-in rules |
| `ELEVENLABS_API_KEY` | Turns on the ElevenLabs voice. With `OPENAI_API_KEY` too, and no `WISPR_API_KEY`, ElevenLabs Scribe also listens. The key needs the Speech to Text permission | Empty: the browser's voices and Chrome's speech recognition |
| `WISPR_API_KEY` | Turns on Wispr Flow listening, only together with `OPENAI_API_KEY` | Empty: Chrome's speech recognition |
| `HOST` | The address the server listens on | `127.0.0.1` with `npm start`; `0.0.0.0` in the Docker image |
| `PORT` | The port the server listens on | `8787` |
| `SMOKE_PORT` | The port `npm run smoke` uses for its own server; read from the shell | `8797` |
| `CHECK_PORT` | The port `npm run check` uses for its own server (from the shell) | `8796` |
| `PLAYWRIGHT_CORE` | Where `npm run check` finds playwright-core (from the shell) | The copy in npm's npx cache |
| `CHROME_BIN` | Where `npm run check` finds a headless Chromium (from the shell) | Playwright's cached headless shell |

## Docs

Each doc has one job, and none repeats another. They follow the Karpathy guidelines: assumptions are written
down, nothing is added that isn't needed, and every claim names the check that proves it.

| Doc | What it answers |
|---|---|
| [docs/PRD.md](docs/PRD.md) | What KaasuPesu must do and why; each requirement names the test that checks it |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How it is built: components, the two paths, sequence and state diagrams, data, security, failures |
| [docs/ENGINEERING.md](docs/ENGINEERING.md) | How it was built with a coding agent, and how to check every claim |
| [CLAUDE.md](CLAUDE.md) | The coding agent's project memory: rules, done-means, decisions, assumptions, verification log |
| [llms.txt](llms.txt) | The same map, for LLM agents |
| [docs/round1.md](docs/round1.md) | The source spec: the Round 1 texts |

`npm test` runs the tests; every line quoted in the spec is a test fixture.

## Status

- Verified: the keyless path end to end in headless Chromium with zero console errors; a microphone recording
  reaching the server as 16 kHz WAV; with real keys, GPT's reading and the ElevenLabs voice in Hindi and Tamil
  (`npm run smoke`, 28 Nov); and `docker compose up` with no keys, opened at `localhost` and by IP (28 Nov).
- Not verified yet: Wispr with a real key (Wispr's API needs approval, and we don't have a key yet), the whole
  flow with keys in a browser, and the Hindi and Tamil wording, which needs a native speaker.
