// Seed data and every sentence KaasuPesu says.
// KaasuPesu's lines are fixed strings per language: a model never writes what KaasuPesu says.
// The Hindi and Tamil strings need a native speaker's review before anyone hears them for real.

// The Activity 2 prompt pins today's date so the demo behaves the same on every run.
export const TODAY = '2026-11-20';

export const OWNER = Object.freeze({
  business: 'Lakshmi Fabrics',
  city: 'Tiruppur',
  udyamRegistered: true,
  size: 'micro', // micro | small | medium
  kind: 'manufacturer', // manufacturer | service | trader
});

// callName: how KaasuPesu greets them on the call. ownerRef: how it names them to the owner.
export const CONTACTS = Object.freeze([
  Object.freeze({
    id: 'ramesh', name: 'Ramesh', business: 'Sharma Garments', city: 'Delhi', language: 'hi', phone: '',
    callName: 'Ramesh ji', ownerRef: 'Ramesh sir', pronoun: 'he', aliases: ['ramesh', 'sharma garments', 'sharma'],
    paused: false, doNotCall: false,
  }),
  Object.freeze({
    id: 'priya', name: 'Priya', business: 'Kovai Stores', city: 'Coimbatore', language: 'ta', phone: '',
    callName: 'Priya madam', ownerRef: 'Priya madam', pronoun: 'she', aliases: ['priya', 'kovai stores', 'kovai'],
    paused: false, doNotCall: false,
  }),
  Object.freeze({
    id: 'john', name: 'John', business: 'Metro Retail', city: 'Bengaluru', language: 'en', phone: '',
    callName: 'John', ownerRef: 'John sir', pronoun: 'he', aliases: ['john', 'metro retail', 'metro'],
    paused: false, doNotCall: false,
  }),
]);

export const BILLS = Object.freeze([
  Object.freeze({
    id: 'b-priya', contactId: 'priya', amount: 25000, billDate: '2026-10-20', promisedDate: '2026-11-15',
    paid: false, disputed: false, language: null, calls: [],
    paidDate: null, paidSource: null, promises: Object.freeze([Object.freeze({ date: '2026-11-15', madeOn: null })]), complaint: null,
    invoiceNo: 'LF-2026/118', // demo data, like the amount
  }),
  Object.freeze({
    id: 'b-john', contactId: 'john', amount: 18000, billDate: '2026-09-15', promisedDate: null,
    paid: false, disputed: false, language: null, calls: [],
    paidDate: null, paidSource: null, promises: Object.freeze([]), complaint: null,
    invoiceNo: 'LF-2026/094', // demo data, like the amount
  }),
]);

// The owner's scripted note and the buyer replies the tester can tap. Reply order matches the intents:
// promised, vague, paid, dispute, call_later, wrong_person.
export const OWNER_SCRIPT = 'Delhi-la Sharma Garments kitta ₹40,000 baakki irukku. October 12 bill. Avanga accountant Ramesh-ku call pannu.';
export const SAMPLE_REPLIES = Object.freeze({
  hi: ['30 tareekh tak kar denge', 'agle hafte dekhte hain', 'payment kal hi kar diya', 'maal mein defect tha',
    'meeting mein hoon, shaam ko call karo', 'main accounts mein nahi hoon'],
  ta: ['30-ku kudukkuren', 'adutha vaaram paakalam', 'already pay pannitten', 'sarakku quality sari illa',
    'meeting-la irukken, aprom call pannunga', 'naan accounts paakaradhu illa'],
  en: ["I'll pay by the 30th", 'Next week, maybe', 'We already paid', 'The goods were damaged',
    "I'm in a meeting, call me later", "I don't handle payments"],
});
// The buyer asks not to be called again: the eighth reply type, kept apart so the six above keep their order.
export const SAMPLE_STOP_REPLIES = Object.freeze({
  hi: ['mujhe dobara call mat karna'], ta: ['inime call pannaadheenga'], en: ["Please don't call me again"],
});
export const SAMPLE_YES_NO = Object.freeze({ hi: ['haan, bhej do', 'nahi'], ta: ['seri, anuppunga', 'vendaam'], en: ['Yes, send it', 'No'] });

