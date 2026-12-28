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

// The helper: stdout = the caller, stdin = us (PCM16 mono 16 kHz). Only during a call.
export async function sound() {
  await adb('get-state'); // picks the serial
  return spawn('adb', ['-s', serial, 'shell', '-T',
    'CLASSPATH=/data/local/tmp/phoneaudio.jar app_process / PhoneAudio']);
}

export async function until(states, seconds = 60) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end;) {
    const now = await call();
    if (states.includes(now.state)) return now;
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error(`the call never became ${states.join(' or ')}`);
}
