// Checks a phone for use as the line and puts the sound helper on it. Safe to run again.
//   npm run connect
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { existsSync } from 'node:fs';

const run = promisify(execFile);
const JAR = join(import.meta.dirname, 'helper/phoneaudio.jar');
const yes = t => console.log('  ✓ ' + t);
const no = (t, fix) => { console.log('  ✗ ' + t + (fix ? '\n    ' + fix : '')); process.exit(1); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function phones() {
  const { stdout } = await run('adb', ['devices']);
  return [...stdout.matchAll(/^(?!emulator-)(\S+)\t(\w+)$/gm)].map(m => ({ serial: m[1], state: m[2] }));
}

console.log('Checking the phone');
try { await run('adb', ['version']); yes('the phone tools (adb) are on this computer'); }
catch { no('the phone tools (adb) are missing', 'On a Mac: brew install android-platform-tools'); }

let [phone] = await phones();
if (!phone) no('no phone found on the cable',
  'Check that USB debugging is on, and that the cable carries data (try the one that came with the phone).');
if (phone.state === 'unauthorized') {
  console.log('  … look at the phone: tick "Always allow from this computer", then tap Allow');
  for (let i = 0; i < 60 && phone?.state !== 'device'; i++) { await sleep(1000); [phone] = await phones(); }
}
if (phone?.state !== 'device') no('the phone has not allowed this computer',
  'Unplug the cable, plug it in again, and tap Allow on the phone.');
const adb = (...a) => run('adb', ['-s', phone.serial, ...a]).then(r => r.stdout.trim());
yes('the phone allows this computer');

const [model, android, sdk, sim] = await Promise.all(['ro.product.model', 'ro.build.version.release',
  'ro.build.version.sdk', 'gsm.sim.state'].map(p => adb('shell', 'getprop', p)));
if (Number(sdk) < 33) no(`${model} runs Android ${android}`, 'The line needs Android 13 or newer.');
yes(`${model}, Android ${android}`);
if (!/READY|LOADED/.test(sim)) no('no working SIM card in the phone', 'Put in a SIM that can make calls.');
yes('the SIM card is ready');

await adb('push', JAR, '/data/local/tmp/phoneaudio.jar');
try {
  await adb('shell', 'CLASSPATH=/data/local/tmp/phoneaudio.jar app_process / PhoneAudio check');
  yes('this phone lets us hear and speak in a call');
} catch {
  no('this phone does not open call sound to us', 'Its maker blocks it. Another phone model is needed.');
}
console.log('\nThe phone is ready to be your line.' + (existsSync(join(import.meta.dirname, 'bridge.mjs')) ? '\nStart it with: node bridge.mjs' : ''));