export const INTENT_LABELS = Object.freeze({
  promised: 'Promised', vague: 'No date given', paid: 'Says paid', dispute: 'Dispute',
  call_later: 'Call later', wrong_person: 'Wrong person', unclear: 'Unclear', stop_calling: 'Asked not to call',
});

// --- Formatting -----------------------------------------------------------------------------------

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const parts = (iso) => iso.split('-').map(Number);

export const rupees = (amount) => Number(amount).toLocaleString('en-IN');
export function dayMonth(iso) { const [, m, d] = parts(iso); return `${d} ${MONTHS[m - 1]}`; }
export function monthDay(iso) { const [, m, d] = parts(iso); return `${MONTHS[m - 1]} ${d}`; }
export function shortDate(iso) { const [, m, d] = parts(iso); return `${d} ${MONTHS[m - 1].slice(0, 3)}`; }

const THOUSAND_WORDS = {
  14: 'fourteen', 15: 'fifteen', 16: 'sixteen', 17: 'seventeen', 18: 'eighteen', 19: 'nineteen',
  40: 'forty', 50: 'fifty', 60: 'sixty', 70: 'seventy', 80: 'eighty', 90: 'ninety',
};
export function amountWords(amount) {
  const word = THOUSAND_WORDS[amount / 1000];
  return word ? `${word} thousand` : `₹${rupees(amount)}`;
}
const capitalise = (text) => text.charAt(0).toUpperCase() + text.slice(1);

// --- Saying amounts aloud ---------------------------------------------------------------------------
// The voice hears amounts the Indian way, in crore, lakh and thousand, while the screen keeps ₹2,50,000. ElevenLabs read
// "2,50,000" as "two hundred fifty thousand" and garbled "1,00,00,000" in all three languages, and read these forms
// right (each spoken, then transcribed back, 30 Nov). Hindi and Tamil keep the digits, which each voice reads in its
// own language; English gets words, with "rupees" after the amount, as Indian English says it.

const INDIAN_UNITS = [['crore', 10_000_000], ['lakh', 100_000], ['thousand', 1000]];
const UNIT_WORDS = { // [the word at the end, the word when more follows]
  en: { crore: ['crore', 'crore'], lakh: ['lakh', 'lakh'], thousand: ['thousand', 'thousand'] },
  hi: { crore: ['करोड़', 'करोड़'], lakh: ['लाख', 'लाख'], thousand: ['हज़ार', 'हज़ार'] },
  ta: { crore: ['கோடி', 'கோடி'], lakh: ['லட்சம்', 'லட்சத்து'], thousand: ['ஆயிரம்', 'ஆயிரத்து'] },
};
const RUPEE_WORDS = { en: 'rupees', hi: 'रुपये', ta: 'ரூபாய்' };
const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function englishNumber(n) {
  if (n >= 1000) return String(n);
  if (n >= 100) return `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` ${englishNumber(n % 100)}` : ''}`;
  if (n >= 20) return `${TENS[Math.floor(n / 10)]}${n % 10 ? `-${ONES[n % 10]}` : ''}`;
  return ONES[n];
}

// 1,25,40,500 → [[1, 'crore'], [25, 'lakh'], [40, 'thousand'], [500, null]]
function indianParts(amount) {
  const { parts, rest } = INDIAN_UNITS.reduce((acc, [unit, size]) => {
    const count = Math.floor(acc.rest / size);
    return { parts: count ? [...acc.parts, [count, unit]] : acc.parts, rest: acc.rest - count * size };
  }, { parts: [], rest: amount });
  return rest ? [...parts, [rest, null]] : parts;
}

function sayAmount(amount, lang) {
  const parts = indianParts(amount);
  return parts.map(([count, unit], i) => {
    if (!unit) return lang === 'en' ? englishNumber(count) : String(count);
    const single = lang === 'ta' && count === 1 ? 'ஒரு' : String(count);
    const number = lang === 'en' ? englishNumber(count) : single;
    return `${number} ${UNIT_WORDS[lang][unit][i < parts.length - 1 ? 1 : 0]}`;
  }).join(' ');
}

