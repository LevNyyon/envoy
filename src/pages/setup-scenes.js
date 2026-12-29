// What the machine on the right of each Setup step acts out (src/lib/stage.js plays it): the same buttons and words as
// the real step, on a computer, and for the phone line on the computer and then on the phone.
// A scene is a list of moves. Change a step's buttons or words in setup.js and change them here too.
import { mini } from '../lib/stage.js';

const { page, field, btn, ok, say, square } = mini;
// a scene's screens are set as HTML: a name somebody typed (the assistant's, the office's) goes in escaped. Captions are plain text.
const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// done: the steps are behind them and the screens are the settings, where the button says Save
export const scenes = (biz, { operator = true, done = false } = {}) => {
  const rep = biz.rep_name || 'Avery', repH = h(rep), name = 'Bright Pipe Plumbing', office = h(biz.name || name);
  const dana = say('me', 'Northline support, this is Kim.'), hello = say('rep', `Hello, this is ${repH} calling for ${name}. The office internet is down.`);
  const tile = (title, does, button) => `<div style="border:1px solid #E7E5E4;border-radius:10px;background:#fff;padding:6px;min-width:0"><b>${title}</b><p class="l" style="margin:2px 0 0;font-size:8px;letter-spacing:.08em">${does}</p><p class="ld" style="margin:4px 0 0">Not connected</p>${button}</div>`;
  const small = (k, label, ghost) => btn(k, label, ghost).replace('class="b', 'style="padding:5px;font-size:9px;margin:6px 0 0;white-space:nowrap" class="b');
  const squareScreen = `<h5 style="text-align:center">Connect a phone</h5>${square()}<p style="text-align:center;margin:0"><span class="pill"><i></i>Waiting for the phone</span></p>`;
  return {
    office: [
      ['show', page('Who does Envoy call for?', field('name', 'Type the name of the office or business', '', 'Your office') + field('phone', 'Type the number they can call you back on', '', '+1 518 555 0142') + field('about', 'Write the numbers every line asks for', '', 'Account number, tax ID') + btn('go', done ? 'Save' : 'Continue')), 'Type the name of your office', 'pc'],
      ['type', 'name', name, 'Type the name of your office'],
      ['type', 'phone', '+1 518 555 0142', 'Type the number they can call you back on'],
      ['type', 'about', 'Tax ID: 14-0000000', 'Write the numbers every line asks for'],
      ['add', ok(`On a call: "This is ${repH}, calling for <b>${name}</b>."`), 'The page ticks each line by itself'],
      ['wait', 1800],
      ['click', 'go', done ? 'Press Save' : 'Press Continue'],
    ],
    email: (() => {
      const test = operator && !done, label = test ? 'Send a test email' : done ? 'Save' : 'Continue';
      const start = [['show', page('Where do the answers go?', field('em', 'Type the email address for the results', '', 'office@yourcompany.com') + btn('send', label)), 'Type the address the results go to', 'pc'],
        ['type', 'em', 'office@yourcompany.com', 'Type the address the results go to'], ['click', 'send', `Press ${label}`]];
      if (!test) return [...start, ['show', page('Where do the answers go?', ok('Saved. Results go to office@yourcompany.com.')), 'Saved'], ['wait', 2600]];
      return [...start,
        ['show', '<p class="l" style="margin-top:0">Your inbox</p><div class="mail" data-k="m"><b>Test: Envoy reports the calls of your office here</b>From Envoy · just now</div>', 'Look in that inbox. The email is there.'],
        ['click', 'm'], ['wait', 700],
        ['show', page('Where do the answers go?', ok('The test email was sent to office@yourcompany.com.') + btn('go', 'It arrived, continue')), 'Back here, press It arrived, continue'],
        ['click', 'go']];
    })(),
    errand: [
      ['show', page('The first errand', `<p class="l">Pick the kind of call closest to yours</p>${btn('k', 'Support line', true)}${btn('k2', 'A wrong charge', true)}${btn('k3', 'A late order', true)}`), 'Pick the kind of call closest to yours', 'pc'],
      ['click', 'k'],
      ['show', page('The first errand', field('org', 'Who to call', '', 'Northline Internet, support') + field('goal', 'What to get done', 'Get this fixed, or get a ticket number and a date.') + field('bring', 'Bring back', 'Ticket number') + btn('save', 'Save the errand')), 'It fills in a start. Now say who to call.'],
      ['type', 'org', 'Northline Internet, support', 'Type who to call'],
      ['say', 'Write everything they may ask for'],
      ['click', 'save', 'Press Save the errand'],
      ['show', page('Support call', `${btn('call', 'Call Northline Internet now')}<p class="l">Past calls</p><div data-k="chat"></div>`), 'The page of your errand opens'],
      ['say', 'Press Call when you want it made'],
      ['put', 'chat', dana + hello], ['say', `What was said and what ${rep} did stay here`],
      ['wait', 2600],
    ],
    // the way in: from no account at all to four ticks
    account: [
      ['url', 'platform.openai.com'],
      ['show', page('Create an account', field('em', 'Email address', '', 'you@yourcompany.com') + btn('go', 'Continue')), 'Make an account at OpenAI, or log in', 'pc'],
      ['type', 'em', 'office@yourcompany.com'], ['click', 'go'],
      ['show', page('Billing', `<p class="l">Credit balance</p><p class="big" style="margin:0">$0.00</p>${btn('pay', 'Add payment details')}`), 'Open Billing', 'pc'],
      ['click', 'pay', 'Press Add payment details'],
      ['show', page('Billing', field('n', 'Initial credit', '$5') + '<div class="ck on" data-k="auto"><i></i>Use auto-reload</div>' + btn('buy', 'Continue')), 'Buy credit: 5 dollars is the least'],
      ['say', 'Auto-reload is on at first. Your choice.'], ['wait', 900], ['click', 'buy'],
      ['show', page('API keys', btn('new', 'Create new secret key')), 'Open API keys', 'pc'],
      ['click', 'new', 'Press Create new secret key'],
      ['add', '<div class="in">sk-••••••••••••••4kQa</div>', 'Copy the key. It shows only once.'], ['wait', 1500],
      ['url', 'your Envoy'],
      ['show', page('Give it a voice and a brain', field('key', 'Paste the new key here', '', 'sk-...') + ['OpenAI knows the key', 'The account has credit', 'It can use the voice', 'It can use the brain'].map((t, i) => mini.check(`c${i}`, t)).join('') + btn('try', 'Try it and save')), 'Back here, paste it'],
      ['type', 'key', '••••••••••••••••', 'Paste the new key'],
      ['click', 'try', 'Press Try it and save'],
      ['on', 'c0', 'on'], ['wait', 350], ['on', 'c1', 'on'], ['wait', 350], ['on', 'c2', 'on'], ['wait', 350], ['on', 'c3', 'on'],
      ['say', 'Four ticks: it can talk'], ['wait', 2200],
    ],
    agent: [
      ['show', page(done ? 'The agent' : `Build ${repH}, your agent`, field('v', 'Pick its voice', '', 'meridian') + field('r', 'Write your own rules', '', 'Never agree to a new charge.') + btn('go', done ? 'Save' : 'Continue')), 'Pick its voice', 'pc'],
      ['type', 'v', h(biz.voice || 'meridian'), 'Pick its voice'],
      ['type', 'r', 'Never agree to a new charge.', 'Write your own rules'],
      ['show', page('The voice', `<div class="in" style="font:9.5px/1.5 ui-monospace,monospace;height:150px;overflow:hidden">You are ${repH}. You are on a phone call that you placed for ${office}, to [who is called].<br><br>WHY YOU CALL<br>[what to get done]<br><br>FROM THE OFFICE, ON EVERY CALL<br><b>Never agree to a new charge.</b></div>`), 'Your words are in its prompts'],
      ['wait', 2200],
      ['show', `<p class="l" style="margin-top:0">On a call</p>${say('me', 'I can add priority support for 20 dollars.')}`, 'On every call it keeps to them'],
      ['wait', 900], ['add', say('rep', 'No thanks, just the repair, please.')], ['wait', 2800],
    ],
    openai: [
      ['show', `<p class="l" style="margin-top:0">platform.openai.com</p><h5>API keys</h5>${btn('new', 'Create new secret key')}`, 'At OpenAI, open API keys', 'pc'],
      ['click', 'new', 'Press Create new secret key'],
      ['add', '<div class="in">sk-••••••••••••••4kQa</div>', 'Copy the key it shows'], ['wait', 1500],
      ['show', page('OpenAI', field('key', 'Paste the new key here', '', 'sk-...') + btn('go', 'Try it and save')), 'Back here, paste it'],
      ['type', 'key', '••••••••••••••••', 'Paste the new key'],
      ['click', 'go', 'Press Try it and save'],
      ['add', ok('Saved. The new key works.'), 'Every call uses it from now on'], ['wait', 2600],
    ],
    calendar: [
      ['show', page('Your calendar', field('cal', 'Write the address of your calendar', '', 'you@yourcompany.com') + field('feed', 'Paste its iCal address', '', 'https://...') + btn('con', 'Connect')), 'Write the address of your calendar', 'pc'],
      ['type', 'cal', 'office@yourcompany.com', 'Write the address of your calendar'],
      ['type', 'feed', 'https://.../basic.ics', 'Paste its iCal address'],
      ['click', 'con', 'Press Connect'],
      ['add', ok('Connected. It sees 9 busy times in the next seven days.'), 'Connected'], ['wait', 1800],
      ['show', `<p class="l" style="margin-top:0">On a call</p>${say('me', 'Our technician can come Thursday, 8 to 12.')}${say('rep', 'That works, thank you.')}<div class="mail"><b>On your calendar: Technician visit</b>Thursday, 8:00 AM · invite from Envoy</div>`, `${rep} checks the time, then puts it on your calendar`],
      ['wait', 2800],
    ],
    phone: [
      ['show', page('The phone line', btn('con', 'Connect a phone')), 'On the computer, press Connect a phone', 'pc'],
      ['click', 'con'],
      ['show', squareScreen, 'A square fills the page', 'pc'],
      ['wait', 1500],
      // the phone's screens say what the Phone Line app says (0.6): change them when the app's words change
      ['show', `<p class="l" style="margin-top:0">NYYON · Phone Line</p><h5>The line is on</h5><p class="ld">Connect it to AI Rep, to Envoy, or to both.</p><div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:6px">${tile('AI Rep', 'ANSWERS CALLS', small('rep', 'Connect AI Rep', true))}${tile('Envoy', 'MAKES CALLS', small('env', 'Connect Envoy'))}</div>`, 'On the phone, open the Phone Line app', 'ph'],
      ['click', 'env', 'Tap Connect Envoy'],
      ['show', `<div class="cam">${square()}</div>`, 'Point this phone at the square code in Setup'],
      ['wait', 1800],
      ['show', '<div class="spin"></div><p class="big">Connecting</p><p class="ld">Checking the code with your Envoy.</p>', 'The phone checks the code'],
      ['wait', 1300],
      ['show', `<div class="tick">&#10003;</div><p class="big">Connected to Envoy</p><p class="ld">Envoy makes its calls from this phone for ${office}.</p><p class="ld">Start a call from the errand's page in Envoy. This phone dials it by itself.</p>${btn('done', 'Done')}`, 'The phone says Connected to Envoy'],
      ['wait', 1800],
      ['show', `<h5 style="text-align:center">Connect a phone</h5>${ok('<b>Samsung Galaxy A07</b> is connected. Press Call on an errand and this phone dials it.')}${btn('d', 'Done')}`, 'The computer says Connected too', 'pc'],
      ['wait', 2600],
    ],
  };
};
