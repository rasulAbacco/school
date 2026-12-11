// Every text the driver sees. To add a language: copy lang/hi.js, translate the
// values and add it to LANGS and LANG_NAMES. No Capacitor imports: tested with Node.
import { useSyncExternalStore } from "react";
import hi from "./lang/hi.js";
import te from "./lang/te.js";

const en = {
  appName: "School Bus Driver",
  // login
  loginTitle: "Driver login",
  loginHint: "Use the mobile number and password given by your school.",
  mobile: "Mobile number",
  password: "Password",
  show: "Show",
  hide: "Hide",
  login: "Log in",
  loggingIn: "Logging in…",
  mobileInvalid: "Enter your 10-digit mobile number.",
  passwordMissing: "Enter your password.",
  sessionEnded: "You were logged out. Your account was used on another phone, or your school changed it. Please log in again.",
  // permissions
  permTitle: "Allow location",
  permIntro: "Parents and the school see where the bus is while you drive.",
  permWhenTitle: "Only during a trip",
  permWhen: "Your location is shared only after you press Start trip, and stops when you press End trip.",
  permLocTitle: "Location",
  permLoc: "Choose “Precise” and “While using the app”.",
  permNotiTitle: "Notification",
  permNoti: "Shows that a trip is running, also when the screen is locked.",
  permAllow: "Allow",
  permDenied: "Location is blocked. Open the phone settings, tap Permissions, then Location, and choose “Allow only while using the app” with “Use precise location” on.",
  permSettings: "Open phone settings",
  permCheck: "I have allowed it",
  permBattery: "On Xiaomi, Vivo, Oppo, Realme and Samsung phones, also set Battery to “No restrictions” for this app. Otherwise the phone may stop it when the screen is locked.",
  // home
  hello: "Hello, {name}",
  yourBus: "Your bus",
  route: "Route",
  from: "From",
  to: "To",
  first_PICKUP: "First pickup",
  last_PICKUP: "Last pickup",
  first_DROP: "First drop",
  last_DROP: "Last drop",
  only_PICKUP: "Pickup",
  only_DROP: "Drop",
  noBus: "No bus is assigned to you yet. Please contact your school.",
  noRoute: "No route is linked to this bus. You can still start a trip.",
  hardwareNote: "Your school still uses the GPS device in this bus on the map. Your trip is recorded too.",
  session: "Which trip?",
  PICKUP: "Morning pickup",
  DROP: "Evening drop",
  startTrip: "Start trip",
  starting: "Starting…",
  continueTrip: "Continue trip",
  tripRunning: "Your trip is still running.",
  locationReady: "Location allowed",
  locationOff: "Location is turned off on this phone",
  locationDenied: "Location not allowed",
  gpsReady: "GPS is on",
  online: "Internet connected",
  offline: "No internet",
  fix: "Fix",
  refresh: "Refresh",
  loading: "Loading…",
  waitingUpload: "{n} saved locations are waiting for internet",
  // trip
  tripOn: "Trip running",
  started: "Started",
  duration: "Duration",
  gps: "GPS",
  gpsGood: "Good signal",
  gpsWeak: "Weak signal",
  gpsSearching: "Searching for GPS",
  accuracy: "Accuracy",
  internet: "Internet",
  connected: "Connected",
  notConnected: "Not connected",
  lastSent: "Last sent",
  notYet: "Not yet",
  battery: "Phone battery",
  charging: "charging",
  savedOffline: "Saved on phone",
  allSent: "All sent",
  nWaiting: "{n} waiting",
  offlineNote: "No internet. Keep driving: your locations are saved and sent when the internet is back.",
  gpsNote: "No GPS for a while. Check that Location is turned on and the phone can see the sky.",
  stuckNote: "Internet is connected, but the school server is not receiving your location. It will keep trying.",
  mockNote: "A fake location app is active on this phone. Turn it off, otherwise the bus is not shown on the map.",
  lockNote: "You can lock the screen. The trip keeps running.",
  mapLabel: "Map with the bus and its stops",
  mapFailed: "This phone cannot show the map. The trip is recorded as usual.",
  recentre: "Back to bus",
  wholeRoute: "Show the whole route",
  nextStop: "Next stop",
  atStop: "At stop",
  stopOf: "Stop {n} of {total}",
  toSchool_PICKUP: "Pickups done · Go to school",
  toSchool_DROP: "Drops done · Back to school",
  atSchool: "At school · You can end the trip",
  metresAway: "{n} m away",
  kmAway: "{n} km away",
  allStopsDone: "All stops reached",
  noStops: "This route has no stops with a map location",
  stopsLoading: "Loading stops…",
  stopsFailed: "Stops could not be loaded. It will keep trying.",
  kmh: "km/h",
  min: "{n} min",
  hourMin: "{h} h {n} min",
  // students
  students: "Students",
  studentsLeft: "{n} to mark",
  studentsAtStop: "{n} at this stop",
  studentsDone: "All marked",
  marksNote: "Parents get a message 5 seconds after you tap.",
  marksOffline: "No internet. Keep marking: parents are told when it is back.",
  noStudents: "No students are assigned to this route.",
  thisStop: "This stop",
  waiting: "Waiting for internet",
  BOARDED: "Boarded",
  DROPPED: "Got off",
  ABSENT_PICKUP: "Absent",
  ABSENT_DROP: "Not on bus",
  all_BOARDED: "All boarded",
  all_DROPPED: "All got off",
  unmarked: "Students not marked yet: {n}. Check that no child is still on the bus.",
  checkStudents: "Check students",
  noChild: "Check that no child is still on the bus.",
  notComing: "Not coming today (told by parent)",
  nNotComing: "Not coming today: {n}",
  // bus is late
  late: "Bus is late",
  lateQuestion: "Why is the bus late?",
  lateExplain: "Parents who are still waiting get a message.",
  late_TRAFFIC: "Traffic jam",
  late_BREAKDOWN: "Breakdown",
  late_ROAD: "Road closed",
  late_WEATHER: "Heavy rain",
  late_OTHER: "Other reason",
  lateHow: "How late?",
  lateUnknown: "Not sure",
  lateSend: "Tell parents",
  lateSent: "Parents were told: {reason}, {when}",
  lateWaiting: "No internet. Parents are told as soon as it is back.",
  lateFailed: "The message could not be sent. Call your school.",
  finishNote: "The trip is finished. Press End trip. Otherwise it ends by itself in a few minutes.",
  // voice and language
  voice: "Voice",
  voiceHint: "Says the name of the next stop",
  on: "On",
  off: "Off",
  voiceMissing: "This voice is not on your phone yet.",
  voiceGet: "Download the voice (free)",
  language: "Language",
  say_test: "Voice is on.",
  say_next: "Next stop, {stop}.",
  say_at: "{stop}. You have arrived.",
  say_school_PICKUP: "All stops are done. Now go to school.",
  say_school_DROP: "All stops are done. Now go back to school.",
  say_finished: "You are at school. Check that no child is on the bus, then end the trip.",
  say_done: "All stops are done.",
  say_remind: "Your trip is still running. Please end the trip.",
  // sos
  sos: "SOS",
  sosQuestion: "Do you need help?",
  sosExplain: "Your school gets an alert with your name, bus and location.",
  sosSend: "Send SOS",
  sosTitle: "SOS",
  sosSending: "Not sent yet. Trying again and again. Do not wait: call for help.",
  sosFailed: "The SOS could not be sent because this trip has ended. Call for help.",
  sosSent: "Sent to the school. Nobody has opened it yet. If it is urgent, call.",
  sosSeen: "Your school has seen the SOS.",
  sosResolved: "Your school has closed this SOS.",
  sosCancel: "Cancel SOS, I am safe",
  sosCancelFailed: "Not cancelled: no internet. Try again, or call your school.",
  call112: "Call 112 (emergency)",
  callSchool: "Call the school",
  sosBarSending: "SOS not sent yet",
  sosBarSent: "SOS sent",
  sosBarSeen: "SOS seen by the school",
  sosBarResolved: "SOS closed by the school",
  details: "Details",
  close: "Close",
  endTrip: "End trip",
  endQuestion: "End this trip?",
  endExplain: "Parents will no longer see the bus moving.",
  endYes: "Yes, end trip",
  keepDriving: "Keep driving",
  ending: "Ending…",
  tripEnded: "Trip ended.",
  tripEndedOffline: "Trip ended. It will be reported when the internet is back.",
  tripClosedBySchool: "This trip was ended: by itself or by the school.",
  notiTitle: "Bus trip is running",
  notiText: "Sharing the location of {bus}. Open the app to end the trip.",
  // profile
  profile: "Profile",
  back: "Back",
  name: "Name",
  school: "School",
  bus: "Bus",
  phoneModel: "This phone",
  appVersion: "App version",
  logout: "Log out",
  logoutQuestion: "Log out from this phone?",
  logoutUnsent: "{n} saved locations are not sent yet and will be lost. Connect to the internet first to keep them.",
  logoutTrip: "End the trip before logging out.",
  cancel: "Cancel",
  // errors
  errOffline: "No internet. Check your connection and try again.",
  errServer: "The school server has a problem. Try again in a minute.",
  errStart: "Could not start the GPS. Please try again.",
  webOnly: "Preview only: the location is shared from the Android app, not from a browser.",
  crashed: "Something went wrong on this screen. Your trip is still running.",
  openAgain: "Open again",
  now: "just now",
  secAgo: "{n} sec ago",
  minAgo: "{n} min ago",
};

