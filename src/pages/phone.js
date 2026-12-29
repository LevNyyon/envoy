// The guide for using a spare Android phone as the phone line: one page, kept whole in phone/guide.html
// (the same file opens from disk, and AI Rep serves it too). Public: nothing in it belongs to an install.
import guide from '../../phone/guide.html';
import { shell, APP } from '../lib/ui.js';

export const phonePage = (product) => guide.replace('<html lang="en">', `<html lang="en" data-product="${product}">`);

// The page a phone opens when its own camera reads the square in Setup ("Connect a phone"). The line code sits after the # of the
// address: the browser keeps that part to itself, so the code reaches the app on the phone and never a server. Public, like the guide.
const LINK = `const code = decodeURIComponent(location.hash.slice(1)), ok = /^https?:\\/\\/[^\\s#]+\\/api\\/b\\/[a-z0-9-]{3,40}#[a-f0-9]{32,}$/.test(code);
history.replaceState(null, '', location.pathname); // the code does not stay in the address bar or the history
if (ok) { document.getElementById('where').textContent = new URL(code).host; document.getElementById('go').href = 'intent://link?c=' + encodeURIComponent(code) + '&p=envoy#Intent;scheme=phoneline;package=com.nyyon.phoneline;end'; document.getElementById('yes').hidden = false; }
else document.getElementById('no').hidden = false;`;
export const linkPage = () => shell({ title: 'Connect this phone', user: null, narrow: true, script: LINK, body: `<div id="yes" hidden><h1>Connect this phone</h1>
<p class="lead">This phone becomes the phone line of <b id="where"></b>: Envoy makes its calls through it.</p>
<a class="btn" id="go" href="#">Connect this phone</a>
<p class="small muted" style="margin-top:14px">It opens the Phone Line app, which asks you once more before it saves anything. Not on this phone yet? <a href="${APP}">Download the Phone Line app</a>, set it up, then point the camera at the square again.</p></div>
<div id="no" hidden><h1>This link is not complete</h1><p class="lead">Open Setup on your computer, press Connect a phone, and point this phone's camera at the square again.</p></div>` });