// An amount is the only number in a line written with commas (en-IN grouping); dates and phone digits have none.
const WRITTEN_AMOUNT = /(₹?)(\d{1,3}(?:,\d{2})*,\d{3})/g;
export function speakAmounts(text, lang) {
  return text.replace(WRITTEN_AMOUNT, (_, sign, digits) => {
    const spoken = sayAmount(Number(digits.replace(/,/g, '')), lang);
    return sign ? `${spoken} ${RUPEE_WORDS[lang]}` : spoken;
  });
}

// --- Saying dates aloud ---------------------------------------------------------------------------
// Checked the same way (30 Nov). The Tamil voice ran a bare day into the next word ("October 12 பில்" came back as
// "பனிரெண்டுபில்", "November 30-க்குள்ள" garbled) and read "அக்டோபர் 12-ஆம் தேதி" right every time. The Hindi voice
// garbled the English month ("तो, 30 November" came back as "तो तूस नोवेंबो") and read "तीस नवंबर" right. English
// gets an ordinal ("30th November"), which it reads as "thirtieth".

const TAMIL_MONTHS = ['ஜனவரி', 'பிப்ரவரி', 'மார்ச்', 'ஏப்ரல்', 'மே', 'ஜூன்', 'ஜூலை', 'ஆகஸ்ட்', 'செப்டம்பர்', 'அக்டோபர்', 'நவம்பர்', 'டிசம்பர்'];
// Tamil days as ordinal words: ElevenLabs v3 misread digits in "12-ஆம் தேதி" in some takes (the 15th as the 11th).
const TAMIL_DAYS = ['', 'ஒன்றாம்', 'இரண்டாம்', 'மூன்றாம்', 'நான்காம்', 'ஐந்தாம்', 'ஆறாம்', 'ஏழாம்', 'எட்டாம்', 'ஒன்பதாம்', 'பத்தாம்',
  'பதினொன்றாம்', 'பன்னிரண்டாம்', 'பதின்மூன்றாம்', 'பதினான்காம்', 'பதினைந்தாம்', 'பதினாறாம்', 'பதினேழாம்', 'பதினெட்டாம்',
  'பத்தொன்பதாம்', 'இருபதாம்', 'இருபத்தொன்றாம்', 'இருபத்திரண்டாம்', 'இருபத்துமூன்றாம்', 'இருபத்துநான்காம்', 'இருபத்தைந்தாம்',
  'இருபத்தாறாம்', 'இருபத்தேழாம்', 'இருபத்தெட்டாம்', 'இருபத்தொன்பதாம்', 'முப்பதாம்', 'முப்பத்தொன்றாம்'];
const HINDI_MONTHS = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
const HINDI_DAYS = ['', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ', 'दस', 'ग्यारह', 'बारह', 'तेरह', 'चौदह', 'पंद्रह',
  'सोलह', 'सत्रह', 'अठारह', 'उन्नीस', 'बीस', 'इक्कीस', 'बाईस', 'तेईस', 'चौबीस', 'पच्चीस', 'छब्बीस', 'सत्ताईस', 'अट्ठाईस', 'उनतीस', 'तीस', 'इकतीस'];
const MONTH_NAMES = MONTHS.join('|');
// "12 October" or "October 12", with an ending such as "-க்குள்ள" or "-னு" that the line joins on
const WRITTEN_DATE = new RegExp(`(?<!\\d)(?:(\\d{1,2}) (${MONTH_NAMES})|(${MONTH_NAMES}) (\\d{1,2}))(?!\\d)(-[^\\s.,!?।]+)?`, 'g');

const ordinal = (day) => {
  const teen = day % 100 >= 11 && day % 100 <= 13;
  return `${day}${teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[day % 10] ?? 'th')}`;
};
const tamilEnding = (ending) => (ending.startsWith('னு') ? `ன்${ending}` : ending); // தேதி + னு → தேதின்னு