export const LANGS = { en, hi, te };
export const LANG_NAMES = { en: "English", hi: "हिन्दी", te: "తెలుగు" };

let code = "en";
let keep = () => {};
const listeners = new Set();
export const getLang = () => code;
export const setLang = (next) => {
  code = LANGS[next] ? next : "en";
  if (typeof document !== "undefined") document.documentElement.lang = code;
  listeners.forEach((fn) => fn());
  keep(code);
};
export const useLang = () =>
  useSyncExternalStore((fn) => (listeners.add(fn), () => listeners.delete(fn)), getLang);
/** At start: the saved choice, else the language of the phone */
export function initLang(saved, save) {
  setLang(saved || (typeof navigator === "undefined" ? "en" : navigator.language?.slice(0, 2)));
  keep = save;
}

// Answers of the server are English: the ones a driver can meet, by their text
const SERVER = {
  "Wrong mobile number or password": ["मोबाइल नंबर या पासवर्ड गलत है।", "మొబైల్ నంబర్ లేదా పాస్‌వర్డ్ తప్పు."],
  "Too many wrong attempts. Try again in 15 minutes": ["बहुत बार गलत डाला गया। 15 मिनट बाद कोशिश करें।", "చాలాసార్లు తప్పుగా ఇచ్చారు. 15 నిమిషాల తర్వాత ప్రయత్నించండి."],
  "Your account is inactive. Contact your school": ["आपका खाता बंद है। स्कूल से बात करें।", "మీ అకౌంట్ ఆపేశారు. స్కూల్ వాళ్ళతో మాట్లాడండి."],
  "No active bus is assigned to you. Contact your school": ["आपको कोई चालू बस नहीं दी गई है। स्कूल से बात करें।", "మీకు బస్సు ఇవ్వలేదు. స్కూల్ వాళ్ళతో మాట్లాడండి."],
  "A trip is already running on this bus": ["इस बस की एक ट्रिप पहले से चल रही है।", "ఈ బస్సు ట్రిప్ ఇప్పటికే నడుస్తోంది."],
  "End the trip before logging out": [hi.logoutTrip, te.logoutTrip],
  "Server busy, try again": [hi.errServer, te.errServer],
};
export const fromServer = (text) => SERVER[text]?.[["hi", "te"].indexOf(code)] ?? text;

export const t = (key, values) =>
  (LANGS[code][key] ?? en[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => values?.[k] ?? "");

export const ago = (ms) => {
  if (!ms) return t("notYet");
  const sec = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (sec < 10) return t("now");
  return sec < 60 ? t("secAgo", { n: sec }) : t("minAgo", { n: Math.round(sec / 60) });
};
