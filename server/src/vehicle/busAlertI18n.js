// server/src/vehicle/busAlertI18n.js
// ═══════════════════════════════════════════════════════════════════════════════
// Bus alert texts in English, Hindi and Telugu.
// Parents pick their language in the app (Bus alerts → Language).
//
// Every alert exists twice:
//   message  shown on the screen (with bus number, stop name and time)
//   speech   read aloud: English first, then the parent's language. Made for the
//            ear: no bus number, "your stop" instead of an English stop name
//            inside a Telugu sentence, and Telugu numbers written as words.
// ═══════════════════════════════════════════════════════════════════════════════

export const ALERT_LANGUAGES = ["en", "hi", "te"];
export const DEFAULT_ALERT_LANG = ALERT_LANGUAGES.includes(
  process.env.BUS_ALERT_DEFAULT_LANG,
)
  ? process.env.BUS_ALERT_DEFAULT_LANG
  : "en";

const n = (m) => Math.max(1, Math.round(Number(m) || 1));
const no = (v) => (v.bus ? ` (${v.bus})` : "");
/** "Clock Tower Stop" → "Clock Tower", so that the word "stop" is not said twice */
const bare = (name) =>
  String(name || "").replace(/\s*(bus\s*)?(stop|स्टॉप|స్టాప్)\s*$/i, "").trim() || String(name || "");

const TE_ONES = [
  "", "ఒక", "రెండు", "మూడు", "నాలుగు", "ఐదు", "ఆరు", "ఏడు", "ఎనిమిది", "తొమ్మిది",
  "పది", "పదకొండు", "పన్నెండు", "పదమూడు", "పద్నాలుగు", "పదిహేను", "పదహారు",
  "పదిహేడు", "పద్దెనిమిది", "పంతొమ్మిది",
];
const TE_TENS = ["", "", "ఇరవై", "ముప్పై", "నలభై", "యాభై", "అరవై", "డెబ్బై", "ఎనభై", "తొంభై"];
const teNumber = (x) =>
  x < 20 ? TE_ONES[x] : x < 100 ? `${TE_TENS[Math.floor(x / 10)]} ${TE_ONES[x % 10]}`.trim() : String(x);