export function speakDates(text, lang) {
  return text.replace(WRITTEN_DATE, (_, dayFirst, monthAfter, monthFirst, dayAfter, ending = '') => {
    const day = Number(dayFirst ?? dayAfter);
    const month = MONTHS.indexOf(monthAfter ?? monthFirst);
    if (lang === 'ta') return `${TAMIL_MONTHS[month]} ${TAMIL_DAYS[day]} தேதி${tamilEnding(ending.slice(1))}`;
    if (lang === 'hi') return `${HINDI_DAYS[day]} ${HINDI_MONTHS[month]}${ending}`;
    return dayFirst ? `${ordinal(day)} ${MONTHS[month]}${ending}` : `${MONTHS[month]} ${ordinal(day)}${ending}`;
  });
}

// What a voice is given: the line with its amounts and dates written the way that voice reads them right.
const forVoice = (text, lang) => speakDates(speakAmounts(text, lang), lang);

// How each line should sound. The server turns the tone into an ElevenLabs audio tag ("[warmly] ..."), so it never
// reaches the screen or the browser's voice. Warm by default: a polite reminder to a customer the owner wants to
// keep; gentle about a missed promise, calm for the law, cheerful when the buyer commits.
export const VOICE_TONES = Object.freeze(['warmly', 'gently', 'calmly', 'cheerfully']);
const TONE_BY_KEY = Object.freeze({
  missedPromise: 'gently', legal: 'calmly', confirmPromise: 'cheerfully', thanks: 'cheerfully', calling: 'cheerfully',
  stopCalling: 'gently',
});
const toneOf = (key) => TONE_BY_KEY[key] ?? 'warmly';

// --- Lines to the owner (Tanglish on screen, Tamil script for a Tamil voice) -------------------------

const LANGUAGE_NAMES = { hi: ['Hindi', 'ஹிந்தி'], ta: ['Tamil', 'தமிழ்'], en: ['English', 'இங்கிலீஷ்'] };
const SAID = { he: ['sonnaru', 'சொன்னாரு'], she: ['sonnaanga', 'சொன்னாங்க'], they: ['sonnaanga', 'சொன்னாங்க'] };

function ownerLine(key, text, tamil) {
  return { key, text, gloss: null, speak: { lang: 'ta-IN', text: forVoice(tamil, 'ta'), tone: toneOf(key) }, fallback: forVoice(text, 'en') };
}
const spokenDigits = (groups) => groups.split(' ').map((group) => group.split('').join(' ')).join(', ');

const VOICE_NOTES = {
  promised: (v, said) => ownerLine(
    'voiceNote',
    `${v.ref} ${v.date}-kulla pay pannidrennu ${said[0]}.${v.billSent ? ' Bill-um link-um WhatsApp-la anuppitten.' : ''}`,
    `${v.ref} ${v.date}-க்குள்ள பே பண்ணிடறேன்னு ${said[1]}.${v.billSent ? ' பில்லும் லிங்க்கும் WhatsApp-ல அனுப்பிட்டேன்.' : ''}`,
  ),
  vague: (v) => ownerLine('voiceNote', `${v.ref} correct-aa date sollala. Konja naal kazhichu thirumba call pannren.`,
    `${v.ref} சரியா தேதி சொல்லல. கொஞ்ச நாள் கழிச்சு திரும்ப கால் பண்றேன்.`),
  paid: (v, said) => ownerLine('voiceNote', `${v.ref} already pay pannittadha ${said[0]}. Konjam bank-la check panni paarunga.`,
    `${v.ref} ஏற்கனவே பே பண்ணிட்டதா ${said[1]}. கொஞ்சம் பேங்க்-ல செக் பண்ணி பாருங்க.`),
  dispute: (v, said) => ownerLine('voiceNote', `${v.ref} oru prachanai irukku-nu ${said[0]}. Neenga oru thadava pesidunga.`,
    `${v.ref} ஒரு பிரச்சனை இருக்குன்னு ${said[1]}. நீங்க ஒரு தடவ பேசிடுங்க.`),
  call_later: (v, said) => ownerLine('voiceNote', `${v.ref} ${v.when || 'aprom'} call panna ${said[0]}. Appo marakkama call pannren.`,
    `${v.ref} ${v.when || 'அப்புறம்'} கால் பண்ண ${said[1]}. அப்போ மறக்காம கால் பண்றேன்.`),
  wrong_person: (v, said) => ownerLine('voiceNote', `${v.ref} accounts paakaradhu illa-nu ${said[0]}. Sariyaana aal yaarunu kettirukken.`,
    `${v.ref} அக்கவுண்ட்ஸ் பாக்கறது இல்லன்னு ${said[1]}. சரியான ஆள் யாருன்னு கேட்டிருக்கேன்.`),
  unclear: (v) => ownerLine('voiceNote', `${v.ref} kitta sariya pesa mudiyala. Konja naal kazhichu thirumba try pannren.`,
    `${v.ref} கிட்ட சரியா பேச முடியல. கொஞ்ச நாள் கழிச்சு திரும்ப ட்ரை பண்றேன்.`),
  stop_calling: (v, said) => ownerLine('voiceNote', `${v.ref} inime call panna vendaam-nu ${said[0]}. Ini naan call panna maatten.`,
    `${v.ref} இனிமே கால் பண்ண வேண்டாம்னு ${said[1]}. இனி நான் கால் பண்ண மாட்டேன்.`),
};

