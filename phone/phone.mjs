// The phone, over adb: call control and the call's sound. No reasoning here.
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const SERIAL = process.env.PHONE_SERIAL;

// The first real device; a leftover "emulator-5554 offline" must not get in the way.
let serial = SERIAL;
async function adb(...args) {
  if (!serial) {
    const { stdout } = await run('adb', ['devices']);
    serial = stdout.match(/^(?!emulator-)(\S+)\tdevice$/m)?.[1];
    if (!serial) throw new Error('no phone on adb (is USB debugging allowed?)');
  }
  return (await run('adb', ['-s', serial, ...args], { maxBuffer: 8 << 20 })).stdout;
}

// What the phone is, for AI Rep's Phone line page: { device: 'samsung SM-A075F', android: '16' }
export async function about() {
  const prop = async name => (await adb('shell', 'getprop', name)).trim();
  return { device: `${await prop('ro.product.manufacturer')} ${await prop('ro.product.model')}`, android: await prop('ro.build.version.release') };
}

// { state: 'idle' | 'ringing' | 'dialing' | 'active', number }
export async function call() {
  const dump = await adb('shell', 'dumpsys telephony.registry');
  const has = re => re.test(dump);
  const number = dump.match(/mCallIncomingNumber=(\+?\d+)/)?.[1] || '';
  if (has(/mCallState=1\b/)) return { state: 'ringing', number };
  if (has(/Foreground call state: 1\b/)) return { state: 'active', number };
  if (has(/mCallState=2\b/)) return { state: 'dialing', number };
  return { state: 'idle', number: '' };
}

export const dial = number => {
  if (!/^\+?\d{3,15}$/.test(number)) throw new Error('not a phone number: ' + number);
  return adb('shell', `am start -a android.intent.action.CALL -d tel:${number}`);
};
// The first press can land before the phone is ready to take it (seen on the Galaxy A07: it cost 16 s).
// Press only while it still rings: the same key on an idle phone opens the dialer.
export async function answer(tries = 8) {
  for (let i = 0; i < tries; i++) {
    if ((await call()).state !== 'ringing') return;
    await adb('shell', 'input keyevent KEYCODE_CALL');
    await new Promise(r => setTimeout(r, 700));
  }
}
export const hangup = () => adb('shell', 'input keyevent KEYCODE_ENDCALL');

// The helper: stdout = the caller, stdin = us (PCM16 mono 16 kHz). Only during a call. kind: 'voip' for an app's own call.
// early: started while the phone still rings. It loads, then waits for one byte on stdin and opens the sound at once: that saves a second at pickup.
export async function sound(kind = '', early = false) {
  await adb('get-state'); // picks the serial
  return spawn('adb', ['-s', serial, 'shell', '-T',
    `CLASSPATH=/data/local/tmp/phoneaudio.jar app_process / PhoneAudio ${kind} ${early ? 'wait' : ''}`.trim()]);
}

// The same phone calling through WhatsApp, over its internet: for a number the SIM may not call. WhatsApp must be signed in on it.
// It has no command for a call, so its own button is pressed. ponytail: finds the buttons by their English names; add names for a phone in another language.
const wait = ms => new Promise(r => setTimeout(r, ms));
async function press(name, tries = 1) {
  for (let i = 0; i < tries; i++, await wait(500)) {
    await adb('shell', 'uiautomator dump /sdcard/window_dump.xml').catch(() => {});
    const xml = await adb('exec-out', 'cat', '/sdcard/window_dump.xml').catch(() => '');
    const node = (xml.match(/<node [^>]*>/g) || []).find(n => name.test(n.match(/ content-desc="([^"]*)"/)?.[1] || '') || name.test(n.match(/ text="([^"]*)"/)?.[1] || ''));
    const at = node?.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)?.slice(1).map(Number);
    if (at) { await adb('shell', `input tap ${(at[0] + at[2]) >> 1} ${(at[1] + at[3]) >> 1}`); return true; }
  }
  return false;
}
export const whatsapp = {
  kind: 'voip $(pm list packages -U com.whatsapp | sed -n "s/^package:com.whatsapp uid://p")',
  // Android keeps the state of an app's call too: DIALING until they pick up, then ACTIVE
  async call() {
    const dump = await adb('shell', 'dumpsys telecom');
    const live = dump.slice(dump.indexOf('mCalls:'), dump.indexOf('mCallAudioManager:')).match(/\[Call id=[^\]]*com\.whatsapp[^\]]*/)?.[0] || '';
    const state = live.match(/state=(\w+)/)?.[1] || '';
    return { state: state === 'ACTIVE' ? 'active' : !state || /DISCONNECT/.test(state) ? 'idle' : 'dialing', raw: state, number: '' };
  },
  async dial(number) {
    const digits = number.replace(/\D/g, '');
    if (!/^\d{8,15}$/.test(digits)) throw new Error('not a phone number: ' + number);
    await adb('shell', 'input keyevent KEYCODE_WAKEUP');
    await adb('shell', `am start -a android.intent.action.VIEW -d https://wa.me/${digits} com.whatsapp`);
    if (!await press(/^Voice call$/, 12)) throw new Error('WhatsApp has no call button for this number. Is the number on WhatsApp?');
    await press(/^Call$/, 4); // "Start voice call?", asked for a number that is not a contact
  },
  async hangup() {
    if (await press(/^(End call|Leave call|Hang up|End)$/i, 2)) { await wait(1000); if ((await this.call()).state === 'idle') return; }
    await adb('shell', 'am force-stop com.whatsapp'); // its button was not there to press: this always ends the call
  },
};

export async function until(states, seconds = 60) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end;) {
    const now = await call();
    if (states.includes(now.state)) return now;
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error(`the call never became ${states.join(' or ')}`);
}