const T = {
  en: {
    in: (m) => (n(m) === 1 ? "in about 1 minute" : `in about ${n(m)} minutes`),
    away: (m) =>
      n(m) === 1 ? "about 1 minute away" : `about ${n(m)} minutes away`,
    TRIP_STARTED: {
      title: () => "School bus has started",
      message: (v) =>
        (v.session === "DROP"
          ? `The school bus ${v.bus} has left school for the evening drop.`
          : `The school bus ${v.bus} has started the morning pickup.`) +
        (v.mins != null ? ` It will reach ${v.stop} ${T.en.in(v.mins)}.` : ""),
    },
    STOP_DEPARTED: {
      title: (v) => `Bus left ${v.prev}`,
      message: (v) =>
        `The bus has left ${v.prev}.` +
        (v.mins != null ? ` It will reach ${v.stop} ${T.en.in(v.mins)}.` : ""),
    },
    NEXT_ARRIVED: {
      title: () => "Your stop is next",
      message: (v) =>
        `The bus has arrived at ${v.prev}. Your stop is next — please be at ${v.stop} on time.`,
    },
    NEXT_LEFT: {
      title: () => "Your stop is next",
      message: (v) =>
        `The bus has left ${v.prev}. Your stop is next${v.mins != null ? `, ${T.en.away(v.mins)}` : ""} — please be at ${v.stop} on time.`,
    },
    APPROACHING: {
      title: (v) => `Bus arriving in ${v.threshold} min`,
      message: (v) =>
        `The school bus will arrive at ${v.stop} ${T.en.in(v.mins)}.`,
    },
    ARRIVED: {
      title: () => "Bus is at your stop",
      message: (v) =>
        `The school bus has arrived at ${v.stop}. ${v.session === "DROP" ? "Please collect your child." : "Please board now."}`,
    },
    STUDENT_BOARDED: {
      title: (v) => `${v.student} is on the bus`,
      message: (v) => `${v.student} boarded the school bus ${v.bus} at ${v.stop} at ${v.time}.`,
    },
    STUDENT_DROPPED: {
      title: (v) => `${v.student} got off the bus`,
      message: (v) => `${v.student} got off the school bus ${v.bus} at ${v.stop} at ${v.time}.`,
    },
    STUDENT_ABSENT: {
      title: (v) => `${v.student} is not on the bus`,
      message: (v) =>
        v.session === "DROP"
          ? `The driver marked that ${v.student} is not on the school bus ${v.bus} this evening.`
          : `The driver marked that ${v.student} did not board the school bus ${v.bus} at ${v.stop} this morning.`,
    },
    BUS_LATE: {
      title: () => "School bus is late",
      message: (v) =>
        `${
          {
            TRAFFIC: "The school bus is running late because of traffic.",
            BREAKDOWN: "The school bus has broken down and will be late.",
            ROAD: "The school bus is running late because a road is closed.",
            WEATHER: "The school bus is running late because of rain.",
          }[v.reason] || "The school bus is running late."
        }${v.late ? ` It may be about ${n(v.late)} minutes late.` : ""}`,
    },
    TEST: {
      title: () => "Test bus alert",
      message: (v) =>
        v.mins != null
          ? `Test alert: the school bus will arrive at ${v.stop} ${T.en.in(v.mins)}.`
          : `Test alert: bus alerts are working. You will be told when the bus starts and when it is near ${v.stop}.`,
    },
  },

  hi: {
    in: (m) => `करीब ${n(m)} मिनट में`,
    at: (v) => (v.say ? "आपके स्टॉप" : `${bare(v.stop)} स्टॉप`),
    be: (v) => `कृपया ${v.say ? "अपने" : bare(v.stop)} स्टॉप पर तैयार रहें।`,
    TRIP_STARTED: {
      title: () => "स्कूल बस निकल गई है",
      message: (v) =>
        (v.session === "DROP"
          ? `स्कूल बस${no(v)} शाम को स्कूल से निकल गई है।`
          : `स्कूल बस${no(v)} सुबह बच्चों को लेने निकल गई है।`) +
        (v.mins != null ? ` ${T.hi.in(v.mins)} ${T.hi.at(v)} पर पहुँचेगी।` : ""),
    },
    STOP_DEPARTED: {
      title: (v) => `बस ${v.prev} से निकल गई`,
      message: (v) =>
        `बस ${v.prev} से निकल गई है।` +
        (v.mins != null ? ` ${T.hi.in(v.mins)} ${T.hi.at(v)} पर पहुँचेगी।` : ""),
    },
    NEXT_ARRIVED: {
      title: () => "अगला स्टॉप आपका है",
      message: (v) =>
        `बस ${v.prev} पहुँच गई है। अगला स्टॉप आपका है। ${T.hi.be(v)}`,
    },
    NEXT_LEFT: {
      title: () => "अगला स्टॉप आपका है",
      message: (v) =>
        `बस ${v.prev} से निकल गई है। अगला स्टॉप आपका है।${v.mins != null ? ` बस ${T.hi.in(v.mins)} पहुँचेगी।` : ""} ${T.hi.be(v)}`,
    },
    APPROACHING: {
      title: (v) => `बस ${v.threshold} मिनट में पहुँचेगी`,
      message: (v) => `स्कूल बस ${T.hi.in(v.mins)} ${T.hi.at(v)} पर पहुँचेगी।`,
    },
    ARRIVED: {
      title: () => "बस आपके स्टॉप पर है",
      message: (v) =>
        `स्कूल बस ${T.hi.at(v)} पर पहुँच गई है। ${v.session === "DROP" ? "कृपया अपने बच्चे को ले जाएँ।" : "कृपया अपने बच्चे को बस में बैठा दें।"}`,
    },
    STUDENT_BOARDED: {
      title: (v) => `${v.student} बस में है`,
      message: (v) =>
        v.say
          ? `${v.student} स्कूल बस में बैठ गए हैं।`
          : `${v.student} ${bare(v.stop)} स्टॉप से स्कूल बस${no(v)} में बैठ गए हैं। समय ${v.time}.`,
    },
    STUDENT_DROPPED: {
      title: (v) => `${v.student} बस से उतर गए`,
      message: (v) =>
        v.say
          ? `${v.student} स्कूल बस से उतर गए हैं।`
          : `${v.student} ${bare(v.stop)} स्टॉप पर स्कूल बस${no(v)} से उतर गए हैं। समय ${v.time}.`,
    },
    STUDENT_ABSENT: {
      title: (v) => `${v.student} बस में नहीं है`,
      message: (v) =>
        v.session === "DROP"
          ? `ड्राइवर ने बताया है कि ${v.student} आज शाम स्कूल बस${no(v)} में नहीं हैं।`
          : `ड्राइवर ने बताया है कि ${v.student} आज सुबह स्कूल बस${no(v)} में नहीं बैठे।`,
    },
    BUS_LATE: {
      title: () => "स्कूल बस देर से आएगी",
      message: (v) =>
        `${
          {
            TRAFFIC: "ट्रैफ़िक की वजह से स्कूल बस देर से चल रही है।",
            BREAKDOWN: "स्कूल बस ख़राब हो गई है, इसलिए देर होगी।",
            ROAD: "रास्ता बंद होने की वजह से स्कूल बस देर से चल रही है।",
            WEATHER: "बारिश की वजह से स्कूल बस देर से चल रही है।",
          }[v.reason] || "स्कूल बस देर से चल रही है।"
        }${v.late ? ` करीब ${n(v.late)} मिनट की देरी हो सकती है।` : ""}`,
    },
    TEST: {
      title: () => "टेस्ट बस अलर्ट",
      message: (v) =>
        v.mins != null
          ? `यह टेस्ट अलर्ट है। स्कूल बस ${T.hi.in(v.mins)} ${T.hi.at(v)} पर पहुँचेगी।`
          : `यह टेस्ट अलर्ट है। बस अलर्ट ठीक काम कर रहे हैं। बस निकलने पर और ${T.hi.at(v)} के पास आने पर आपको बताया जाएगा।`,
    },
  },

  // Everyday spoken Telugu, not a word-for-word translation
  te: {
    in: (v) =>
      n(v.mins) === 1
        ? "ఒక్క నిమిషంలో"
        : `ఇంకో ${v.say ? teNumber(n(v.mins)) : n(v.mins)} నిమిషాల్లో`,
    at: (v) => (v.say ? "మీ స్టాప్" : `${bare(v.stop)} స్టాప్`),
    from: (v) => `${bare(v.prev)} స్టాప్`,
    TRIP_STARTED: {
      title: () => "స్కూల్ బస్సు బయలుదేరింది",
      message: (v) =>
        (v.session === "DROP"
          ? `స్కూల్ బస్సు${no(v)} స్కూల్ నుంచి బయలుదేరింది.`
          : `స్కూల్ బస్సు${no(v)} పిల్లల్ని ఎక్కించుకోవడానికి బయలుదేరింది.`) +
        (v.mins != null ? ` ${T.te.in(v)} ${T.te.at(v)}‌కి వస్తుంది.` : ""),
    },
    STOP_DEPARTED: {
      title: (v) => `బస్సు ${T.te.from(v)} దాటింది`,
      message: (v) =>
        `బస్సు ${T.te.from(v)} దాటింది.` +
        (v.mins != null ? ` ${T.te.in(v)} ${T.te.at(v)}‌కి వస్తుంది.` : ""),
    },
    NEXT_ARRIVED: {
      title: () => "తర్వాతి స్టాప్ మీదే",
      message: (v) =>
        `బస్సు ${T.te.from(v)}‌కి వచ్చింది. తర్వాతి స్టాప్ మీదే. దయచేసి ${T.te.at(v)} దగ్గర రెడీగా ఉండండి.`,
    },
    NEXT_LEFT: {
      title: () => "తర్వాతి స్టాప్ మీదే",
      message: (v) =>
        `బస్సు ${T.te.from(v)} దాటింది. తర్వాతి స్టాప్ మీదే.${v.mins != null ? ` ${T.te.in(v)} వస్తుంది.` : ""} దయచేసి ${T.te.at(v)} దగ్గర రెడీగా ఉండండి.`,
    },
    APPROACHING: {
      title: (v) => `బస్సు ${v.threshold} నిమిషాల్లో వస్తుంది`,
      message: (v) => `స్కూల్ బస్సు ${T.te.in(v)} ${T.te.at(v)}‌కి వస్తుంది.`,
    },
    ARRIVED: {
      title: () => "బస్సు మీ స్టాప్‌కి వచ్చింది",
      message: (v) =>
        `స్కూల్ బస్సు ${T.te.at(v)}‌కి వచ్చింది. ${v.session === "DROP" ? "దయచేసి మీ పిల్లల్ని తీసుకెళ్ళండి." : "దయచేసి మీ పిల్లల్ని బస్సు ఎక్కించండి."}`,
    },
    STUDENT_BOARDED: {
      title: (v) => `${v.student} బస్సు ఎక్కారు`,
      message: (v) =>
        v.say
          ? `${v.student} స్కూల్ బస్సు ఎక్కారు.`
          : `${v.student} ${T.te.at(v)}‌లో స్కూల్ బస్సు${no(v)} ఎక్కారు. సమయం ${v.time}.`,
    },
    STUDENT_DROPPED: {
      title: (v) => `${v.student} బస్సు దిగారు`,
      message: (v) =>
        v.say
          ? `${v.student} స్కూల్ బస్సు దిగారు.`
          : `${v.student} ${T.te.at(v)}‌లో స్కూల్ బస్సు${no(v)} దిగారు. సమయం ${v.time}.`,
    },
    STUDENT_ABSENT: {
      title: (v) => `${v.student} బస్సులో లేరు`,
      message: (v) =>
        v.session === "DROP"
          ? `ఈ సాయంత్రం ${v.student} స్కూల్ బస్సులో${no(v)} లేరని డ్రైవర్ చెప్పారు.`
          : `ఈ ఉదయం ${v.student} స్కూల్ బస్సు${no(v)} ఎక్కలేదని డ్రైవర్ చెప్పారు.`,
    },
    BUS_LATE: {
      title: () => "స్కూల్ బస్సు ఆలస్యంగా వస్తుంది",
      message: (v) =>
        `${
          {
            TRAFFIC: "ట్రాఫిక్ వల్ల స్కూల్ బస్సు ఆలస్యంగా వస్తుంది.",
            BREAKDOWN: "స్కూల్ బస్సు రిపేర్ అయింది, అందుకే ఆలస్యం అవుతుంది.",
            ROAD: "రోడ్డు మూసేయడం వల్ల స్కూల్ బస్సు ఆలస్యంగా వస్తుంది.",
            WEATHER: "వర్షం వల్ల స్కూల్ బస్సు ఆలస్యంగా వస్తుంది.",
          }[v.reason] || "స్కూల్ బస్సు ఆలస్యంగా వస్తుంది."
        }${v.late ? ` దాదాపు ${v.say ? teNumber(n(v.late)) : n(v.late)} నిమిషాలు ఆలస్యం కావచ్చు.` : ""}`,
    },
    TEST: {
      title: () => "టెస్ట్ బస్ అలర్ట్",
      message: (v) =>
        v.mins != null
          ? `ఇది టెస్ట్ అలర్ట్. స్కూల్ బస్సు ${T.te.in(v)} ${T.te.at(v)}‌కి వస్తుంది.`
          : `ఇది టెస్ట్ అలర్ట్. బస్ అలర్ట్‌లు బాగా పనిచేస్తున్నాయి. బస్సు బయలుదేరినప్పుడు, ${T.te.at(v)} దగ్గరికి వచ్చినప్పుడు మీకు చెప్తాం.`,
    },
  },
};

