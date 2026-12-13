# KaasuPesu prototype

Project memory for anyone, human or Claude, working in this folder. Read it before changing anything.
Update it in the same change whenever the goal, a decision, or what has been verified changes.

## What this is

KaasuPesu ("kaasu pesu", Tamil for "talk money") is a voice agent that chases unpaid bills for small Indian
suppliers. The owner speaks a short note in Tanglish; KaasuPesu reads the bill back, phones the buyer in the
buyer's own language, and reports back with a short summary the owner can read instead of replaying the call.

It is a competition entry. All three Round 1 activities passed on 26 Nov 2026.
Round 2 (a working build, due 30 Nov 2026 at 11:59 pm) started 27 Nov. It needs a public GitHub repo that
starts with `docker compose up` and no keys, a YouTube demo of 3 minutes or less, and a pitch deck PDF; a live link
is optional. The plan is below; the form fields, the deck material and the recording plan are in
`docs/submission.md` (kept on the owner's Mac, out of the repo). The repo is public at
https://github.com/Nithish7680/kaasupesu-elevanlabs (renamed from `kaasupesu`; the old link, which is the one in
the submission form, redirects to it). The Round 1 texts are
in `docs/round1.md`. **The spec is the Activity 2 prompt there: build from that text, not from memory.**

Round 2 was submitted on 30 Nov and shortlisted for Round 3, the in-person finale on Sunday 13 Dec 2026. Round 3
work happens on the local `round3` branch and follows the "Round 3" section below.

## Goal

A working prototype of the Activity 2 prompt that a judge can start with one command, `docker compose up`, and
try in a browser in under two minutes, with no keys. `npm start` (Node 22) works too.

### Done means (every row is a check someone can run)

| # | Check | How to verify |
|---|---|---|
| 1 | Every line quoted in the Activity 2 prompt is a test fixture, and all tests pass | `npm test` |
| 2 | The scripted demo runs end to end through typed text with zero console errors: owner note → read-back → "Aamaa" → call → "30 tareekh tak kar denge" → "So, 30 November" + bill offer → yes → simulated WhatsApp bill → Tanglish summary with "Promise at 0:xx" → Bills shows Promised | headless browser run, see Verification log |
| 3 | The legal line: John hears it (66 days old), Ramesh does not (39 days), a trader owner never does | `npm test` |
| 4 | Priya's call opens in Tamil with "You had said 15 November." | `npm test` |
| 5 | Things going wrong: two failed recordings → text box; "hmm" → asked again; a heard sound-alike amount → choice; an unknown contact → number read back in groups; two unclear replies or two silences on a call → "I'll call back later" | `npm test` |
| 6 | With keys set: `npm run smoke` passes (GPT reads the scripted note and labels a promise in Roman and Devanagari Hindi, ElevenLabs speaks Hindi and Tamil, Wispr transcribes the spoken note); then real Tanglish and Hinglish speech is transcribed (Wispr) and read and labelled (GPT) | `npm run smoke`, then manual. **Not verified yet**: all but Wispr pass (28 Nov) |
| 7 | A recording through the mic reaches `/api/stt` as 16 kHz mono PCM16 WAV, with the speaker's languages (`owner`, or the call language) and the question just asked | headless browser with a fake mic, see Verification log |
| 8 | On a fresh clone with no `.env`, `docker compose up` serves the Owner chat at http://localhost:8787, and the page also loads when opened by IP | fresh clone, then `docker compose up`; see Verification log. Verified on a fresh clone from GitHub (28 Nov) |
| 9 | `.env.example` and the README list every environment variable the app reads, with placeholder values | compare with `grep -rho "process.env.[A-Z_]*" server.js api scripts` |

## Plan to submission (due Mon 30 Nov, 11:59 pm)

In order of risk: if step 2 fails, the judges never see the rest. Each step has a check, a step is ticked only
when its check passes, and each step is one commit.

Confirmed by the organisers' email (28 Nov): the deadline is 30 Nov, 11:59 pm, when the submit button turns off;
if `docker compose up` doesn't start the app, the submission isn't scored; and the deck is checked against the code.

Already true (checked 28 Nov): the repo is public; a fresh clone starts with `npm start` and no keys; no key is in
any file or in the history; there are 2,752 lines of code, and every commit is from 27 Nov or later.

1. ✅ **The server can run in a container** (28 Nov). Route: `HOST` comes from the environment (default
   127.0.0.1); the `Host` check applies only when a key is set; the startup line prints an address a person can
   open (`http://localhost:8787` when listening on 0.0.0.0). Nothing else in `server.js` changes. Check:
   `npm test` passes; with no keys, a request with another `Host` header gets the page; with a key, 403.
2. ✅ **Docker Compose starts the app** (28 Nov). Route: a `Dockerfile` with Node 22 and the app's files, no
   install step, and `HOST=0.0.0.0`; a file named exactly `docker-compose.yml`, with one service on port 8787 and
   no keys; a `.dockerignore` that keeps `.env` and `docs/submission.md` out of the image. Check: Done-means row 8,
   on a copy with no `.env`.
3. ✅ **The page and the terminal explain what is off, as a judge sees them** (28 Nov). A judge runs with no keys
   and may open the port by IP, where Chrome blocks the microphone. Route: when `window.isSecureContext` is false,
   pressing the mic shows "The microphone works only on localhost or HTTPS: open http://localhost:8787, or type.";
   without an OpenAI key, the line at the top of the page ends "OpenAI key not set", and so does the server's
   startup log (the rules suggest a "key not set" message). Check: headless Chromium opened by another name shows
   the mic line when the mic is pressed, and not on `localhost`; with no keys the top line ends "OpenAI key not set".
4. ✅ **The docs match** (28 Nov). Route: `.env.example` and a table in the README list every variable the row-9
   grep finds (adding `HOST` and `SMOKE_PORT`; the organisers' email asks for them in the README); the README puts
   "Try it" first, since a judge must start the app before anything else, starting with `docker compose up` and
   saying to open `http://localhost:8787`; update ARCHITECTURE's
   security section, ENGINEERING's checks, `llms.txt` and this file. Check: Done-means row 9, for both lists;
   every relative link resolves; no doc says the server listens only on 127.0.0.1.
5. ✅ **Push, the judges' test, then a draft** (28 Nov; pushed and tested, and the draft is the owner's to save). Check: GitHub's latest commit
   equals `git rev-parse HEAD`; on a fresh clone from GitHub, `docker compose up` and the scripted note typed in a
   browser reaches the read-back. Then the owner saves a draft in the form with the GitHub link: a draft is
   submitted automatically at the deadline, so the code is in even if a later step slips.
6. ⬜ **Choose KaasuPesu's voice** (28 Nov). The owner chose ElevenLabs. Route: switch only the voice route to
   ElevenLabs, tests first, then the live check with the owner's key. Check: `npm run smoke` hears ElevenLabs speak
   a Hindi and a Tamil line, and the owner approves three samples (the Tamil note to the owner, the Hindi call
   opening, the Tamil call opening).