// "₹25,000-aa, ₹12,000-aa"; two bills of one amount are told apart by their dates.
function billChoices(bills, lang) {
  const tied = (b) => bills.filter((other) => other.amount === b.amount).length > 1;
  const ta = lang === 'ta';
  return bills.map((b) => {
    if (tied(b)) return `${ta ? `${rupees(b.amount)} ரூபாய்` : `₹${rupees(b.amount)}`} ${monthDay(b.billDate)} ${ta ? 'பில்லா' : 'bill-aa'}`;
    return ta ? `${rupees(b.amount)} ரூபாயா` : `₹${rupees(b.amount)}-aa`;
  }).join(', ');
}

export const ownerLines = {
  greeting: () => ownerLine('greeting', 'Vanakkam! Sollunga, yaar kitta baakki irukku? Mic-la pesalaam, illa type pannalaam.',
    'வணக்கம்! சொல்லுங்க, யார் கிட்ட பாக்கி இருக்கு? மைக்ல பேசலாம், இல்ல டைப் பண்ணலாம்.'),
  readBack: (v) => ownerLine(
    'readBack',
    `${v.business}, ₹${rupees(v.amount)}, ${monthDay(v.billDate)} bill. ${v.contactName}-ku ${LANGUAGE_NAMES[v.language][0]}-la call pannattuma?`,
    `${v.business}, ${rupees(v.amount)} ரூபாய், ${monthDay(v.billDate)} பில். ${v.contactName}-க்கு ${LANGUAGE_NAMES[v.language][1]}-ல கால் பண்ணட்டுமா?`,
  ),
  amountChoice: (heard, other) => {
    const text = `${capitalise(amountWords(heard))}-aa, ${amountWords(other)}-aa?`;
    return { key: 'amountChoice', text, gloss: null, speak: { lang: 'en-IN', text, tone: toneOf('amountChoice') }, fallback: text };
  },
  whatToChange: () => ownerLine('whatToChange', 'Edhu maaththanum?', 'எது மாத்தணும்?'),
  notHeard: () => ownerLine('notHeard', 'Sariya kekkala, innoru thadava sollunga.', 'சரியா கேக்கல, இன்னொரு தடவ சொல்லுங்க.'),
  typeInstead: () => ownerLine('typeInstead', 'Mannikkanum, sariya kekka mudiyala. Keezha type panni anuppunga.', 'மன்னிக்கணும், சரியா கேக்க முடியல. கீழ டைப் பண்ணி அனுப்புங்க.'),
  askContact: () => ownerLine('askContact', 'Seri, yaarukku call pannanum?', 'சரி, யாருக்கு கால் பண்ணணும்?'),
  askAmount: () => ownerLine('askAmount', 'Evvalavu baakki irukku?', 'எவ்வளவு பாக்கி இருக்கு?'),
  askBillDate: () => ownerLine('askBillDate', 'Bill endha thethi pottadhu?', 'பில் எந்த தேதி போட்டது?'),
  askNumber: (name) => ownerLine('askNumber', `${name} number illa. Number sollunga.`, `${name} நம்பர் இல்ல. நம்பர் சொல்லுங்க.`),
  readDigits: (groups) => ({
    key: 'readDigits', text: `${groups}, sariyaa?`, gloss: null,
    speak: { lang: 'ta-IN', text: `${spokenDigits(groups)}, சரியா?`, tone: toneOf('readDigits') }, fallback: `${spokenDigits(groups)}, sariyaa?`,
  }),
  calling: (name) => ownerLine('calling', `Seri, ippove ${name}-ku call pannren.`, `சரி, இப்பவே ${name}-க்கு கால் பண்றேன்.`),
  // The owner's commands: mark a bill paid, pause or resume calls. Each is read back and needs a yes.
  confirmPaid: (business, amount, billDate) => ownerLine(
    'confirmPaid',
    `${business}, ₹${rupees(amount)}, ${monthDay(billDate)} bill. Paid-nu mark pannattuma?`,
    `${business}, ${rupees(amount)} ரூபாய், ${monthDay(billDate)} பில். பே ஆயிடுச்சுன்னு மார்க் பண்ணட்டுமா?`,
  ),
  markedPaid: (business) => ownerLine('markedPaid', `Seri, ${business} bill paid-nu mark pannitten.`,
    `சரி, ${business} பில் பே ஆயிடுச்சுன்னு மார்க் பண்ணிட்டேன்.`),
  noOpenBill: (name) => ownerLine('noOpenBill', `${name}-ku baakki bill edhuvum illa.`, `${name}-க்கு பாக்கி பில் எதுவும் இல்ல.`),
  whichBill: (name, bills) => ownerLine('whichBill', `${name}-oda endha bill? ${billChoices(bills, 'en')}?`,
    `${name}-ஓட எந்த பில்? ${billChoices(bills, 'ta')}?`),
  confirmPause: (name) => ownerLine('confirmPause', `${name}-ku calls pause pannattuma?`, `${name}-க்கு கால்ஸ் pause பண்ணட்டுமா?`),
  callsPaused: (name) => ownerLine('callsPaused', `Seri, ${name}-ku calls pause pannitten.`, `சரி, ${name}-க்கு கால்ஸ் pause பண்ணிட்டேன்.`),
  confirmResume: (name) => ownerLine('confirmResume', `${name}-ku thirumba call panna aarambikkattuma?`,
    `${name}-க்கு திரும்ப கால் பண்ண ஆரம்பிக்கட்டுமா?`),
  callsResumed: (name) => ownerLine('callsResumed', `Seri, ${name}-ku calls thirumba on pannitten.`,
    `சரி, ${name}-க்கு கால்ஸ் திரும்ப ஆன் பண்ணிட்டேன்.`),
  commandCancelled: () => ownerLine('commandCancelled', 'Seri, edhuvum maaththala.', 'சரி, எதுவும் மாத்தல.'),
  askedNotToCall: (c) => { // the owner asks to resume calls to a buyer who asked not to be called
    const [said, saidTa] = SAID[c.pronoun] ?? SAID.they;
    const ref = c.ownerRef ?? c.name;
    return ownerLine('askedNotToCall', `${ref} inime call panna vendaam-nu ${said}. Neenga nerla pesunga.`,
      `${ref} இனிமே கால் பண்ண வேண்டாம்னு ${saidTa}. நீங்க நேர்ல பேசுங்க.`);
  },
  commandNoContact: () => ownerLine('commandNoContact', 'Yaarunu puriyala. Peyar-oda thirumba sollunga.',
    'யாருன்னு புரியல. பேரோட திரும்ப சொல்லுங்க.'),
  voiceNote: (outcome, v) => VOICE_NOTES[outcome](v, SAID[v.pronoun] ?? SAID.they),
};

