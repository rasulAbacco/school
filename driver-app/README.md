# School Bus Driver app

One Android app for the drivers of all schools. A driver logs in, presses
**Start trip**, and the phone sends the bus location to the ERP until **End trip**.
Admins and Bus Heads use the ERP; they cannot log in here.

## 1. Put the server update live (do this first)

Try it on a copy of the database before the live one.

1. Take a database backup.
2. Add the new tables. This only adds; it does not change existing records, and
   every bus stays on its hardware GPS device:
   ```bash
   cd server && psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/driver_gps_release_1.sql
   ```
   Then the tables for students on the bus and SOS (if release 1 is already
   live, run only this one):
   ```bash
   cd server && psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/driver_app_release_2.sql
   ```
   Then the tables for "Bus is late" and "Not coming today" (if releases 1 and 2
   are already live, run only this one):
   ```bash
   cd server && psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/driver_app_release_3.sql
   ```
   Then the tables for KM readings, fuel, weekly checks and expenses (if releases
   1 to 3 are already live, this is the only one needed):
   ```bash
   cd server && psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/driver_app_release_4.sql
   ```
3. Add `https://localhost` to `CLIENT_ORIGIN` in the server's `.env` (the Android
   app's address), unless it is already there.
4. Deploy the new server code, run `npx prisma generate` and restart.
5. Deploy the new ERP website (`client`).

The SQL must run **before** the new server code starts.

Going back: deploy the old server and website again. The new tables can stay.

### Server settings (all optional)

| Setting | Default | Meaning |
|---|---|---|
| `DRIVER_MAX_ACCURACY_M` | 100 | Less accurate points are stored but not shown |
| `DRIVER_LIVE_MAX_AGE_SEC` | 60 | Older points are stored as history only |
| `DRIVER_STALE_SEC` | 60 | After this long without a point, the bus is shown as offline |
| `DRIVER_TRIP_ABANDONED_MIN` | 60 | Another driver may take over a bus after this long without a point |
| `DRIVER_AUTO_END_MIN` | 10 | A trip is ended by the server when the bus has stood at the school this long after the last stop |
| `DRIVER_TRIP_SILENT_MIN` | 180 | A trip is ended by the server after this long without a point |

`DRIVER_ALLOW_MOCK` is for tests only. Never set it on the live server.

## 2. Set the school location (once per school)

ERP → Vehicle Tracking → **Route Stops** → School location → Set. Search the
place, paste a Google Maps link, or tap the map. Without it the map cannot show
the way from and to the school. Stops get their place in the same way: Transport →
Stops.

## 3. Create a driver (Super Admin or Admin)

1. ERP → Vehicle Tracking → **Drivers** → Add driver: name, mobile number,
   password, bus.
2. Give the driver the number and password. The phone is registered by itself at
   login. One driver can use one phone: a new login logs the old phone out.
3. ERP → **GPS Source** → choose **Driver's phone** for that bus.

Bus Heads find both under **GPS & Drivers**. They can switch the source, see the
drivers and end a forgotten trip, but not create drivers or change passwords.

## 4. Build the APK

Needs Node 22+, Android Studio (its Java 21) and the Android SDK.

```bash
cd driver-app && npm ci && cp .env.example .env
```

Write the server address in `.env`, for example `VITE_API_URL=https://api.your-school.com`.

If Gradle cannot find Java or the SDK (macOS):

```bash
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ANDROID_HOME="$HOME/Library/Android/sdk"
```

**Test APK:** `npm run apk:debug`

**Release APK**

1. Create the signing key once:
   ```bash
   keytool -genkeypair -v -keystore android/bus-driver.jks -alias busdriver -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Create `android/keystore.properties`:
   ```
   storeFile=bus-driver.jks
   storePassword=...
   keyAlias=busdriver
   keyPassword=...
   ```
3. `npm run apk:release`

Keep the key and its passwords in a safe place outside the project. Without them
you cannot update the installed app. Git ignores both files.

For each new version, raise `version` in `package.json` first.

## 5. Install on a driver's phone

1. Send the APK, open it and allow the installation.
2. Log in, tap **Allow**, choose **Precise** and **While using the app**.
3. Xiaomi, Vivo, Oppo, Realme, Samsung: Profile → **Open phone settings** →
   Battery → **No restrictions**. Without this, these phones may stop the app
   when the screen is locked.
4. Profile → choose English, Hindi or Telugu. If the app says the voice is
   missing, tap **Download voice** (free, from Google).

## 6. Tests

```bash
cd driver-app && npm test
```

```bash
cd server && TEST_DATABASE_URL=postgresql://... npm test
```

The server tests write to the database. Use an empty throwaway database, never
the live one.

## 7. Known limits

- Every trip is a round: school → stops → school. This needs the school's map
  position (`School.latitude/longitude`, or `SCHOOL_LOCATIONS` /
  `DEFAULT_SCHOOL_LOCATION` in the server's `.env`). Without it the trip has only
  its stops, and stops passed on the empty way out can be counted as pickups.
- If the bus leaves out the first stop, the next stop (when nearer to the school)
  counts only when the bus reaches the one after it.
- SOS reaches staff who have the ERP open in a browser (Super Admin, Admin, Bus
  Head). It sends no SMS or call to the school. The driver can call 112 or the
  school from the same screen; the school's number comes from its ERP profile.
- Parents are told about a marked student about 5 seconds after the tap. Wrong
  taps can be corrected later too; the parent then gets a second message.
- Student names are on the phone only while the trip runs.
- Tested on an Android 16 emulator only. Real phones are still to be tested.
- A trip can only be started with internet. After that, losing it is fine.
- If the app was swiped away and the school ends the trip, the phone keeps its
  "trip is running" notification until the driver opens the app. The server
  refuses those locations.
- "Force stop" in the phone settings, or switching the phone off, stops tracking
  until the app is opened again.
- Locations recorded without internet are uploaded while the app is open. If it
  was swiped away, they wait until it is opened again.
- Texts: `src/lib/strings.js` (English), `src/lib/lang/hi.js`, `src/lib/lang/te.js`.
  Stop names are spoken and shown as they are written in the ERP.
- The quality of the Hindi and Telugu voice is that of the phone's Google voices.
- `BusSpeaker.java` and `BusVoicePlugin.java` are the same files as in the school
  app (`client/android`). Change both.
- The road lines come from free OpenStreetMap services (OSRM, Valhalla). If they do
  not answer, the map shows straight lines until they do.
- No iPhone version yet.

## 8. Launch checklist

- [ ] GitHub repository is private, the database backup is removed from its
      history, and the passwords in it are changed
- [ ] SQL tested on a copy of the database
- [ ] SQL run on the live database, then server and website deployed
- [ ] A bus with hardware GPS still moves on the map
- [ ] One driver and one trial bus created, bus switched to Driver's phone
- [ ] Real phone, one full trip: screen locked at least 30 minutes
- [ ] Real phone: part of the route without network, all locations arrive later
- [ ] Parent, Admin, Bus Head and Super Admin see the bus moving
- [ ] Trip ended: the bus is shown as offline after about a minute
- [ ] Switched back to the hardware device and it works
- [ ] SOS pressed on a real phone: the ERP rings, the driver sees "seen"
- [ ] A student marked: the parent gets the message
- [ ] School location set for every school
- [ ] "Bus is late" pressed on a real phone: the parents get the message
- [ ] Voice heard on a real phone in the driver's language
- [ ] Battery use over one full trip is acceptable
- [ ] Signing key stored safely
