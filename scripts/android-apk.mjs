import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdtempSync, mkdirSync, readdirSync, realpathSync, renameSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../', import.meta.url));
const sdk = process.env.ANDROID_HOME ?? join(homedir(), 'Library', 'Android', 'sdk');
const signer = join(sdk, 'build-tools', '37.0.0', 'apksigner');
const keystore = join(project, '.izlek-signing', 'izlek.p12');
const password = join(project, '.izlek-signing', 'password');

if (![signer, keystore, password].every(existsSync)) {
  throw new Error('Android Build Tools 37.0.0 ve .izlek-signing içindeki İzlek imza dosyaları gerekli.');
}

const java = process.env.JAVA_HOME ?? '/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home';
const env = { ...process.env, ANDROID_HOME: sdk, EXPO_NO_TELEMETRY: '1' };
if (existsSync(join(java, 'bin', 'java'))) env.JAVA_HOME = java;
if (process.platform === 'darwin') env.LC_ALL = 'en_US.UTF-8';

function run(command, args, cwd = project) {
  const result = spawnSync(command, args, { cwd, env, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} başarısız oldu (${result.status ?? result.signal}).`);
}

// A short ASCII path avoids Kotlin and NDK path handling errors after the macOS folder rename.
const staging = realpathSync(mkdtempSync(join(process.platform === 'darwin' ? '/private/tmp' : tmpdir(), 'izlek-android-')));
try {
  const inputs = ['app', 'src', 'assets', 'android', 'node_modules', 'app.json', 'package.json', 'package-lock.json', 'tsconfig.json'];
  if (process.platform === 'darwin') run('/bin/cp', ['-cR', ...inputs, staging]);
  else for (const input of inputs) cpSync(join(project, input), join(staging, input), { recursive: true, verbatimSymlinks: true });

  const android = join(staging, 'android');
  const modules = join(staging, 'node_modules');
  const expoPlugin = join(modules, 'expo-modules-autolinking', 'android', 'expo-gradle-plugin');
  const rnPlugin = join(modules, '@react-native', 'gradle-plugin');
  const directories = path => readdirSync(path, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !entry.name.startsWith('.'))
    .map(entry => join(path, entry.name));
  const packages = directories(modules).flatMap(dir => basename(dir).startsWith('@') ? directories(dir) : [dir]);
  const generated = [android, join(android, 'app'), ...packages.map(dir => join(dir, 'android')),
    ...directories(expoPlugin), ...directories(rnPlugin)];
  for (const dir of generated) {
    if (!existsSync(dir) || !realpathSync(dir).startsWith(staging + sep)) continue;
    for (const name of ['build', '.cxx', '.gradle', '.kotlin']) rmSync(join(dir, name), { recursive: true, force: true });
  }

  run('./gradlew', [':app:assembleRelease', '-PreactNativeArchitectures=arm64-v8a', '--max-workers=3',
    '-Dorg.gradle.jvmargs=-Xmx3072m -XX:MaxMetaspaceSize=512m'], android);

  const unsigned = join(android, 'app/build/outputs/apk/release/app-release-unsigned.apk');
  const signed = join(staging, 'izlek.apk');
  run(signer, ['sign', '--ks', keystore, '--ks-key-alias', 'izlek', '--ks-pass', `file:${password}`,
    '--v4-signing-enabled', 'false', '--out', signed, unsigned]);
  run(signer, ['verify', signed]);

  const output = join(project, 'output', 'apk');
  mkdirSync(output, { recursive: true });
  const temporary = join(output, `.izlek-${process.pid}.apk`);
  try {
    copyFileSync(signed, temporary);
    renameSync(temporary, join(output, 'izlek.apk'));
  } finally {
    rmSync(temporary, { force: true });
  }
  process.stdout.write(`${join(output, 'izlek.apk')}\n`);
} finally {
  rmSync(staging, { recursive: true, force: true });
}