const NEXT_STEPS = {
  promised: (v) => `${v.date}-ku apram payment varalainna, thirumba call.`,
  vague: () => 'Rendu naal kazhichu thirumba call.',
  paid: () => 'Bank-la payment check pannunga.',
  dispute: (v) => `Neenga ${v.ref} kitta pesunga.`,
  call_later: (v) => `${v.when ? capitalise(v.when) : 'Aprom'} thirumba call.`,
  wrong_person: () => 'Sariyaana aal kidaichadhum thirumba call.',
  unclear: () => 'Aprom thirumba call.',
  stop_calling: (v) => `Neenga ${v.ref} kitta nerla pesunga.`,
};
export const ownerNextStep = (outcome, v) => NEXT_STEPS[outcome](v);

// --- Lines to the buyer (written in English, spoken in the contact's language) ----------------------

const possessive = (name) => (name.endsWith('s') ? `${name}'` : `${name}'s`);

const BUYER = {
  greeting: {
    en: (v) => `Hello ${v.callName}, this is ${possessive(v.owner)} automated assistant from ${v.city}. The ₹${v.amount} bill from ${v.day} is still pending.`,
    hi: (v) => `नमस्ते ${v.callName}, यह ${v.city} से ${v.owner} का ऑटोमेटेड असिस्टेंट है। ${v.day} वाला ${v.amount} रुपये का बिल अभी तक बाकी है।`,
    ta: (v) => `வணக்கம் ${v.callName}! நான் ${v.city} ${v.owner}-ல இருந்து பேசுறேன், அவங்களோட ஆட்டோமேட்டட் அசிஸ்டன்ட். ${v.day} போட்ட ${v.amount} ரூபாய் பில் இன்னும் பாக்கி இருக்குங்க.`,
  },
  askDate: {
    en: () => 'By what date can you clear it?',
    hi: () => 'आप इसे किस तारीख तक क्लियर कर पाएँगे?',
    ta: () => 'எந்த தேதிக்குள்ள கிளியர் பண்ண முடியும்னு சொல்றீங்களா?',
  },
  missedPromise: {
    en: (v) => `You had said ${v.date}.`,
    hi: (v) => `पिछली बार आपने ${v.date} कहा था।`,
    ta: (v) => `போன தடவ நீங்க ${v.date}-னு சொல்லியிருந்தீங்க.`,
  },
  legal: {
    en: () => 'Under the MSME law, a small supplier must be paid within 45 days. After that, interest at three times the RBI bank rate applies, and the expense can\'t be claimed for tax until paid.',
    hi: () => 'एक बात बतानी थी: MSME कानून के हिसाब से छोटे सप्लायर को 45 दिन के अंदर पेमेंट मिलना चाहिए। उसके बाद RBI बैंक रेट का तीन गुना ब्याज लगता है, और पेमेंट होने तक यह खर्च टैक्स में क्लेम नहीं हो सकता।',
    ta: () => 'ஒரு விஷயம் சொல்லணும்: MSME சட்டப்படி சின்ன சப்ளையருக்கு 45 நாளுக்குள்ள பணம் கொடுத்திடணும். அதுக்கு மேல ஆனா, RBI பேங்க் ரேட்டோட மூணு மடங்கு வட்டி வரும். அதோட, பணம் கொடுக்கற வரைக்கும் இந்த செலவை டாக்ஸ்-ல கிளைம் பண்ண முடியாது.',
  },
  confirmPromise: {
    en: (v) => `So, ${v.date}.`,
    hi: (v) => `तो, ${v.date}।`,
    ta: (v) => `சரிங்க, அப்போ ${v.date}.`,
  },
  offerBill: {
    en: () => 'Shall I send the bill and payment link on WhatsApp?',
    hi: () => 'क्या मैं बिल और पेमेंट लिंक WhatsApp पर भेज दूँ?',
    ta: () => 'பில்லும் பேமெண்ட் லிங்க்கும் உங்க WhatsApp-க்கு அனுப்பட்டுமா?',
  },
  billSent: {
    en: () => "Done, I've sent it on WhatsApp.",
    hi: () => 'भेज दिया है, WhatsApp पर देख लीजिए।',
    ta: () => 'அனுப்பிட்டேன், WhatsApp-ல பாருங்க.',
  },
  askDateAgain: {
    en: () => 'Could you give me a date that works for you?',
    hi: () => 'आपके लिए कौन सी तारीख ठीक रहेगी?',
    ta: () => 'உங்களுக்கு வசதியான ஒரு தேதி சொல்ல முடியுமா?',
  },
  noDate: {
    en: () => "Okay, no problem. I've noted that.",
    hi: () => 'ठीक है, कोई बात नहीं। नोट कर लिया है।',
    ta: () => 'சரிங்க, பரவாயில்ல. நோட் பண்ணிக்கிட்டேன்.',
  },
  askPaidRef: {
    en: () => 'Oh, thank you! Could you tell me the date you paid and the payment reference?',
    hi: () => 'अच्छा, धन्यवाद! आपने किस तारीख को पेमेंट किया था, और उसका रेफरेंस नंबर क्या है?',
    ta: () => 'ஓ, ரொம்ப நன்றி! எந்த தேதி பே பண்ணீங்க, ரெஃபரன்ஸ் நம்பர் என்னன்னு சொல்றீங்களா?',
  },
  willTellOwner: {
    en: (v) => `I'll tell ${v.owner}.`,
    hi: (v) => `जी, समझ गए। हम ${v.owner} को बता देंगे।`,
    ta: (v) => `புரியுதுங்க. இதை ${v.owner}-கிட்ட சொல்லிடறேன்.`,
  },
  askWhenLater: {
    en: () => 'Sure, no problem. When is a good time to call you back?',
    hi: () => 'ज़रूर, कोई बात नहीं। कब कॉल करना ठीक रहेगा?',
    ta: () => 'சரிங்க, பரவாயில்ல. எப்போ திரும்ப கால் பண்ணட்டும்?',
  },
  callbackBooked: {
    en: (v) => `Okay, I'll call you ${v.when}.`,
    hi: (v) => `ठीक है, ${v.when} कॉल करेंगे।`,
    ta: (v) => `சரிங்க, ${v.when} கால் பண்றேன்.`,
  },
  wrongPerson: {
    en: () => 'Oh, sorry to bother you. Could you tell me who handles payments?',
    hi: () => 'माफ़ कीजिए, आपको परेशान किया। पेमेंट कौन देखते हैं, बता सकते हैं?',
    ta: () => 'ஓ, மன்னிச்சுக்கோங்க. பேமெண்ட் யார் பாக்கறாங்கன்னு சொல்ல முடியுமா?',
  },
  notCaught: {
    en: () => "Sorry, I didn't quite catch that. Could you say it once more?",
    hi: () => 'माफ़ कीजिए, ठीक से सुनाई नहीं दिया। एक बार फिर बोलेंगे?',
    ta: () => 'மன்னிச்சுக்கோங்க, சரியா கேக்கல. இன்னொரு தடவ சொல்றீங்களா?',
  },
  callBackLater: {
    en: () => "I'll call back later.",
    hi: () => 'कोई बात नहीं, हम बाद में फिर कॉल करेंगे।',
    ta: () => 'பரவாயில்லங்க, நான் அப்புறம் திரும்ப கால் பண்றேன்.',
  },
  stopCalling: {
    en: (v) => `I'm sorry for the trouble. I'll let ${v.owner} know, and we won't call you again.`,
    hi: (v) => `परेशानी के लिए माफ़ कीजिए। हम ${v.owner} को बता देंगे, और आपको दोबारा कॉल नहीं आएगा।`,
    ta: (v) => `தொந்தரவுக்கு மன்னிச்சுக்கோங்க. ${v.owner}-கிட்ட சொல்லிடறேன், இனிமே உங்களுக்கு கால் வராது.`,
  },
  thanks: {
    en: (v) => `Thank you so much, ${v.callName}.`,
    hi: (v) => `बहुत-बहुत धन्यवाद, ${v.callName}।`,
    ta: (v) => `ரொம்ப நன்றி, ${v.callName}.`,
  },
};

export function buyerLine(key, language, vars) {
  const entry = BUYER[key];
  const gloss = entry.en(vars);
  const text = (entry[language] ?? entry.en)(vars);
  return { key, text, gloss, speak: { lang: `${language}-IN`, text: forVoice(text, language), tone: toneOf(key) }, fallback: forVoice(gloss, 'en') };
}