// Punctuation that a voice reads badly, and the gap a left-out word leaves
const forEar = (text) =>
  text.replace(/\s*—\s*/g, ", ").replace(/\s+([.,।])/g, "$1").replace(/\s{2,}/g, " ").trim();

/**
 * @param key   TRIP_STARTED | STOP_DEPARTED | NEXT_ARRIVED | NEXT_LEFT | APPROACHING | ARRIVED
 *              STUDENT_BOARDED | STUDENT_DROPPED | STUDENT_ABSENT | BUS_LATE | TEST
 * @param lang  en | hi | te
 * @param vars  { bus, stop, prev, mins, session, threshold, student, time, reason, late }
 * @returns { title, message, messageEn, lang, speech: [{ lang, text }] }
 */
export function alertText(key, lang, vars) {
  const l = ALERT_LANGUAGES.includes(lang) ? lang : DEFAULT_ALERT_LANG;
  const say = { ...vars, bus: "", say: true };
  return {
    lang: l,
    title: T[l][key].title(vars),
    message: T[l][key].message(vars),
    messageEn: T.en[key].message(vars), // fallback for phones without a Hindi/Telugu voice
    // Always English, then the language the parent chose
    speech: [...new Set(["en", l])].map((x) => ({ lang: x, text: forEar(T[x][key].message(say)) })),
  };
}