7. ✅ **Pitch deck PDF, investment-style** (done 28 Nov: `deck/KaasuPesu-pitch-deck.pdf`, kept on the owner's Mac). Route: first look up current prices, with sources, for
   everything the product depends on (OpenAI, Wispr, ElevenLabs, phone calls, WhatsApp messages, UPI payment
   links); then text-first HTML pages printed to PDF by headless Chromium, with facts only from `docs/round1.md`
   and those sources, and the launch plan from the owner (or else the Round 1 pilot). It names the theme,
   Livelihoods and small business, and covers the problem and the solution, the addressable market, what it
   depends on with what each costs and what happens if it gets costly or stops, and the go-to-market plan, plus
   a short business model and team page, as investment decks have. The organisers check the deck against the
   code, so one page says what the prototype does today (calls and WhatsApp simulated; without keys, Chrome's
   speech recognition, the browser's voices and the built-in rules; with an OpenAI key, GPT reading; with an
   ElevenLabs key, the ElevenLabs voice), kept apart from what comes next, and the build page names only the Wispr Flow uses that happened.
   Check: 30 pages or fewer, 10 MB or less; a text extraction finds every section; each "today" claim matches the
   README and the code.
8. ✅ **Demo video** (30 Nov: https://youtu.be/us8WZ4UzxjA, 2:39, linked in the README; cut from the owner's
   5:56 recording on the live link, with an ElevenLabs narrator voice and the owner's own spoken line kept). Route: the recording plan in `docs/submission.md`, by voice, with
   `npm start` and the OpenAI and ElevenLabs keys on; aim for 2:50; upload to YouTube as Public (the email says public, the rules
   allow unlisted too; public meets both), with "made for kids" set to no, and paste the youtu.be share link.
   Check: YouTube shows 3:00 or less, and the link plays in a private window.
9. ✅ **Live link, optional** (in the form: https://kaasupesu.vercel.app, with the owner's keys. 30 Nov: the first one, on the Vercel account connected to Claude, was deleted at the
   owner's request; the owner will import the GitHub repo into their own Vercel account, and `vercel.json` makes that
   work with no settings and no keys; put its link in the README and the form). It goes in the form, so it must be ready before
   Submit; leaving it out never counts against us. Route: the app's static files on Vercel, the form's own
   example host, where HTTPS lets judges use the microphone; plus one function, `api/ai.js`, so the owner's keys in
   the Vercel project's Environment Variables turn on the ElevenLabs voice and GPT reading there (30 Nov, the
   owner's call: the live prototype should show the AI). Without the keys the link is the keyless demo. Check: it
   opens in a private window, the typed and the spoken demo both work, `/api/config` says `tts` and `llm` are on
   once the keys are set, and it stays up until 2 Dec.
10. ✅ **Submit the form** (submitted 30 Nov, 9:53 pm; GitHub's main was `6059036`, tagged `round2-submitted`).
    Check: no email saying the submission went back to draft. Then tag the submitted commit `round2-submitted`,
    and push nothing that could break `docker compose up` before the results on 2 Dec: the judges test later,
    when a fix is no longer accepted.

After submitting, the repo, the video and any live link stay public and working until 2 Dec (the repo until
Round 3 ends if shortlisted).

## Round 3 (the finale, Sunday 13 Dec 2026)

The entry is one of 500 shortlisted for the in-person finale in Bengaluru (check-in from 7:30 am, ends by 8:00 pm).
The organisers' FAQ, read on 8 Dec, says Round 3 continues Round 2: teams keep building on the prototype they
submitted. The detailed instructions come closer to the day, so until they arrive the Round 3 goal is ours: the
complete build of the Round 1 idea (`docs/round1.md`, Activities 1 and 3), not only the Activity 2 prototype.

### The finale rules (read 13 Dec)

The owner pasted the organisers' page (Scaler × Wispr, "India Runs on Voice") on the day.

- Submit between 1:30 and 2:30 pm on a Google Form: the GitHub link, a PowerPoint deck and, as an option, a live link.
- Evaluation round 1 (2:30 to 4:30 pm): a 4-minute slot with a mentor. It has 2 to 3 minutes of live demo, then
  questions. Complete the core task live, then show the strongest feature.
- Mentors ask which parts we built ourselves, what happens when the voice or AI service fails, and who the user is.
- The top 15 teams are announced by 5 pm. Evaluation round 2: 6 minutes on stage for a jury of 7, with the deck and a
  live demo. A recorded video does not count as a demo.
- The jury scores four criteria at 25% each: the problem and the market, the competitive edge and adoption, the
  technical depth, and the risks.
- The rubric, pasted later on 13 Dec: each juror gives 0 to 10 on each criterion. The four questions, word for word:
  "Who is the user, how big is the pain, and how big is the market?", "Why would users switch to this, and can
  others copy it?", "Does the live product deliver, and does the build fit the problem?" and "Do you know what could
  kill it, and do you answer straight?"
- The deck for the finale is `deck/KaasuPesu-pitch-deck-round3-jury.pdf` (23 pages), with a PPTX copy. Its pages
  follow the four parts of the rules page: problem and market (pages 2 to 5), edge and adoption (6 to 10), technical
  depth (11 to 17) and risks (18 to 21). Page 3 shows the MSME Samadhaan figures. Page 8 tells why owners switch and
  if others can copy KaasuPesu. Page 18 names five risks. Page 23 lists phase 1 and phase 2.
  `notes/round3/jury-prep.md` has the stage plan and the answers to likely questions. Both stay on the owner's Mac.

### Rules for Round 3 work

- **Everything is on the `round3` branch, and that branch stays on the owner's laptop** (the owner's call, 8 Dec).
  Never push it, not even as a backup. A `pre-push` hook in `.git/hooks` refuses a push of `round3` and of any
  commit that is not on the local `main`.
- **`main` stays as submitted** until the owner merges `round3` into it on the day and says "push it". The live
  link and the judges' `docker compose up` follow `main`, so neither changes before then. The tag
  `round2-submitted` (`6059036`) marks what the judges scored.
- **The Round 2 rules still hold on this branch**: no key in any file, Docker never gets keys, every change has a
  test or a check, and `npm test`, the scripted demo and `docker compose up` with no keys keep passing after every
  step. A part that needs an account or a key is off by default and turns on with its own key, as the AI parts do.
- **Working notes** (research, plans, prices with their sources) are in `notes/`, kept on the owner's Mac and out
  of the repo, like `docs/submission.md`.

### Assumptions to check (Round 3)

- Work done before 13 Dec counts. The FAQ doesn't say, and commit dates show when the work was done. The owner
  chose to build ahead (8 Dec).
- AI coding tools are allowed at the venue. The Round 2 entry named Claude Code as its coding agent and was
  shortlisted; nothing we have read says so for the day itself.
- The venue's network is shared by 500 teams, so the demo needs a path that works with no internet.

### Plan (fixed 8 Dec; the owner asked for speed, so the plan is ours and the owner reviews the result)

Step 1 is done (9 Dec). All nine items below are on the `round3` branch, and the Verification log has the checks.

Step 1 is everything the Round 1 idea promises that needs no key, no account and no internet. Each item is off
the scripted demo's path, so the Round 2 demo still runs as it did.

1. **A date that can move.** The screen keeps its own `today` (it starts at 20 Nov 2026), with a demo control to
   move it forward and a "Reset demo" control.
2. **Follow-ups on their own.** When the date moves past a promise, or a callback is due, KaasuPesu calls again by
   itself: one call at a time, never when the page loads, never to a paused buyer or to one who asked not to be
   called, at most 3 automatic calls for a bill. The first call to a buyer is always the owner's to start.
3. **"Don't call me again"**, an eighth reply type (`stop_calling`): KaasuPesu apologises, ends the call, tells the
   owner, and never calls that buyer by itself again.
4. **The owner's controls**: pause and resume calls to a buyer, and mark a bill paid, each by a button and by a
   voice note with a read-back and a yes.
5. **Interest under the MSME law** on a bill past the limit, shown on the bill and never spoken as a number.
6. **A complaint draft** for the MSME ODR portal once a bill is past the limit and chasing has failed. The owner
   approves it on the screen. Nothing is filed.
7. **The supplier's own UPI ID** in the bill message as a `upi://` link, when the owner has set one.
8. **Saved data**: bills, calls, promises, contacts, the date and the setting survive a reload.
9. **Numbers** on the Bills tab: the amount outstanding, average days from bill to payment, promises kept.

Step 2 needs the owner's accounts, so it waits for the owner: a real phone call, a real WhatsApp message, the
buyer's screen on a second device, sign-in. The research for it is in `notes/round3/`.

### Decisions for Round 3 (with reasons)

- **Interest starts the day after 45 days from the bill date**, the latest day the law allows, so the figure is
  never overstated; it is compound with monthly rests at three times the RBI bank rate, and the screen calls it
  an estimate. The 15-day rule for a sale with no written agreement would start it sooner; we don't know which
  sales have an agreement.
- **A complaint is "ready" only when the law covers the owner, the bill is unpaid, undisputed and past the limit,
  and chasing has failed** (two calls, or a promise missed after the limit). The Round 1 text says "if that still
  fails" without a rule, so this one is ours.
- **The first call to a buyer is the owner's; follow-ups are KaasuPesu's.** Activity 3 says both "follow-ups happen
  on their own" and "the owner approves the first call to each buyer". At most 3 automatic calls for a bill and one
  a day, so a demo that jumps a month ahead can't ring a buyer ten times.
- **A buyer's "paid" still marks the bill Paid** (the Round 2 decision), now with the date and who said it; the
  owner can mark a bill paid too.
- **The new lines were written in the style of the Round 2 lines, not by the owner**, to save time. They need the
  owner's review like the rest (see "Assumptions to check").
- **Saved data is the browser's storage**, because it works the same under `npm start`, Docker and the live link,
  none of which has a disk the app may write to in all three. It is checked on load and has a version.
- **The ROI meter never invents a rate (13 Dec).** The owner types their own yearly borrowing rate on Settings. With no
  rate, the meter shows the rupees recovered and the days against the national average, and no interest figure.
  Interest saved is simple interest on each paid bill: the amount, times the rate, times (73 minus the days to pay),
  divided by 365. A bill paid after 73 days counts against the total. The 73 days is the Recordent 2026 figure in
  `docs/round1.md`. A bill counts only when it has a paid day. The screen calls the figure an estimate.
- **An invoice number is optional and typed (13 Dec).** The owner types it in "Bill page" on Bills. It shows on the
  bill card, in the simulated WhatsApp bill and in the complaint draft. Nothing asks for it by voice, because a wrong
  number would need a read-back step. The two seed bills carry demo numbers, as they carry demo amounts. The app holds
  the number and no copy of the invoice, so the complaint draft still lists "A copy of each invoice" as needed.
- **The page type is Plus Jakarta Sans (13 Dec).** The owner chose it. It is self-hosted from the two Google Fonts
  subsets (latin and latin-ext), with the SIL OFL licence beside it in `public/fonts/`. The Bricolage Grotesque files
  are gone. The logo wordmark stays as outlined paths. The rupee sign comes from the new font: in a browser its width
  differs from the fallback font's.
- **The Agents tab showed the pipeline (13 Dec). The owner removed it later that day.** The owner asked for AI agents that collect the information, on a
  tab of their own. The tab shows five agents: the Listener, the Reader, the Caller, the Scribe and the Chaser. Each
  card shows what the agent collected, what it runs on (the AI path or the rules) and its fallback. `src/agents.js`
  reads the cards from the state the screen already holds, so the tab adds no data and calls no AI. It answers two
  questions in the finale rules: what we built on top of the APIs, and what happens when a voice or AI service fails.
- **The Audit tab shows how sure KaasuPesu can be of each call (13 Dec).** The owner asked for an audit table with
  the confidence of each call, the whole transcript, a note about the summary and the saved data. No call has a
  confidence value: GPT gives a label and no score, and the rules give no score. Thus `src/audit.js` sets a level by
  rules that anyone can check:
  - Low: the call ended with no clear answer (two silences or two unclear replies).
  - Medium: KaasuPesu asked again, or a detail that the outcome needs is empty (for example, "paid" with no reference).
  - High: neither.

  The row lists its reasons and shows no percentage. Fixed lines write the summary, and the tab says so. The rule
  has two limits. A weak detail, such as "ok" as a reference, counts as captured. A call does not save which reader
  (GPT or the rules) labelled each reply.
- **Each spoken message keeps its speech score, and each call keeps the owner's note (13 Dec).** The owner asked for
  both. Chrome's speech recognition gives a confidence for each result. The app keeps the lowest, to two places. A 0
  counts as no score, because some browsers give 0 when they do not know. Typed text and Wispr text have no score.
  The score does not change the level: no data sets a fair limit, and most replies have no score. The owner's note
  is the list of the owner's messages from the idle or ready step to the call. Only a call that the owner starts from
  Owner chat gets it. An automatic follow-up and a call from Bills get none. Both are optional fields of the saved
  call, so older saved data still loads.
- **Bills groups the bills by promise (13 Dec).** The owner asked for active, unpaid, paid and call-back bills apart,
  and chose these rules. A paid bill is Paid. A buyer paused by the owner, or who asked not to be called, is Paused.
  If the buyer asked for a call later in the last call, the bill is in Call back. A promise for today or a later day
  is an Active call. All other bills are Unpaid: not called yet, a missed promise, a dispute or no clear answer. A row
  of buttons above the bills shows one group, or all. `src/groups.js` holds the rules.
- **The sample buyers are in the demo from the start (13 Dec).** The owner first chose a button, then asked for no
  button. The demo opens with 15 buyers and 14 bills. The browser checks open the page with `?sample=0`, so they
  start from the three buyers of the Activity 2 script. One last step checks the default demo. The five sample
  calls replay through the call engine, so they pass the saved-data checks. The deck page "What the code does
  today" names three sample buyers, so it needs an update.
- **The bottom bar holds only the demo controls (13 Dec).** The owner asked to remove the status line, the "Today"
  label and the prototype note. The demo's date shows beside the clock on the laptop and on the phone, and KaasuPesu
  works from that date. The status line and the prototype note moved to Settings, so the Round 2 notice "OpenAI key
  not set" stays on the page. The rate and the UPI ID moved to Settings too. The ☰ menu lists Owner chat, Dashboard,
  Bills, Contacts, Agents, Audit and Settings.
- **A contact sheet and the Dashboard tab (13 Dec).** The owner asked for both, and for 5 more sample buyers. A tap on
  a contact opens a sheet with the buyer's totals and one card for each bill. The Dashboard reads the same state as
  Bills (`src/dashboard.js`), so it adds no data. Only its brief calls an AI (see "The Dashboard opens with a brief"). The owner asked for a dashboard like ORAI Business
  Suite. Its connector needs a sign-in, so I did not see it. The layout is a common one: KPI tiles, two bar charts and
  two lists.
- **Audit filters and the transcript sheet (13 Dec).** The owner asked for a disposition filter and a date filter with
  this month and last month. The months count from the demo's date, so on 20 Nov 2026 "Last month" is October. Two
  sample calls are in October for that reason. "Transcript and data" opens a sheet, as the bill page does.
  `src/audit-filters.js` holds the rules, and `src/audit.js` did not change.
- **The lines sound like a person (13 Dec).** The owner asked for human words in Owner chat and on the call, in all
  languages. The lines are still fixed strings, so a model never writes what KaasuPesu says. The lines that the
  Activity 2 prompt quotes did not change. The other lines got a spoken style: an acknowledgement ("சரிங்க", "no
  problem"), a polite question and a warm close. Each Hindi and Tamil line keeps the facts of its English gloss and can add
  a soft opening word, because the gloss shows under the line and the browser's voice speaks it. The Hindi lines use "हम" or a form with no
  gender, because a first-person verb in Hindi shows gender. The owner's commands (mark paid, pause, resume) did not
  change: the tests pin them, and the demo does not use them.
- **The demo date stays 20 Nov 2026 (13 Dec).** The owner first chose to move it to 13 Dec 2026. A count found about
  450 date lines in 24 files, and the MSME interest maths was among them. Thus the owner chose to skip the move.
- **Contacts is a small CRM (13 Dec).** The owner asked for filters, a date partition, CRM tags and jump buttons. The
  month filter uses the buyer's last activity: the latest bill, call or payment. "Bills" and "Calls" in a buyer's
  sheet open that tab with only that buyer, and a pill clears the focus.
- **Add contacts, the Dashboard first, and one theme (13 Dec).** The owner asked for three ways to add a buyer.
  "Add contact" opens a sheet, where a spoken or typed line fills the fields (`src/contact-entry.js`). The owner checks
  them before Save. "Import CSV" shows a sample file of 10 buyers, and KaasuPesu simulates the import. The app opens on the
  Dashboard. Its buttons to the other tabs went later that day (see "The Dashboard opens with a brief"). The checks' script mode (`?sample=0`) still opens on Owner chat.
  Only the turmeric theme shows. The Theme button is gone, and the ₹500-note styles stay in `index.html`.
- **Contacts filters in a side panel (13 Dec).** The owner found the three rows of filter buttons cluttered. A search
  box (name, business, city), a "Filters" panel that slides in from the right, and a removable pill for each filter
  that is on replace them. The slide plays only when the panel opens. The search box keeps its cursor across renders.
- **The Dashboard opens with a brief, and GPT can word it (13 Dec).** The owner asked for a welcome line, a good word,
  a headline for the day and whom to call, with the owner's API key. The owner also asked to remove the row of buttons
  to the other tabs. The rules:
  - The welcome line follows the clock. Before noon it is "Good morning", before 5 pm "Good afternoon", then "Good
    evening". It names the business, because `OWNER` has no person's name.
  - "Whom to call today" uses the follow-up rules and the call guard. The order is a missed promise, then a request for
    a call back, then the 45-day limit. A reply with no date and a buyer not called yet come last. The largest amount comes first in
    each reason. The list shows 3 buyers, each with a Call button. The headline counts all of them.
  - With the OpenAI key, GPT words the good word and the headline. Code picks the buyers, the reasons and the count,
    and gives them to GPT with no digit. Code refuses an answer with a digit or a long line, and then the rules'
    words stay, with no notice. The answer stays in memory only.
  - This changes two rules. The Dashboard now calls an AI. "A model never writes what KaasuPesu says" now covers each
    line that a buyer or the owner hears. The brief's two lines are the one text that a model writes, and nobody
    hears them.
- **Phase 2 (13 Dec, the owner's list).** Phase 2 adds three parts:
  - Real WhatsApp messages to the buyer. Today the WhatsApp bill is a mockup.
  - A WhatsApp bot for the owner. The owner talks to KaasuPesu on WhatsApp and starts a call from the chat.
  - A Tally integration. KaasuPesu reads the bills from Tally and calls the buyer when a bill is more than 45 days old.

  The deck adds one rule to the Tally item: the owner approves the first call to each new buyer. The decision "The
  first call to a buyer is the owner's" says so, and so do deck pages 10 and 18. The owner can remove that rule.
  Phase 2 does not list real phone calls. Deck page 21 lists them for the full product.

## Working rules (Karpathy guidelines, applied to this folder)

1. **Think before coding.** Write assumptions and decisions in this file before building on them. If the
   prompt is ambiguous or contradicts itself, record the choice and the reason under Decisions.
2. **Simplicity first.** No build step, no framework, no database. Add a dependency only when the prompt needs it.
3. **Surgical changes.** Touch only what the change needs and match the existing style. Mention unrelated
   problems; don't fix them in passing.
4. **Goal-driven.** Turn every change into a row in "Done means" or a test, run it, and record the result in
   the Verification log. A claim with no check behind it goes under "Assumptions to check".

## How it is built

| Part | File | Note |
|---|---|---|
| Seed data and every line KaasuPesu says | `src/lines.js` | Fixed strings per language. A model never writes what KaasuPesu says. |
| Reading text: amounts, dates, contacts, yes/no, intents | `src/parse.js` | Roman script, plus Tamil-script and Devanagari yes/no words for Wispr's output. |
| The two conversations | `src/flows.js` | One pure decision function per flow: `ownerStep` and `callStep`. |
| OpenAI, Wispr and ElevenLabs request builders and readers | `src/ai.js` | Pure, tested without network. |
| 16 kHz WAV for Wispr | `src/audio.js` | Pure encoder; the browser resamples its recording and this writes the file. |
| Live check of the keyed path | `scripts/smoke.js` | `npm run smoke`; needs the keys in `.env`. |
| Browser check of the demo | `scripts/check-demo.mjs`, `check-page.mjs`, `check-round3.mjs` | `npm run check`: the scripted demo and the Round 3 steps in headless Chromium at 1328x741 and 375 px, with no keys. Needs playwright-core and a headless Chromium on the machine (`PLAYWRIGHT_CORE`, `CHROME_BIN`). |
| Round 3 logic | `src/followups.js`, `src/stats.js`, `src/interest.js`, `src/complaint.js`, `src/upi.js`, `src/store.js`, `src/actions.js`, `src/roi.js`, `src/invoice.js`, `src/audit.js`, `src/groups.js`, `src/sample.js`, `src/dashboard.js` | Pure, tested in Node: follow-ups and the call guard, the numbers, the MSME interest, the complaint draft, the UPI link, the saved data, the owner's actions, the ROI meter, the invoice number and the bill page, the Audit tab, the groups on Bills, the rows and the sheet on Contacts, the sample bills, the Dashboard, and the Audit filters (`src/audit-filters.js`). |
| Local server | `server.js` | Node built-ins only. Listens on `HOST` (127.0.0.1 by default). Keys never reach the browser. |
| Live link's AI routes | `api/ai.js`, `vercel.json`, `.vercelignore` | One Vercel Function (Web `fetch` signature) for config, voice and reading, with keys from the Vercel project's Environment Variables. Repeats `server.js`'s HTTP glue on purpose, so `server.js` and the Docker image stay unchanged; both share `src/ai.js`. |
| Container | `Dockerfile`, `docker-compose.yml`, `.dockerignore` | Node 22 and the app's files, no install step. Listens on 0.0.0.0 and never gets keys. |
| Pitch deck (local only) | `deck/` (ignored by git): `deck.html`, `render.mjs`, `textcheck.py` | HTML printed to PDF by headless Chromium in IBM Plex Sans. `render.mjs` checks the ASD-STE100 rules; `textcheck.py` reads the PDF as pypdf does. |
| Screen | `public/index.html`, `public/app.js`, `public/ui/`, `public/fonts/` | Vanilla JS; imports the same `src/` modules the tests use. `public/ui/` holds the views, the voice queue, the themes and the saved data. One self-hosted font (OFL). |
| Logo (not served) | `brand/` | A coin with a speech tail and a drawn ₹, in two colourways: SVG (mark, lockup, favicon) and transparent PNGs. Not in the image or the Vercel build, so it can't affect `docker compose up`. |

Two paths:

- **Demo, no keys.** Typed text always works, and so does Wispr Flow, the dictation app, which types into the
  box; the mic button uses the browser's speech recognition (en-IN) and the
  browser's voices where it has them. The rules in `parse.js` read the text. They understand the scripted lines
  and close variants, not free speech.
- **AI, keys in `.env`.** Wispr Flow's REST API transcribes (16 kHz WAV; it listens for Tamil and English from
  the owner, or the buyer's language and English, with the contact names and the last question as context).
  With no Wispr key, ElevenLabs Scribe v2 transcribes the same WAV with the ElevenLabs key (13 Dec). It detects the
  language itself and gets the contact names as key terms. `/api/config` then says `stt: 'elevenlabs'`.
  ElevenLabs Eleven v4 (`eleven_v4`) speaks, with a voice made for calls in each language and a tone tag on each line. OpenAI `gpt-6-luna` (Chat Completions, reasoning effort `none`, strict JSON
  schema) reads the owner's note and labels the buyer's reply. Each key turns on its own part. Code re-checks every
  label against the eight intents and re-resolves every date; any error, refusal or unreadable answer falls back
  to the rules, and a failed voice falls back to the browser's.

Docs, one job each: `docs/PRD.md` (what and why; each requirement names its test), `docs/ARCHITECTURE.md` (how it
is built), `docs/ENGINEERING.md` (how it was built and how to verify it); `llms.txt` indexes them for agents. When a
change affects a doc, update that doc in the same commit, and keep each fact in one place: the docs link here for
decisions and the verification log instead of copying them.

## Decisions (with reasons)

- **Today is pinned at 20 Nov 2026** (`TODAY` in `src/lines.js`). The prompt asks for it; it keeps the demo identical every run.
- **"12-aam thethi" on its own resolves to 12 November, not 12 October.** The prompt's rule (bill dates resolve to
  the most recent past date) contradicts its own example, and the rule wins. Saying the month gives October.
- **The sound-alike choice is asked only for amounts that were heard**, not typed. Otherwise the prompt's scripted
  read-back of ₹40,000 in step 3 could never happen, because 40,000 is itself a sound-alike of 14,000.
- **The legal line follows the bill's age and the owner's type, not the status chip.** A bill can be "Missed"
  and still be past 45 days.
- **A promise needs a date the code can resolve.** A model saying "promised" without one is treated as vague,
  so KaasuPesu never records a promise the buyer didn't clearly make.
- **Any negation at a yes/no question means no** ("don't send it", "not sure", "ok but not now"). A missed yes costs
  one re-ask; a false yes sends a bill or starts a call.
- **A promise must be committed and plausible:** a date that is negated ("30 tak nahi ho payega"), hedged
  ("maybe", "koshish"), or more than 90 days ahead is vague, never a promise. "No problem" is not a negation.
- **At the amount choice, any amount said is the owner's answer**; "illa" asks for the amount again.
- **Amounts in crore are read too (29 Nov), and units must fall**: "2 crore 50 lakh" adds up, but an amount said
  twice ("one crore ... One CR") or corrected ("forty thousand illa, fourteen thousand") reads as the amount said
  last, like the contact named last. GPT often gives no amount for an approximate one ("one crore kitta"), and then
  the rules fill the gap.
- **At the read-back, a correction in the answer is applied first (29 Nov)**: "Hindi-la call pannu" reads back
  again in Hindi. "pannu" alone counts as a yes, so before this KaasuPesu called in the old language. Language
  names count in Tamil script and Devanagari too ("ஹிந்தியில்", "हिंदी"), and the one named last wins. Naming the
  language already read back is not a correction (30 Nov), so "ஹிந்தியில் call பண்ணுவியா?" at a Hindi read-back
  starts the call, and so does restating it with no yes or no word ("ரமேஷுக்கு ஹிந்தி."), since that confirms what was
  read back. A yes counts in whichever script Wispr Flow chose: "आमा" (aamaa in Devanagari), "पन्नु", "कल्पना" (how
  Flow wrote "call pannu" twice), and any
  Tamil form that starts with பண்ணு or பண்ணட்டு ("பண்ணுவியா?", "பண்ணட்டுமா?"); the negative forms ("பண்ணாதே",
  "பண்ணல") start differently, and any no-word still wins first.
- **A year said with a date is kept (29 Nov)**: a bill date after today (20 Nov 2026), such as "November 28, 2026",
  is asked again. Before, it moved to the year before, so a bill from the day before became a year old and the
  buyer heard the MSME law line. A date said without a year still resolves to the most recent past date.
- **A bill-book look, not a template (29 Nov)**: the owner said the first refresh still looked AI-generated, so the
  same-everywhere rounded boxes went. Bills are ruled rows with the amount in monospace, not cards; a status is
  coloured text, not a pill; the tabs are underlined; the quick inputs are quiet "demo" links; times, dates and the
  status line are monospace. Ink is the action colour, and haldi (turmeric) yellow marks only the voice box and what
  the owner and the buyer said. System fonts only, so no font file reaches the server or the image. A press and the live mic
  move (not under reduced motion), and an empty summary value reads "None".
  The header adds the Tamil name, காசு பேசு, and a bill's amount is its own span; IDs and checked text are unchanged.
- **Wispr Flow, the app, is the main way to speak (30 Nov)**: the owner pointed out that judges may already have
  Wispr Flow installed. Flow types into whichever box has the cursor, in the languages it hears, so the text box is
  the voice box: "Talk with Wispr Flow: click the box, hold your Flow shortcut and speak, then press Enter." The
  cursor follows the conversation from the owner's box to the buyer's when a call opens. The browser mic stays, as
  "No Wispr Flow? Hold to talk", for judges without Flow and because the README and the deck name Chrome's
  recognition. Without an OpenAI key the hint names no languages: the rules read English letters (a note in Tamil
  script whose names, amount and date are in English letters still reads; whole Tamil-script words do not).
- **Text that lands in the box all at once counts as heard and sends itself (30 Nov)**: Wispr Flow puts its
  transcript in the box in one go (a paste), while typing adds one character at a time. So a one-shot insert is
  marked as voice, a heard amount still gets the sound-alike question, and it is sent 0.8 s after it settles; typed
  text still waits for Enter. A judge who pastes a line counts as speaking it. How Flow itself inserts its text is
  untested until the owner tries it; if it doesn't send itself, Enter still sends it.
- **Amounts are spoken the Indian way (30 Nov)**: the voice hears crore, lakh and thousand while the screen keeps
  ₹2,50,000. Each form was spoken by ElevenLabs and transcribed back (by OpenAI: the ElevenLabs key has no
  speech-to-text permission). "2,50,000" came back as "two hundred fifty thousand" in Hindi and garbled in Tamil,
  "1,00,00,000" garbled in all three languages, and the English "₹40,000" as "the all forty thousand". English
  gets words with "rupees" after ("two lakh fifty thousand rupees"), as Indian English says it and as ElevenLabs
  advises (spell numbers out); Hindi and Tamil keep the digits with their own unit words (2 लाख 50 हज़ार,
  2 லட்சத்து 50 ஆயிரம், ஒரு கோடி), which each voice reads in its own language. The browser voice gets the English form.
- **Dates are spoken the way each voice reads them (30 Nov)**, checked the same way as amounts, while the screen
  keeps "October 12". Tamil gets the month in Tamil script and "N-ஆம் தேதி" ("அக்டோபர் 12-ஆம் தேதி", with endings
  joined: "தேதிக்குள்ள", "தேதின்னு"): a bare day ran into the next word ("பனிரெண்டுபில்") or came back garbled.
  Hindi gets the day as a word and the month in Devanagari ("तीस नवंबर"): "तो, 30 November" came back as "तो तूस
  नोवेंबो". English gets an ordinal ("30th November", read "thirtieth"). The browser voice gets the English form.
- **Two phones side by side (30 Nov)**: the owner asked for an owner's phone and a buyer's phone, so a viewer of
  the video sees both ends of the chase at once. The owner's phone has Owner chat (with the five demo shortcuts)
  and Bills; the buyer's phone has KaasuPesu's call, the sample replies and the WhatsApp bill the buyer receives.
  The Call tab is gone, and a call no longer switches screens: the cursor moves to the buyer's box, and on a narrow
  screen the phones stack and the buyer's scrolls into view. Plain JavaScript, not React (the owner's first
  thought): the free Vercel tier serves a static app with no build step, and the rules above say no framework.
- **A WhatsApp notification when the bill is sent (30 Nov)**: the owner asked for one when KaasuPesu says it sends
  the bill. On the buyer's yes, a banner drops in at the top of the buyer's phone, as a phone shows a WhatsApp
  message: "WhatsApp · now", the owner's business, the amount, the bill date and the promised date, and the owner's
  initials. It leaves after 6 s; the bill stays in the call. It is its own element beside the buyer's screen,
  because that screen re-renders on every change and would replay the drop. A green dot, not WhatsApp's logo,
  which is a trademark. Simulated, like the bill: nothing is sent.
- **A turmeric poster, with the story beside the phones (30 Nov)**: the owner found the two-phone page plain. The
  page is haldi yellow ("kaasu" is an old gold coin) with black phones; a column on the left says what KaasuPesu
  does and lights up the five steps of the demo as the app reaches them (the note, the read-back, the call, the
  WhatsApp bill, the summary). The phones look like phones: a status bar, an app bar on the owner's, a lock screen
  with the time until KaasuPesu rings, then a caller screen, and the bill shaped like a WhatsApp message. Type is
  Bricolage Grotesque, self-hosted (SIL OFL, licence beside it in `public/fonts/`; replaced by Plus Jakarta Sans on
  13 Dec, see "The page type" under the Round 3 decisions), served by `server.js` and by
  `vercel.json`, so no font comes from another site. The wide layout fits itself to the window, as browser zoom
  would: it is laid out for about 1300 by 990 px and scales down on a smaller screen (75% on the owner's 1322 by 746
  window, the zoom the owner chose by hand), never below 65% and never above 100%; narrow windows stack instead.
  The owner then asked for tablet size: the frames are 520 px wide with a hole-punch camera, so both conversations
  show more lines, and the layout is sized for about 1560 by 990 px.
- **The logo is a speaking coin (30 Nov)**: "kaasu" is an old gold coin and "pesu" is to talk, so the mark is a coin
  with a speech tail and a rupee sign inside, and the silhouette alone says both. It is two flat colours, the page's
  own ink `#161616` and haldi `#f2b200`, in two colourways: an ink coin for light and haldi pages, a haldi coin for
  dark pages and for the favicon (an ink one vanishes on a dark tab bar). The ₹ is drawn as strokes because Bricolage
  Grotesque has no ₹ glyph, and no Tamil either. The wordmark "KaasuPesu" is Bricolage outlined to paths (Kaasu at
  800, Pesu at 500: the heavy coin, then the lighter talk), so no logo file needs a font. A heavier favicon variant
  opens the gap between the ₹'s bars so it holds at 16 px. The Tamil name is not in the lockup: no Tamil font ships
  with the repo. The files are in `brand/`. The page draws the logo once, as an SVG sprite in `public/index.html`
  (the header's mark and the bold one), coloured by the page's own tokens so it flips with the theme; the owner
  phone's app bar uses the bold one, and the header sets "Kaasu" at 800 and "Pesu" at 500, as the lockup does. The
  favicon is a `data:` URI (a haldi coin, every `#` written as `%23`), so no new file needs the server's `STATIC`
  map, `vercel.json` or the server test. In the ₹500-note theme, now the default, the header mark and the app icon
  are a teal coin with a white ₹ (set through `--logo-coin` and `--logo-glyph`); the favicon stays the haldi coin.
- **The ₹500-note theme is the default (30 Nov)**: the owner asked for a theme like the ₹500 note. The page takes
  the note's stone grey and peach, the teal-to-blue of its colour-shifting ink, engraved wave and rosette lines, a
  dashed colour-shift thread beside the story, and microtext ("KAASUPESU · காசு பேசு · कासु पेसु") along the top
  and bottom. It is an homage, not a copy: no portrait, no national emblem, no bank wording and no "500", because
  reproducing Indian banknotes is restricted and the emblem's use is protected by law. A small Theme button at the
  bottom left of the window (the owner's choice) opens a menu of the two themes and brings back the turmeric poster;
  when the layout stacks it sits below the phones, so it never covers a phone's text box. The choice is kept in the
  browser when storage allows. The accent variable is
  `--accent` now, not `--haldi`, since it is teal in one theme and turmeric in the other. The story column also
  says the MSME rule in one line ("Past 45 days, it tells the buyer, politely, what the MSME law says"), so a
  viewer knows it before John's call plays it.
- **The contact named last wins** ("Ramesh illa, John-ku" means John); naming a saved contact when asked for a
  number switches to it.
- **Chasing the same bill again keeps its calls and promise**; only the amount and the call language update.
- **With a key set, the server answers only `Host: 127.0.0.1:PORT` or `localhost:PORT`**, so a DNS-rebinding page
  can't spend it. Without keys any address is answered: there is nothing to spend, and a judge may open the Docker
  port by IP.
- **New contacts default to English** for calling; the read-back says the language and the owner can correct it.
- **A buyer saying "paid" marks the bill Paid** and the summary tells the owner to check the bank. Nothing checks a bank.
- **OpenAI and Wispr Flow replace Claude and Sarvam (27 Nov).** The user has OpenAI and Wispr keys, not Anthropic
  or Sarvam, and Wispr is the competition's partner. Plain `fetch`, no SDK, so the app has no dependencies.
- **Reading model: `gpt-6-luna`** (OpenAI's most efficient model on its models page, 27 Nov 2026) with reasoning
  effort `none`: this is labelling on a live call, so speed matters more than depth.
- **Voice: ElevenLabs `eleven_multilingual_v2`, replacing OpenAI's `gpt-4o-mini-tts` (28 Nov).** The owner chose
  ElevenLabs. Multilingual v2 is ElevenLabs' quality model on the text-to-speech endpoint and lists Hindi and Tamil;
  its docs say it reads numbers and dates better than Flash v2.5, which matters for amounts, dates and phone digits,
  and they put the v4 models on Text to Dialogue, not this endpoint. It takes no `language_code`: it speaks the
  language of the line's script. One Indian customer-care voice per language, from the ElevenLabs library: Anika
  for Hindi, Harini for Tamil and Indian English. It costs $0.08 per 1,000 characters (about a minute of speech),
  against OpenAI's estimated $0.015 a minute. `ELEVENLABS_API_KEY` turns on only the voice, and the `Host` check
  with it; without it, the browser's voice speaks. OpenAI had deprecated `gpt-4o-mini-tts` (shutdown 6 Jan 2027).
- **Voice: Eleven v3 with a tone on each line, and voices made for calls (30 Nov)**, replacing Multilingual v2 at the
  owner's request for an emotive, human voice that does not sound like AI. Eleven v3 takes audio tags; each line
  carries a tone (`[warmly]` by default, `[gently]` for a missed promise, `[calmly]` for the MSME law, `[cheerfully]`
  when the buyer commits), and only the server adds the tag, so the screen and the browser's voice never see it.
  Voices from the ElevenLabs library, chosen by what they were made for: Tarini (Hindi), "calm and assertive" for
  collection calls; Yazhini (Tamil), "friendly and warm" for human-like calling agents; Harini stays for English.
  Stability 0.5, v3's "Natural". v3 is slower (about 2 s a line warm, up to 15 s for the first request of a
  session), so the app asks for every line's audio at once and warms the voice up with the greeting on load. In
  some takes v3 misread Tamil day digits ("15-ஆம்" as the 11th), so Tamil days are now ordinal words
  ("பதினைந்தாம் தேதி"). Most of ElevenLabs' pricing pages list v3 at the same price per character as Multilingual v2.
  The same day the owner moved it to **Eleven v4** (`eleven_v4`), ElevenLabs' most emotive model, at the same API
  price as v3 ($0.08 per 1,000 characters; v4 Turbo is $0.04): it passed the same checks, warm or cold.
- **Wispr may write Tamil in Tamil script and Hindi in Devanagari** (Wispr says Hindi plus English does not give
  Roman Hindi). The model is asked for names and dates in English letters, because the rules re-read them, and
  yes/no also matches Tamil-script and Devanagari words, with the same negations as the Roman list (later, wait,
  wrong, cancel, stop). "ना" is not a no: it softens a yes.
- **Wispr listening is offered only when GPT reading is on** (`/api/config`): Wispr may write Tamil or Devanagari,
  which the Roman-script rules can't read. With a Wispr key alone, the browser's recognition is used.
- **The repo is public** (the user chose it; judges need access). Commits use the account's GitHub noreply address.
- **Docker Compose, because the build rules require it (28 Nov).** The judges run `docker compose up` on the repo
  with no keys and open the port in `docker-compose.yml`. (A note earlier that day said no Docker; it was written
  before the rules were read.) The image is Node plus the app's files, with no install step. Inside the container
  the server must listen on 0.0.0.0, and a judge may open the port by IP, so the `Host` check applies only when a
  key is set: without keys there is nothing to spend. Docker never gets keys: compose passes none and
  `.dockerignore` keeps `.env` out of the image, because a client can fake the `Host` header and a container
  listening on 0.0.0.0 can be reached from the network. The AI path runs with `npm start`, on 127.0.0.1 only.
- **The pitch deck is text-first, in ASD-STE100 Simplified Technical English, in IBM Plex Sans (28 Nov).** The
  judges read the words, not the pictures, and the owner asked for STE and for a font other than the default. It
  stays out of the repo (`deck/` is ignored), like the form text. Its facts come only from `docs/round1.md` and
  sourced prices, and its page "What the code does today" was checked against the code, because the organisers
  check the deck against the code.
- **Planned: the WhatsApp bill shows the supplier's own UPI ID**, because a payment-gateway link costs 2% plus GST
  (₹800 plus GST on a ₹40,000 bill; Razorpay, November 2026). A gateway link stays an option.
- **No layer folders and no Python rewrite (28 Nov).** Clean architecture's dependency rule already holds: `src/`
  imports only `src/` (no network, files or DOM), and `server.js` and `public/app.js` depend on it, never the
  reverse. The browser must run JavaScript and shares the tested `src/` modules with Node; Python would split the
  logic across two languages. Before the deadline neither earns a point, and each puts the working demo at risk.

- **The live link may carry the owner's keys (30 Nov)**, reversing "no keys on Vercel": the owner wants the live
  prototype to show the ElevenLabs voice and GPT reading. The keys go only in the Vercel project's Environment
  Variables, read by one function, `api/ai.js`; the browser never sees them, and `server.js`, `.env` and the Docker
  image are unchanged (Docker still never gets keys). A public link spends the keys for anyone who opens it, so the
  keys should carry a spend limit (an OpenAI project budget, an ElevenLabs key credit limit); the function also
  caps every input as the server does and allows 300 AI calls an hour per visitor address in each instance, enough
  for several full demos, since the page asks for every line's voice at once. Wispr is not offered there. Since
  13 Dec, ElevenLabs Scribe listens there when both keys are set, as on the local server. The HTTP
  glue repeats `server.js`'s rather than moving it into a shared module, so nothing on the judges' Docker path
  changed the day of the deadline; `test/vercel.test.js` pins the function's checks.
- **At most two voice requests at once (30 Nov)**: the owner's ElevenLabs plan answers 429
  `concurrent_limit_exceeded` past three requests at once, and the page asked for every line of a call together, so
  some lines fell back to the browser's voice. `public/app.js` now queues them, two at a time in the order they play;
  the conversation never waits for the voice, and the next line is still ready while one plays.

## Out of scope for the prototype

Real phone calls, WhatsApp sends, the ODR complaint on the portal, a check of UPI payments, sign-in, and more
than one owner. Round 3 added the interest estimate, the complaint draft and saved data.

## Assumptions to check

- "Built on the Docker Compose template" (the organisers' email): the FAQ says there is no specific template and
  points to Docker's getting-started guide, so a plain `docker-compose.yml` is assumed to be enough.
- The judges run `docker compose up` on a clean copy of the repo, with no `.env` and no keys, then open the port in
  `docker-compose.yml` in a browser, possibly by IP rather than `localhost` (from the build rules read on 28 Nov).
  The rules' example is `3000:3000`; we keep `8787:8787`, because they open whichever port the file names.
- The rule that your own code is written during the event: the prototype was first built on 26 Nov, during
  Round 1 (the event opened on 5 Nov), and every commit is from 27 Nov or later. We read that as during the event.
- (13 Dec) The finale scores four criteria at 25% each (see "The finale rules"). The weights of the first form no
  longer apply.
- The deck is read as text, so every point must be selectable text, not an image.
- The deck's per-minute cost for speech recognition ($0.006) is OpenAI's estimate from its March 2025 launch of
  that model, not checked again on 28 Nov. Its voice cost uses ElevenLabs' estimate that 1,000 characters are about
  a minute of speech (the four samples on 28 Nov: 14 to 16 characters a second). Its launch plan is a proposal for the pilot,
  not a result. Its price (changed 13 Dec) is a fee on each paid bill, not ₹499 a month. The pilot sets the share.
- The Hindi and Tamil lines in `src/lines.js` need a native speaker's review before anyone hears them for real.
- The Wispr path works with a real key: untested. On 27 Nov the user couldn't create an organisation or an API key
  on platform.wisprflow.ai (the API needs Wispr's approval), so `WISPR_API_KEY` stays empty and speech uses the
  browser's recognition. Anything in `WISPR_API_KEY` sends every recording to Wispr, with no fallback.
- Which script Wispr returns for Tanglish and Hinglish is unknown until a real run. If Tamil script breaks the
  owner's read-back or amount choice, set `LISTEN_LANGUAGES.owner` in `src/ai.js` to `['en']`.
- The ElevenLabs voices changed on 13 Dec, by the owner's choice: Vidya (Hindi, `6V9kz8WiEZCuxIP4zw8F`) and Nila (Tamil,
  `V9LCAAi4tTlqe9JadbCo`) are library voices made for calls, and English uses the owner's own cloned voice "Nithish"
  (`le66jexmEWZtAIET5ppr`). The old English voice, Harini, is labelled a Tamil voice in the account. The clone exists
  only in the owner's account, so with another ElevenLabs key the English line fails and the browser's voice speaks.
  Each new voice spoke one test line (200, MP3); whether they sound natural is the owner's call: listen first.
- Browser voices: desktop Chrome usually has Hindi but not Tamil; without a Tamil voice the app speaks the
  Roman line with an en-IN voice.

## Run

```bash
export PATH="$HOME/.local/node/bin:$PATH"   # Node 24 on this Mac is not on PATH
npm test                                     # no install step: there are no dependencies
npm start                                    # http://localhost:8787 (listens on 127.0.0.1)
docker compose up                            # as the judges run it: http://localhost:8787, never with keys
npm run smoke                                # with keys: one live call to each AI route
npm run check                                # the scripted demo and the Round 3 steps in headless Chromium
```

Copy `.env.example` to `.env` and add `OPENAI_API_KEY`, `ELEVENLABS_API_KEY` and `WISPR_API_KEY` to turn on the AI path.

## Verification log

Record what was run, when, and the result. Newest first.

- 2026-12-13, speech-to-text on the live link, on `round3`, not committed. The owner found that the mic did not use
  ElevenLabs on the live link. Cause: only `server.js` got the Scribe route. `api/ai.js` always answered `stt: false`,
  and `/api/stt` answered 404, so the page used the browser's recognition in English only.
  - The tests came first, and 4 failed. Now `api/ai.js` has the same Scribe route and the same checks as
    `server.js`. It listens only when both keys are set, and it refuses audio over 4 MB, because Vercel refuses a body
    over 4.5 MB.
  - `npm test`: **440/440** pass.
  - Live, the function called directly with the owner's keys: `/api/config` says `stt: 'elevenlabs'`. A spoken note
    (macOS `say`, 16 kHz WAV) came back as text in 0.8 s.
  - Not checked yet: the deployed live link. It needs a push.

- 2026-12-13, the Dashboard brief pushed: commit `8c32753` on `round3`, then `main` moved to it, and the owner said
  "push it". GitHub `main` is `8c32753`.
  - Before the push: `npm test` **438/438**. No key value from `.env` and no key-shaped string is in the change. The
    Docker image with no keys answers 200 at `localhost` and by IP, and `/api/brief` answers 503.
  - Vercel served the new `src/dashboard.js`, `app.js` and `ui/dashboard-view.js` about 20 s after the push.
    `/api/config` on the live link says `tts` and `llm` are on. In headless Chromium at 1328x741 and 375 px, the live
    Dashboard showed GPT's words in 0.4 to 1.1 s, with no console error.

- 2026-12-13, about 14:45, the Dashboard brief, on `round3`, not committed. The tests came first, and they failed:
  `ownerBrief` and the brief route did not exist.
  - `npm test`: **438/438** pass. `npm run check`: **78/78** pass, with no keys and zero console errors. The Dashboard
    step checks the welcome line by its pattern, the headline, "Priya, John" and no row of tab buttons. The default-demo
    step presses Call on the first row, and the call starts.
  - Live, through `server.js` with the owner's keys on port 8805: the first run showed GPT's words. In a second run,
    GPT's answer had a digit, and the rules' words stayed. Then the facts for GPT lost their digits. After that, 8 of
    8 answers passed the check, and two browser runs showed GPT's words in 0.6 to 1.0 s. I viewed a screenshot of the
    page at 1328x741 and of the brief card at 375 px.
  - Then the headline must also name the first buyer on the list. A test for each server came first and failed. After
    the change, `npm test` **438/438**, and a live run at both sizes showed GPT's words again.
  - Known limits: I did not try GPT live with no buyer or with one buyer. On the seed, the brief says 2 buyers and
    the Overview says 1 follow-up due, because the brief also counts a buyer not called yet.
  - Not checked: Docker (with no keys, the page sends no request) and the live link. The deck page "What the code does
    today" does not name the brief yet.

- 2026-12-13, 14:27, the deck for the jury in the order of the organisers' rules page (local only, in `deck/`).
  - The pages follow the four scored parts, and the top label of each page names its part. Every page reference in
    the text has its new number.
  - Page 2 does not show the ₹22,096 crore figure now. Its line on the sources page is gone too.
  - Page 12 says 15 sample buyers, not three. The sentence about the Agents tab is gone, because the app does not
    have that tab now.
  - New last page, 23: a table of phase 1 (works today) and phase 2 (next).
  - `deck/render.mjs`: 23 pages, no overflow, 0 ASD-STE100 flags in 502 sentences. `deck/textcheck.py`: 30/30.
  - The PPTX copy passes a zip test, and python-pptx reads back 23 slides with notes. Screenshots of pages 2 and 23
    were viewed.
  - `notes/round3/jury-prep.md` has the new page numbers and does not mention the Agents tab now.

- 2026-12-13, the AI agent layer and a test for each security control, in `docs/ARCHITECTURE.md`, on `round3`, not
  committed. The README and `llms.txt` point to them. The section says that no model is fine-tuned.
  - A new test in `test/server.test.js` asks the local server for 7 files that are not on its list, such as `/.env`
    and `/server.js`. Each answers 404. The test passed at once, because it pins a rule that exists.
  - `npm test`: **427/427** pass. Each of the 47 test names that `docs/PRD.md` cites matches a test.

- 2026-12-13, 13:20, the human-like lines, on `round3`, not committed. The tests came first: 14 expected lines in
  `test/logic.test.js`, `test/round3-engine.test.js` and `scripts/check-demo.mjs` got the new words, and 11 tests
  failed. After the change in `src/lines.js`, 2 more failed: their expected lines were not in the first list. I
  changed them too.
  - `npm test`: **435/435**. `npm run check`: **80/80**, with zero console errors.
  - Live: ElevenLabs spoke the new Tamil greeting, the Tamil thanks, the Tamil MSME line and the Hindi greeting.
    Scribe gave back the right words, amount, date and "45" for each line.
  - The README quotes three changed lines, so it changed too. The thanks line has no day wish, because it also ends a
    call after a dispute or "don't call me again". The retry notes say "konja naal" (a few days): the code waits
    3 days (`RETRY_DAYS`). The next step on the summary still says "Rendu naal" (2 days). I did not change it.
  - Not checked: a native Hindi speaker's review, and the owner's own listen in the browser.

- 2026-12-13, deck page 3, "The official route" (local only). It shows the MSME Samadhaan figures as the portal
  showed them on 13 Dec: 1,22,460 cases, 51,420 under consideration, 32,951 applications not opened, and
  ₹33,451 crore payable, ₹10,803 crore in closed cases, so ₹22,648 crore still open. The portal gives no date for
  them. The quote of Bharat Chhajer comes from a SAG Infotech post from early 2024. Every page reference after
  page 2 moved by one.

- 2026-12-13, 12:22, the ElevenLabs key and speech-to-text. A 4.8 s spoken note (16 kHz mono PCM16 WAV, made with
  macOS `say`) went to `/v1/speech-to-text` with `scribe_v2` and `scribe_v1`. Both answered 401
  `missing_permissions`: the key in `.env` does not have the `speech_to_text` permission. No code changed.
  - 12:28: the owner gave the same key (ends `e78e`) the Speech to Text permission. The same note came back word for
    word from `scribe_v2` in 1.2 s, and with key terms as "Ramesh, Sharma Garments, 40,000, October 12".
  - Then ElevenLabs Scribe became the listener on `round3`, not committed. The tests came first and failed (the
    exports did not exist, `/api/config` said `stt: false`, the Listener card said Wispr). After the change:
    `npm test` **430/430**, and `npm run check` **80/80** with no keys and zero console errors.
  - Live, through `server.js` on port 8801 with the keys: the startup line says "listening: ElevenLabs Scribe", and
    `/api/config` is `{"stt":"elevenlabs","tts":true,"llm":true}`. Three notes made with macOS voices came back in
    0.6 to 1.0 s: the English note as above, "30 तारीख तक कर देंगे" (Hindi) and "ஆமா கால் பண்ணு" (Tamil).
  - Not checked: a real person in a browser with the microphone, Docker (`server.js` changed, but with no keys the
    path is the same), and the live link, which still has no listener.

- 2026-12-13, the story pop-up, on `round3`, not committed. The owner asked for it to start the demo.
  - "The story" in the bottom-left dock opens it, and so does the page at `/#story`. "Start the demo" and "Close"
    hide it. It uses only HTML and CSS (`:target`), with no script and no new file for the server to serve.
  - `node scripts/check-story.mjs`: 12/12 pass, with zero console errors.
  - `npm test`: 421/421. `npm run check`: 78/78.
  - A screenshot at 1328x741 was viewed.

- 2026-12-13, Contacts with a search box, a filter panel from the right and removable pills, on `round3`. The search
  test came first, and it failed: the filter ignored the search.
  - `npm test`: **446/446** pass. `npm run check`: **80/80** pass. The default-demo step checks the search ("silk"
    finds Meena), the panel (English, Last month), and the × on a pill.
  - I viewed screenshots of the panel and of the bar with a pill. The search box kept its cursor while I typed.

- 2026-12-13, new contacts by voice, by hand and by a simulated import, now in `9de1d92`. The Dashboard is the first page,
  with buttons to the other tabs, and only the turmeric theme shows. The 7 new tests came first, and they failed:
  `src/contact-entry.js` did not exist.
  - `npm test`: **445/445** pass. `npm run check`: **80/80** pass. The default-demo step checks the Dashboard first,
    a tap on the Call back bar, Add from a spoken line (Suresh), and the import (26 contacts).
  - I viewed screenshots of the Dashboard in the turmeric theme and of the Add contact sheet.

- 2026-12-13, Contacts as a small CRM (filters, the last-activity month, tags, jump buttons), now in `34a168b`.
  The 3 new tests came first, and they failed: `CONTACT_LANGUAGES` did not exist.
  - `npm test`: **438/438** pass. `npm run check`: **80/80** pass. The default-demo step also checks the English
    filter (David, John, Rahman), "Last month" (4 buyers), and both jumps for Karthik.
  - I viewed screenshots of Contacts and of Karthik's sheet.

- 2026-12-13, the sample buyers by default, the Audit filters and the transcript sheet, on `round3`, now in `f43fc4f`.
  Before this work, commit `b46bb7e` went to `main` and to GitHub, after the owner said "push it". The filter test
  came first, and it failed: `src/audit-filters.js` did not exist.
  - `npm test`: **435/435** pass. `npm run check`: **80/80** pass, with zero console errors. The checks open the
    page with `?sample=0`. A last step checks the default demo: 14 bills, 15 contacts, "Last month" and "Dispute"
    leave Abdul's call, and its sheet opens and closes.
  - I viewed screenshots of the Audit tab and of Abdul's transcript sheet.
  - Not checked: Docker with these files.

- 2026-12-13, the contact sheet, the Dashboard tab and 5 more sample buyers, on `round3`, now in `b46bb7e`. The tests
  came first, and 5 of them failed: `src/dashboard.js` and `contactDetail` did not exist, and the sample tests
  expected 12 buyers.
  - `npm test`: **427/427** pass.
  - `npm run check`: **80/80** pass at 1328x741 and 375 px, with zero console errors, page errors and failed
    requests. The new steps: John's sheet opens and closes, and the Dashboard shows the seed's numbers.
  - I viewed screenshots at 1328x741 of the Dashboard with the sample bills and of Sunita's sheet.
  - Not checked: Docker with these files.

- 2026-12-13, the Settings and Contacts tabs, the groups on Bills, the sample bills and the bottom bar, on `round3`,
  not committed. The tests came first, and they failed: `src/groups.js` and `src/sample.js` did not exist. The
  browser steps for the Settings tab failed first too (36 of 72).
  - `npm test`: **421/421** pass, with 11 in `test/groups.test.js` and 7 in `test/sample.test.js`.
  - `npm run check`: **78/78** pass at 1328x741 and 375 px, with zero console errors, page errors and failed
    requests. The new steps: the rate and the UPI ID on Settings, the row of group buttons, the Contacts tab, and
    "Load sample bills" (9 bills: Active calls 1, Unpaid 2, Call back 1, Paused 2, Paid 3).
  - I viewed screenshots at 1328x741: Settings, Bills with the sample bills, Contacts, and the date beside the
    clock on both devices. The bottom bar did not cover a device, with the story shown or hidden.
  - Not checked: Docker with these files, and a real microphone. No spoken line changed.

- 2026-12-13, the deck for the jury (local only, in `deck/`). The deck has two new pages: page 12 (why owners switch,
  and can others copy it) and page 18 (five risks). The test counts are new, and so is a line about the Agents tab.
  - Page 3 now has the Tiruppur figures: about ₹44,700 crore of exports in 2024-25, about 70% to the EU and the US,
    about 10% to the UK, and ₹27,000 to ₹30,000 crore of sales inside India. The reports differ, so the page gives
    ranges. Page 21 names the sources.
  - `deck/render.mjs`: 21 pages, no overflow, 0 ASD-STE100 flags in 450 sentences.
  - `deck/textcheck.py` with pypdf: 27/27 sections and sample sentences.
  - Screenshots of pages 7, 12 and 18 were viewed.
  - The risk about TRAI comes from `notes/round3/phone-call.md`, section 6, which the primary sources gave on 8 Dec.
  - The PPTX copy passes a zip test, and python-pptx reads back 21 slides with notes. Nobody opened it in
    PowerPoint or Keynote yet.
  - `npm run check`: 70/70. `npm test`: 372 pass, 1 fail. The fail is `test/audit.test.js`, which imports
    `src/audit.js`. Another session did not write that file yet.

- 2026-12-13, the Audit tab, the speech score and the owner's note, on `round3`, not committed. The tests came
  first, and they failed: the module did not exist, and the store dropped the new fields. Before the build, the ECC
  tdd-guide agent replayed each test call through the real engine. It found no wrong expectation, and 7 cases came
  from its report.
  - `npm test`: **403/403** pass, with 31 in `test/audit.test.js`.
  - `npm run check`: **72/72** pass at 1328x741 and 375 px, with zero console errors, page errors and failed
    requests. A new step opens the Audit tab after the scripted demo. Ramesh's call is High, with the owner's note,
    the transcript and the saved fields, and nothing scrolls sideways. A second run failed 38 of 72 at the invoice
    step: two boxes had the id `invoice-b-priya`. Another session changed `public/ui/bills-view.js` at 11:28, during
    that run, and this change does not touch that file. The Audit step passed in both runs.
  - A scratch run used a fake browser speech recognizer. The owner's spoken note shows "voice, score 0.81", and the
    buyer's spoken reply shows "voice, score 0.66". The row shows "lowest speech score 0.66". The run had zero
    console errors, and the screenshots at 1328x741 look correct.
  - Docker: I built the image from the current files with no keys and ran it on port 8798. It serves the page,
    `/src/audit.js` and `/ui/audit-view.js` with 200, also by IP. `/api/config` is all false. An `npm start` server
    held port 8787, so I did not run `docker compose up` itself.
  - Code review by the ECC code-reviewer agent: it stopped early because of a cost hook. It found 0 CRITICAL,
    0 HIGH and 2 LOW issues in the two new files. I fixed one LOW issue, with a test that failed first: a score
    that rounds to 0.00 now counts as no score. Not fixed: a Medium row with only an empty detail still says "Clear
    on the first ask". I checked its other leads by hand. The view escapes the gloss. Only a call from Owner chat
    gets the owner's note. The Wispr path never reads the browser's score.
  - Not checked: a real microphone in Chrome. This change adds no spoken line, so no native speaker check is new.

- 2026-12-13, the Agents tab, on `round3`, not committed. The test was written first and failed: the module did not
  exist.
  - `npm test`: **368/368** pass.
  - `npm run check`: **70/70** pass at 1328x741 and 375 px, with zero console errors, page errors and failed
    requests. A new step checks the five cards after the scripted demo: the Reader has Ramesh, ₹40,000, 12 October
    and Hindi, and the Caller has Promised, 30 November and the bill sent.
  - A screenshot at 1328x741 of the read-back was viewed. The end of the call was read as page text.
  - `docker compose up -d --build` on the working tree, with no keys: the page, `/src/agents.js`, `/src/roi.js`,
    `/src/invoice.js`, `/ui/agents-view.js` and the new font answer 200, at `localhost` and with
    `Host: 192.168.1.20:8787`. `/api/config` is all false, and the log says both keys are not set. The image holds
    only `package.json`, `public`, `server.js` and `src`, so no `.env`. `docker compose down` removed it.
  - No key value and no key-shaped string is in the 28 changed or new files.

- 2026-12-13, the ROI meter, the invoice number and the Plus Jakarta Sans font, on `round3`, not committed. The tests
  were written first and failed: the two modules did not exist, and the store and complaint tests pinned the old shapes.
  - `npm test`: **352/352** pass (320 before). The two seed bills carry demo invoice numbers.
  - `npm run check`: **68/68** pass at 1328x741 and 375 px, with zero console errors, page errors and failed
    requests. Two new steps: the ROI meter (₹18,000 recovered, 7 days sooner, ₹62 at 18%, a bad rate refused) and the
    invoice number (the seed number shown, a bad number refused and kept in the box, a good number on the bill; both
    kept after a reload and cleared by Reset demo).
  - A look in a browser: both font subsets load, and the rupee sign has the new font's own width. A screenshot at
    1328x741 was viewed.
  - A code review by a separate agent found 0 CRITICAL, 0 HIGH, 0 MEDIUM and 3 LOW issues. Fixed, the first with a
    failing test: a rate with many decimals was stored as 1e-7; the ROI label was not escaped; "1 days sooner". Not
    fixed: the new-bill literal in `src/flows.js` has no `invoiceNo: null`. The store reads it as null.
  - Not checked: `docker compose up` (Docker was not running), the real voices, and any native-speaker review. No
    new spoken line was added.
  - Known limit: the meter counts a bill marked paid on the buyer's word, because nothing checks a bank. The screen
    says so.

- 2026-12-09, Round 3 step 1 on `round3`. Agents built it in two waves, and the orchestrator checked it.
  - `npm test`: **311/311** pass.
  - `npm run check`: **64/64** pass at 1328x741 and 375 px, with zero console errors, page errors and failed
    requests. The 64 checks hold the 36 checks of the scripted Round 2 demo and the Round 3 steps.
  - The Round 3 steps: the numbers row, interest on John's bill and none on Ramesh's, Mark paid, pause, a week
    with no call, the complaint draft and its approval, resume, two automatic follow-ups with their tags, a bad
    and a good UPI ID, a reload that keeps the data, Reset demo, "John pay pannittaaru", "inime call
    pannaadheenga", the UPI limit line, and storage that refuses.
  - Docker: on a fresh clone of `round3` with no `.env`, `docker compose up` serves the page at `localhost` and by
    IP. `/api/config` is all false, and every new module answers 200.
  - No key, no key-shaped string and no event name is in a changed file.
  - The RBI Bank Rate history in `src/interest.js` comes from six RBI circulars on rbi.org.in (read 9 Dec).
  - A code review by a separate agent found 0 CRITICAL, 0 HIGH, 2 MEDIUM and 3 LOW issues. Fixed with failing tests
    first: a bill older than the rate list broke the Bills tab, "don't call me" with a promise or another contact
    blocked the buyer, a part payment read as paid, and two identical bills looped. Not fixed (LOW): two new
    contacts with Tamil-script names can get the same id. After the fixes, `npm test` **320/320** and
    `npm run check` **64/64**.
  - Not checked: real voices with the follow-up queue, owner commands in Tamil script, and the new Hindi, Tamil
    and Tanglish lines (they need a native speaker). `main` and GitHub did not change.

- 2026-11-30, submitted at 9:53 pm (the form shows "Checking"): GitHub, asked without signing in, says the repo is
  public with main at `6059036`, tagged `round2-submitted`; YouTube's oEmbed answers 200 for the video;
  https://kaasupesu.vercel.app answers 200 with `tts` and `llm` on and serves the latest `src/parse.js`. Just before,
  a clean copy of the code (`6059036` plus the README's video link) passed `npm test` **94/94**, built and started
  in Docker with no keys ("key not set" for both, 200 at `localhost` and by IP), and passed the scripted demo
  **10/10** and the judge view against the container.

- 2026-11-30, the demo video: the owner's recording was 5:56, so it was cut to 2:39 (ffprobe) with an ElevenLabs
  narrator in place of the owner's commentary; KaasuPesu's own lines and the owner's spoken "Aamaa, call pannu" are
  from the recording. Transcripts of the final audio (two OpenAI models) have the narration and KaasuPesu's lines in
  order with no leftover commentary. YouTube's oEmbed answers 200 for https://youtu.be/us8WZ4UzxjA without signing
  in, so the link plays for anyone who has it.

- 2026-11-30, the owner's fourth rehearsal: at the Hindi read-back, "हिंदी ले, कल्पना।" (Flow's "Hindi-le, call
  pannu") and "ரமேஷுக்கு ஹிந்தி." were read back again. A test with both, written first, failed ("unclear"); after
  "कल्पना" as a yes and restating the read-back language as a yes, `npm test` **94/94** ("hmm" is still asked
  again, "ஹிந்தி இல்ல" still corrects, "Tamil" still reads back in Tamil). In the browser all six native-script
  answers from the two rehearsals open the Hindi call with zero console errors; the typed demo at 1328 px and 375
  px, the judge view and the dictation check pass. Seen but not changed: at "Forty thousand-aa, fourteen
  thousand-aa?", Flow wrote "44040000", which the read-back showed as ₹4,40,40,000 for the owner to correct.

- 2026-11-30, the owner's third rehearsal: at "Ramesh-ku Hindi-la call pannattuma?", Wispr Flow wrote the owner's
  yes as "आमा कल बना।" and "आमा, कल्पना हिन्दीले कल्पना।", then the owner tried "இந்தியில் call பண்ணட்டுமா?" and
  "ஹிந்தியில் call பண்ணுவியா?"; each got the read-back again. A test with those four lines, written first, failed
  ("unclear"); after the Devanagari and Tamil yes forms it still failed for the three that name Hindi, which counted
  as a correction; after the same-language rule, `npm test` **93/93**, and each of the four, dropped into the box in
  one go as Wispr Flow does, opens the Hindi call to Ramesh in the browser with zero console errors. The typed demo
  at 1328 px and 375 px, the judge view and the dictation check pass.

- 2026-11-30, the live link with the owner's keys (pushed `a7e207e`; the keys are in the Vercel project's
  Production environment): `/api/config` answers `tts` and `llm` on; a bad language is a 400 from the function; a
  real English line came back as a 68 KB MP3 in 2.5 s; GPT read "Naarpadhu aayiram innum varala" as ₹40,000 (the
  rules alone ask again); `/api/stt`, `/server.js`, `/.env`, `/CLAUDE.md` and `/package.json` answer 404;
  `/api/ai.js` serves the function's source, which holds no key (the same file is public on GitHub). The scripted
  demo on the live link passed 9/10: one `/api/tts` answered 502. Cause, reproduced locally: ElevenLabs answers 429
  `concurrent_limit_exceeded` past three requests at once, and the page asked for all of a call's lines together.
  A new browser check (config and voice faked, no keys spent) failed with 7 requests in flight; after the page's
  two-at-a-time queue it passes (max 2, 7 in all, the demo still reaches "30 November"). Then, with the real keys on
  the local server, the scripted demo **10/10 with zero console errors and no failed request**; `npm test` **92/92**;
  the typed demo at 1328 px and 375 px, the judge view, the dictation check and the WhatsApp notification check pass.

- 2026-11-30, the live link's AI function (`api/ai.js`): `test/vercel.test.js`, written first, failed (no module);
  after the function, `vercel.json` and `.vercelignore`, `npm test` **92/92** (config off without keys and on with
  them, never Wispr; 503 without a key; 404 for unknown routes, Wispr and wrong methods; bad input refused before
  any provider call; the ElevenLabs and OpenAI requests carry their keys; an answer that fails the checks is a 502;
  a provider error never echoes the key; the 301st AI call from one address in an hour is a 429; the Vercel config
  routes `/api/:route` to the function and keeps `server.js` and `.env` off). With the owner's real keys, the
  function called directly: config `tts` and `llm` on; a Tamil line came back as a 58 KB MP3 in 2.5 s; "30 tareekh
  tak kar denge" came back as promised, "30th". `server.js`, the Dockerfile and `docker-compose.yml` unchanged.
  Not checked yet: the function on Vercel itself (it needs a push and the owner's keys in Vercel).

- 2026-11-30, the Theme menu at the bottom left: a new browser check, written first, failed 8 of 14 (the switch was
  beside Sound and had no menu); after the change **14/14** at 1328x741, 1920x1080, 1000x800 and 375x812: not in the
  story's meta row; fixed at the bottom left and small on wide windows, below the phones when stacked; the menu
  lists both themes with the current one checked, opens inside the window, applies a choice, closes on a choice,
  Escape or a click elsewhere; the choice survives a reload; no sideways scroll; zero console errors. `npm test`
  **82/82**; the typed demo at 1328 px and 375 px, the judge view, the dictation check and the WhatsApp notification
  check at both widths pass. Screenshots viewed at 1328x741 and 375 px with the menu open.

- 2026-11-30, the WhatsApp notification: a new browser check, written first, failed 3 of 8 (no notification);
  after the change **8/8** at 1328x741 and at 375 px: none before the bill is sent; after "Haan, bhej do" it drops
  in at the top of the buyer's phone with WhatsApp, Lakshmi Fabrics, ₹40,000 and 30 November; it hides itself and
  the bill stays; "Nahi, mat bhejo" never shows it; zero console errors. `npm test` **82/82**; the typed demo at
  1328 px and 375 px, the judge view and the dictation check pass. A screenshot at 1328x741 viewed.

- 2026-11-30, Eleven v4: the model test changed first and failed; then `npm test` **82/82**. Live, six of the app's
  lines in two rounds (the MSME line and the promise in Hindi, the opening, a missed promise and the read-back in
  Tamil, the English opening): no tag read aloud, amounts and dates right on OpenAI's two transcription models,
  1.1 to 5.6 s a line in both rounds.

- 2026-11-30, the voice on Eleven v3 with tones: three tests written first failed (the model, the tone guard, the
  tone on every line), then two more for Tamil day words; `npm test` **82/82**. Live, with the owner's key: a tag is
  never read aloud (OpenAI's two transcription models on the MSME line in Hindi, a missed promise and the read-back
  in Tamil, the promise in Hindi); amounts and dates come back right, Tamil dates in two takes each after the switch
  to day words; `/api/tts` refuses an unknown tone with 400; v3 takes about 1 to 5 s a line warm. `npm run smoke`
  **5 of 6** (ElevenLabs Hindi and Tamil and GPT pass; Wispr has no key). The typed demo at 1328 px and 375 px, the
  judge view and the dictation check pass. Not checked by ear: whether the voices sound human; that is the owner's call.

- 2026-11-30, the ₹500-note theme (built on the logo work from a parallel session, after it said it was done with
  the files): `npm test` **81/81**; the typed demo at 1328 px and at 375 px (after hiding the thread when the layout
  stacks: it made 375 px scroll sideways); the judge view; the dictation check; the logo check from that session
  (light and dark: the name, the mark and icon sizes, the favicon, no console errors). No window from 375 px to
  1920 px scrolls sideways. Screenshots viewed at 1328x741: a call in progress (light) and the ended call (dark).

- 2026-11-30, the logo in the page and the favicon (only `public/index.html` changed): a new browser check passes in
  light and dark at 1322 px: the name still reads "KaasuPesu" with Pesu at weight 500, the header mark and the app
  icon keep their 44:34 size ratio (the layout scales itself, so not the raw pixels), the favicon data URI decodes as
  an image, no `#` is left raw in it, and there are zero console errors or failed requests. Screenshots viewed at
  1322x746 (light and dark), a close-up of the header, and 390 px: the coin is ink on the yellow page and haldi on the
  dark page, and the app bar shows a haldi coin. `npm test` **81/81**; the typed demo **10/10** at 375 px and at
  1280 px; the judge view **9/9**; the dictation check **5/5**. Not checked: a real browser tab, where the favicon
  is only known to decode, and how it looks at 16 px in a tab bar.

- 2026-11-30, the logo: the five SVGs parse (`xmllint`), use only the two colours, and hold no text, font or image
  reference; the four PNGs are transparent (corner alpha 0), 1024x1024 for the marks and 1600x375 for the lockups.
  Rendered with the cached headless shell and viewed on haldi, ink and white, large and at 64, 32 and 16 px; the
  outlined wordmark was set beside live Bricolage text (font loaded: true) and matches. A first draft had two small
  nubs where the tail meets the coin: found by zooming in, fixed, and viewed again. At 16 px the full mark is a smudge
  and even the favicon variant shows a blurred ₹ inside a clear speech-bubble silhouette; at 32 px the ₹ reads.
  `npm test` **81/81**. The page and the server were unchanged then; the next entry up wires the logo in.

- 2026-11-30, tablet-sized frames: the page fits with no scrolling at 1322x746 (zoom 0.75) up to 1920x1080 (1);
  a window-sized screenshot at 1328x741 in the middle of the call viewed. `npm test` **81/81**; the typed demo
  at 1328 px and at 375 px, the judge view and the dictation check pass.

- 2026-11-30, fit to the window: at 1322x746, 1280x720, 1440x900, 1512x982 and 1920x1080 the page fits with no
  scrolling (zoom 0.75, 0.73, 0.91, 0.99, 1); at 390 px the phones stack at full size. A window-sized screenshot at
  1322x746 viewed. `npm test` **81/81**; the typed demo **10/10** at 1322 px and at 375 px; the judge view **9/9**;
  the dictation check **5/5**.

- 2026-11-30, the turmeric poster: `npm test` **81/81**; the typed demo **10/10** at 375 px and at 1280 px; the judge
  view **9/9**; the dictation check **5/5**. The font file was checked to be WOFF2 before it went in. Screenshots
  viewed at 1350x760 (the start and the ended call, light; a call in progress, dark) and at 390 px (the start).

- 2026-11-30, pushed and live: before the push, no key value from `.env` and no key-shaped string in any tracked
  file or new commit; GitHub = local `f0c5334`. The judges' test on a fresh clone from GitHub: no `.env`, `npm test`
  **81/81**, `docker compose up` starts and logs "key not set" for both keys, 200 at `localhost` and with
  `Host: 192.168.1.20:8787`, `/api/config` all false, the judge view passes. Vercel (Hobby, deployed from GitHub,
  no functions, no environment variables): https://kaasupesu.vercel.app answers signed out; the page and the four
  modules load as JavaScript, `/api/config` answers all false, and `/server.js`, `/.env`, `/CLAUDE.md` and
  `/package.json` answer 404. The typed demo against the live link **10/10** at 1280 px with zero console errors,
  and the dictation check passes there too. Later that day the owner deleted that Vercel project, to host the live
  link on their own account, and the link came out of the README.

- 2026-11-30, two phones: `npm test` **81/81**; the typed demo **10/10** at 375 px and at 1280 px; the judge view
  **9/9**; the dictation check **5/5**, with a new one where every line arrives in one go as Wispr Flow sends it:
  the note, "forty", "Aamaa", then the cursor is in the buyer's box and "30 tareekh tak kar denge" sends itself.
  Screenshots viewed at 1280x720 (the call opening, light; the WhatsApp bill and the summary, dark; Bills, light)
  and at 390 px (the call opening, phones stacked).

- 2026-11-30, date pronunciation: two tests written first failed; after `speakDates`, `npm test` **81/81**; the
  typed demo, the judge view and the dictation check pass. Live (ElevenLabs, transcribed by OpenAI's two models):
  "அக்டோபர் 20-ஆம் தேதி" and "நவம்பர் 15-ஆம் தேதி" come back as இருபதாம் and பதினைந்தாம் தேதி; the 12th came back right in
  one run and blurred in another (the voice varies between takes). Short lines ("तो, तीस नवंबर।", "So, 30th
  November.") transcribe unreliably either way, so they need a listen, not a transcript.

- 2026-11-30, rupee pronunciation: two tests written first failed; after `speakAmounts`, `npm test` **79/79**; the
  typed demo 10/10, the judge view 9/9, the dictation check 4/4. Live: the app's own new lines, spoken by ElevenLabs
  and transcribed by OpenAI, come back as "இரு லட்சத்து ஐம்பதாயிரம் ரூபாய்", "one crore rupees", "एक करोड़ रुपये" and
  "ஒரு கோடி ரூபாய்". (The Tamil call line's "18 November" came back as the 19th; not looked into.)

- 2026-11-30, dictated text counts as heard: a new browser check (a one-shot insert, a real Cmd+V paste, and text
  typed key by key) fails 2 of 4 on `6359d44` and passes **4/4** after the change: the insert and the paste are
  sent with no Enter, tagged voice, and get "Forty thousand-aa, fourteen thousand-aa?"; typed text waits for Enter
  and has no tag. `npm test` **77/77**; the typed demo **10/10**; the judge view **9/9**.

- 2026-11-30, Wispr Flow as the main way to speak: the three browser checks were rebuilt (the scratchpad was
  cleared) and passed on `6bedd31` first: `npm test` 77/77, the typed demo 9/9, the judge view 9/9. With no keys, a
  Tamil-script note with its names and amount in English letters reaches the amount choice through `ownerStep`.
  After the change: `npm test` **77/77**; the typed demo, now typed key by key, **10/10**, with a new check that the
  cursor is in the buyer's box when the call opens; the judge view **9/9**; screenshots viewed at 390 px (the
  read-back, light) and 540 px (a call in progress, dark). Not checked: what Wispr Flow itself does in the box (it
  can't be driven from a headless browser).

- 2026-11-29, the bill-book look: screenshots viewed at 390 px (the read-back, Bills light and dark, the summary,
  the ended call light and dark, a bill with its calls open), at 500 px (the read-back), at 540 px (a call in
  progress, with the sample replies as "demo" links) and at 1280 px (the summary). `npm test` **77/77**; the
  scripted-demo browser check **8/8** (no tab scrolls sideways at 375 px); the judge view **9/9**.

- 2026-11-29, the UI refresh: screenshots of five states (start, read-back, call, summary, Bills) at 390 px in
  light and dark, before and after. After: `npm test` **77/77**; the scripted-demo browser check **8/8** with a new
  check that no tab scrolls sideways at 375 px; the judge view **9/9**; no em or en dash in the page or `app.js`.

- 2026-11-29, the owner's second rehearsal: asked to call in Hindi ("நிதீஷ்க்கு ஹிந்தியில் கால் பண்ணு"),
  KaasuPesu called in English; a bill said as "November 28, 2026" became 28 November 2025, so the call played the
  MSME law line. Two tests were written first and failed; after the fixes `npm test` **77/77**. The rehearsal
  replayed through `ownerStep` now asks the bill date again for "November 28, 2026", reads back in Hindi after the
  Devanagari line, and calls in Hindi after the Tamil one. A new browser check of the scripted demo with no keys
  (the note, the read-back, "Aamaa", the Hindi call, "30 tareekh tak kar denge", the WhatsApp bill, "Promise at")
  passes **7/7** with zero console errors; the judge view **9/9**.

- 2026-11-29, the owner's rehearsal on the keyed path: after "Evvalavu baakki?", the owner said "பாக்கி வந்து one
  crore கிட்ட இருக்கு" twice, and KaasuPesu asked the amount again each time. Cause: GPT gave no amount for that line
  in 7 of 8 tries, and the rules had no word for crore. A test was written first and failed ("one crore" read as
  nothing); now the rules read crore, cr, kodi and karod, and an amount said twice or corrected is not added up.
  `npm test` **75/75**; the rehearsal replayed through `ownerStep` with GPT's empty answers now reads ₹1,00,00,000
  and asks for the bill date; the judge view **9/9** with no keys.

- 2026-11-28, pushed: GitHub = local `4d90d36` (the deck record, the ElevenLabs voice, the new-key check and the
  fresh-copy test). Before the push: no key value from `.env` and no key-shaped string is in any tracked file or in
  the history (the only long tokens are npm integrity hashes in an old `package-lock.json`), and every commit is from
  the noreply address. Then the judges' test on a clone from GitHub made without credentials (the GitHub API, asked
  without a token, says the repo is public): no `.env`, `deck/` or `docs/submission.md`; `npm test` **74/74**;
  `docker compose up` builds and starts, and its log says "OpenAI key not set" and "ElevenLabs key not set"; 200 at
  `localhost` and with `Host: 192.168.1.20:8787`; `/api/config` all false; the judge view **9/9**. The three
  Mermaid diagrams in `docs/ARCHITECTURE.md` render on github.com (a flowchart, a sequence and a state diagram, each
  drawn as SVG, no parse errors).

- 2026-11-28, the judges' test after the voice move, on a fresh copy of the local repo at `c49ffa5` (not pushed
  yet: GitHub is 3 commits behind). The copy has no `.env`, `deck/` or `docs/submission.md`; `npm test` **74/74**;
  `docker compose up` builds and starts, and its log says "OpenAI key not set" and "ElevenLabs key not set"; the
  judge view in Chromium passes **9/9** (opened by another name and on `localhost`: the top line, the mic message,
  "Say the script" reaches the read-back, zero console errors). Probes sent while the container was starting got
  no reply; once it was up: 200 at `localhost`, 200 with `Host: 192.168.1.20:8787`, `/api/config` all false.

- 2026-11-28, the voice moves to ElevenLabs (plan step 6): two tests were written first and failed (`ai.test.js`
  could not import `TTS_VOICES`; with only an ElevenLabs key, `/api/config` said `tts: false`). After the change,
  `npm test` **74/74**. With the owner's keys, `npm run smoke` passes **5 of 6**: GPT reads the note and both
  promises, and ElevenLabs speaks a Hindi and a Tamil line (Wispr fails: no key). Looking up the two voice IDs first
  answered `voice_not_found` to the owner's key (they came from the claude.ai connector's workspace), but the first
  speech call with each worked, and ElevenLabs then listed both among the owner's voices. Four samples of the app's lines took
  0.7 to 1.1 s each to make, at 14 to 16 characters a second of speech. The owner has not heard them yet.
  Key-free checks after the change: the 19-check browser run **19/19** (its keyed top line now reads "ElevenLabs
  voice"), and the judge view **passes** on a local server and on `docker compose up`, whose log now also says
  "ElevenLabs key not set"; every variable the code reads is in `.env.example` and the README. Code review
  (ecc:code-reviewer): 0 CRITICAL, 0 HIGH, 1 MEDIUM, 5 LOW. Fixed: the smoke Wispr check now also needs the
  ElevenLabs key, which speaks its note, and the voice checks need MP3; three assertions pin the change (an OpenAI
  key alone leaves the voice off, `/api/tts` answers 503 with no key, English uses the Tamil voice); the library
  voice IDs are documented in `.env.example`; stale docs. Not fixed: a hanging voice call still waits up to 20 s
  before the browser's voice speaks, as with OpenAI. Re-run after those fixes: ElevenLabs passes in Hindi and Tamil,
  now with the MP3 check, but the three GPT checks fail: OpenAI answers 429 `insufficient_quota` ("You have no
  credits remaining"), so GPT reading falls back to the rules until the account has credits again. After the owner
  added credits and a new key: **5 of 6** pass again, GPT included (Wispr fails: no key).

- 2026-11-28, the deck after the voice move: page 16 names the KaasuPesu web app and Wispr Flow in it (the API) and
  in the build; the voice pages name ElevenLabs; the cost of a chased bill moved from about ₹4 to about ₹9
  (ElevenLabs' $0.08 per 1,000 characters, against OpenAI's estimated $0.015 a minute); the test count reads 74.
  `deck/render.mjs`: 17 pages, no overflow, 0 ASD-STE100 flags in 301 sentences; `deck/textcheck.py`: 17/17.

- 2026-11-28, plan step 7, the deck: `deck/render.mjs` prints 17 pages (483 KB) with only IBM Plex Sans and IBM
  Plex Mono embedded, no page overflows, and its ASD-STE100 check finds 0 flags in 297 sentences (25 words or
  fewer, no -ing forms, no contractions, no passives found, none of the listed unapproved words; Tanglish quotes
  and code names are not checked; it does not check the full STE dictionary). `deck/textcheck.py` reads the PDF
  with pypdf: text on all 17 pages, and 15/15 sections and sample sentences word for word. Apple's PDFKit splits
  some words in the same PDF ("pro duct"); pypdf does not. The claims on "What the code does today" match the code:
  seven reply types, three sample buyers (Ramesh, Priya, John), the date fixed at 20 Nov 2026. Prices: OpenAI from
  its pricing and deprecations pages; Plivo ₹0.40 a minute; WhatsApp ₹0.115 per utility message (as reported
  from Meta's rate card); Razorpay 2% plus GST.

- 2026-11-28, plan step 5, the judges' test: pushed (GitHub = local `c794f5a`), then a fresh clone from GitHub (no
  `.env`, has `docker-compose.yml`), `docker compose up -d --build`, and the judge-view check against port 8787:
  **9/9**. Opened by another name, the mic explains why it is off; on `localhost` there is no such message, "Say
  the script" reaches the amount choice or the read-back, and both pages end "OpenAI key not set" with zero
  console errors. The event's name was removed from the files and the GitHub description first.

- 2026-11-28, plan step 4: every variable the code reads (`HOST`, `OPENAI_API_KEY`, `PORT`, `SMOKE_PORT`,
  `WISPR_API_KEY`) is in `.env.example` and in the README's "Environment variables" table; all 46 relative links
  in README, CLAUDE.md, `llms.txt` and the docs resolve; every remaining mention of 127.0.0.1 is the default or
  `npm start`'s. The 19-check browser regression passes **19/19** (its expected top line now ends "OpenAI key not
  set"). Then the image rebuilt from a clean copy: its log prints "OpenAI key not set", and the judge-view check
  against the container on port 8787 passes **8/8**.

- 2026-11-28, plan step 3: a headless Chromium check (no keys; the page opened as `judge.example`, mapped to
  127.0.0.1, which Chrome treats like an IP) was written first and failed 3 of 8. After the change, **8/8**: opened
  by that name the page is not a secure context and pressing the mic shows "The microphone works only on localhost
  or HTTPS: open http://localhost:8793, or type."; on `localhost` no such message; both pages' top line ends
  "OpenAI key not set"; zero console errors. `npm test` 73/73.

- 2026-11-28, plan step 2 (Docker 29.9.2, Compose 5.6.1): on a copy holding only what git would publish (no
  `.env`), `docker compose up -d --build` built and started the app. The page answers 200 at `localhost:8787`,
  with `Host: 192.168.1.20:8787`, and at the Mac's network address; it contains "Owner chat"; `/api/config` is
  all false; the image has no `.env`; the log reads "KaasuPesu prototype: http://localhost:8787" and "listening:
  browser · voice: browser · reading: built-in rules". `docker compose down` removed it.

- 2026-11-28, plan step 1: `test/server.test.js` (starts `server.js` as a child process with explicit keys) was
  written first and failed: with no keys, a request with `Host: 192.168.1.20:8791` got 403. After `HOST` from the
  environment and the `Host` check only with a key set: with no keys that request gets 200; with a key it gets 403
  while `localhost` and `127.0.0.1` get 200. `npm test` **73/73**.

- 2026-11-28, GPT against the rules on six lines not in the script (scratchpad script: each line through
  `/api/extract` or `/api/classify` with the real OpenAI key, then through `ownerStep` or `callStep`, typed, so no
  sound-alike question). With the rules only, "Naarpadhu aayiram innum varala" asks the amount again and "Main
  accounts nahi dekhta, Suresh ji se baat kariye" asks for a date. With GPT, the first reads back ₹40,000 and the
  second asks who handles payments. Both get the other four right ("agle mahine 5 tareekh tak" → 5 December, a
  defect complaint, "kal hi NEFT kar diya tha", an English note). Shown in the README's "Where the AI is".

- 2026-11-28, `npm run smoke` with a real OpenAI key and no Wispr key: **4 of 5 pass**. GPT reads the owner note
  (Ramesh, Sharma Garments, 40000, "October 12"); GPT labels "30 tareekh tak kar denge" and "30 तारीख तक कर देंगे"
  as promised with "30th"; OpenAI speaks a Hindi line (MP3). The Wispr check fails because there is no key.

- 2026-11-27, docs: every relative link in README, CLAUDE.md, `llms.txt` and the three docs resolves (40 links),
  and every test the PRD cites exists (33 citations, checked against the 70 test names); `npm test` 70/70. Then a
  new test, "every date example in the prompts resolves", failed on the extract prompt's "12" and passes with
  "12th" (`npm test` **71/71**). The three Mermaid diagrams in `docs/ARCHITECTURE.md` render on github.com
  (headless Chromium: three diagram frames, each drawn as SVG, no parse errors).

- 2026-11-27, code review of the port (ecc:code-reviewer): 0 CRITICAL, 0 HIGH, 3 MEDIUM, 1 LOW. Fixed: a
  native-script yes with "later", "wait" or "wrong" in it counted as yes (failing test first, now no); Wispr could
  be on without GPT reading (now `/api/config` needs both keys); the smoke check passed on any transcript (now it
  needs the note's names or amount, reads the transcript through GPT, and resamples by interpolation). The LOW
  (stale CLAUDE.md) was already fixed. After the fixes: `npm test` **70/70**; browser **19/19, zero console
  errors** with both keys set and the AI routes intercepted; a Wispr key alone leaves `stt` off.

- 2026-11-27, port to OpenAI + Wispr: tests written first (4 failed), then `npm test` → **69/69 pass**. Server:
  with no keys the AI routes answer 503; `lang=constructor`, a missing `lang`, a non-WAV body and a non-WAV type
  are rejected; with invalid keys Wispr answers 401 ("Invalid API key format.") and OpenAI chat and speech answer
  401 `invalid_api_key`, so all three URLs are right, and the app answers 502. Headless Chromium (playwright-core
  1.59 + `headless_shell-1194`), **19/19 pass, zero console errors**: the typed demo end to end at 375 px; with a
  fake mic and `/api/stt` intercepted, a 1.4 s owner recording arrives as 16 kHz mono PCM16 WAV (46,080 data
  bytes) with `lang=owner` and the greeting as context, the buyer's with `lang=hi` and the Hindi question, and a
  Devanagari "हाँ, भेज दो" sends the bill. `npm run smoke` without keys exits 1 with a message.

- 2026-11-26, final: `npm test` → **65/65 pass**. Browser with **sound on** (the default a judge sees; this headless
  browser has 0 voices, so nothing is actually spoken): **10/10 pass, zero console errors**. The call screen opens
  35 ms after "Aamaa"; the yes path shows the simulated WhatsApp bill and the "Bill-um link-um" voice note; chasing
  the same bill again and answering "please don't send it" sends nothing; the bill keeps both calls.
- 2026-11-26, after the code review (sound off): `npm test` 64/64 (every review finding got a failing test first);
  browser **17/17 pass, zero console errors**. That run answered the bill offer with "please don't send it" (the yes
  path was rechecked in the final run above), checked "I can't pay by the 30th" asks for a date, the text-box hint
  clears, and re-chasing keeps the promise. Server: a foreign `Host` header answers 403.
- 2026-11-26, code review (ecc:code-reviewer): 2 HIGH (a negated "send it" counted as yes; any date counted as a
  promise even when negated or hedged), 7 MEDIUM, 4 LOW. All fixed except "a promise date equal to the bill date"
  (covered by the 90-day rule only when the bill date resolves far ahead). No XSS, no path traversal, no key leaks.
- 2026-11-26, done-means rows 1, 3, 4, 5: `npm test` → 46/46 pass; line coverage 97.9% overall (`npm run coverage`).
- 2026-11-26, row 2: headless Chromium at 375 px against `PORT=8799 npm start`, typed path, sound off: 16/16 checks
  pass (read-back, Hindi opening, promise + offer, simulated WhatsApp bill, "Promise at 0:00", call time
  "20 Nov, h:mm pm", Tanglish voice note, chips Promised / Missed / Past 45 days, Priya's Tamil opening with the
  missed promise and no legal line, two silences and two unclear replies end the call, John's legal line, two failed
  recordings show the text box, no horizontal scroll), **zero console errors**. Driven with the cached
  playwright-core + `chromium_headless_shell-1194` (the Playwright MCP tools fail on this Mac).
- 2026-11-26, server: only the five allowlisted files are served; `/.env`, `/server.js`, `/src/ai.js`,
  `/package.json` and `/..%2Fpackage.json` answer 404; the AI routes answer 503 with no keys.
  `@anthropic-ai/sdk` 1.14.0 installed and `client.beta.messages.create` exists.
- **Not verified:** any call with a real Wispr key (none available), the whole flow with the OpenAI and ElevenLabs keys in a browser, the real microphone and voices
  in a headed browser, and the Hindi and Tamil wording (needs a native speaker).

## History

- 2026-12-08: Shortlisted for Round 3, the finale on 13 Dec. The submission record and the tag pushed to GitHub,
  where the repo is now named `kaasupesu-elevanlabs`. Round 3 started on the local `round3` branch.

- 2026-11-28: KaasuPesu's voice moved from OpenAI to ElevenLabs, the owner's choice, with an Indian voice for each
  language.

- 2026-11-28: Round 2's build rules read: a public repo that starts with `docker compose up` and no keys, a YouTube
  demo of 3 minutes or less and a pitch deck PDF, due 30 Nov at 11:59 pm. The plan above added; OpenAI key in use;
  "Where the AI is" added to the README.

- 2026-11-27: Round 2. Repo published; AI path moved to OpenAI + Wispr Flow; form text and recording plan in
  `docs/submission.md` (local only). Engineering docs (PRD, architecture, engineering) and `llms.txt` added, one job
  per file, following the Karpathy guidelines.
- 2026-11-26: Folder created; Round 1 texts saved to `docs/round1.md`; prototype built from the Activity 2 prompt.
