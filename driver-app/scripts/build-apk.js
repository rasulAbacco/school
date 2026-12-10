// npm run apk:debug    → test build, also accepts an http address (ALLOW_HTTP=1)
// npm run apk:release  → signed build for drivers (needs android/keystore.properties)
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const android = path.join(root, "android");
const type = process.argv[2] === "release" ? "release" : "debug";
const win = process.platform === "win32";
const run = (cmd, args, cwd = root) =>
  execFileSync(cmd, args, { cwd, stdio: "inherit", shell: win });

if (type === "release" && !existsSync(path.join(android, "keystore.properties"))) {
  console.error("Missing android/keystore.properties. See README.md → Release APK.");
  process.exit(1);
}
run(win ? "npx.cmd" : "npx", ["vite", "build"]);
run(win ? "npx.cmd" : "npx", ["cap", "sync", "android"]);
run(win ? "gradlew.bat" : "./gradlew", [type === "release" ? "assembleRelease" : "assembleDebug"], android);

const { version } = JSON.parse(readFileSync(path.join(root, "package.json")));
const out = path.join(root, `bus-driver-${version}-${type}.apk`);
copyFileSync(path.join(android, `app/build/outputs/apk/${type}/app-${type}.apk`), out);
console.log(`\nAPK ready: ${out}`);
