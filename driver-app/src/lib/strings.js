// Every text the driver sees. To add Hindi or Telugu later: copy `en`,
// translate the values, add it to LANGS and call setLang("hi").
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
  endTrip: "End trip",
  endQuestion: "End this trip?",
  endExplain: "Parents will no longer see the bus moving.",
  endYes: "Yes, end trip",
  keepDriving: "Keep driving",
  ending: "Ending…",
  tripEnded: "Trip ended.",
  tripEndedOffline: "Trip ended. It will be reported when the internet is back.",
  tripClosedBySchool: "This trip was ended by the school.",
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
  now: "just now",
  secAgo: "{n} sec ago",
  minAgo: "{n} min ago",
};

const LANGS = { en };
let current = en;
export const setLang = (code) => {
  current = LANGS[code] || en;
};

export const t = (key, values) =>
  (current[key] ?? en[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => values?.[k] ?? "");

export const ago = (ms) => {
  if (!ms) return t("notYet");
  const sec = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (sec < 10) return t("now");
  return sec < 60 ? t("secAgo", { n: sec }) : t("minAgo", { n: Math.round(sec / 60) });
};
