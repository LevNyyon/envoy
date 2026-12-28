// GATEWAY mailer: Cloudflare Email Sending (the send_email binding). One plain card: heading, a few lines, one button, and a
// calendar file when there is one. That mail goes only to the people of the install: sign in links, what a call brought back, invites.
// A letter is the other kind: plain text in the name of the office (as), to somebody it talks to, with a hidden copy to the office.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const FONT = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
// the address mail goes out from: envoy@ the domain the install may send for (FROM_EMAIL overrides it)
export const from = (env) => env.FROM_EMAIL || `envoy@${env.MAIL_DOMAIN}`;

const enc = new TextEncoder();
// the office's own address can be the sender when the install may send for its domain
export const maySendAs = (env, address) => Boolean(env.MAIL_DOMAIN && String(address).endsWith(`@${env.MAIL_DOMAIN}`));

export default {
  slug: 'mailer',
  service: 'Cloudflare Email Sending',
  async call(env, { to, subject, label, heading, paras = [], button, also, fine, replyTo, calendar, as, copy, letter } = {}) {
    if (!env.EMAIL) return { error: 'no send_email binding' };
    const card = `<div style="background:#FAFAF9;padding:32px 16px"><div style="max-width:520px;margin:0 auto">
<div style="font:600 14px/1.1 ${FONT};letter-spacing:.02em;color:#0A0A0A;margin:0 4px 16px">Envoy</div>
<div style="background:#FFFFFF;border:1px solid #E7E5E4;border-radius:12px;padding:32px 28px">
${label ? `<div style="font:500 10px/1 ${FONT};letter-spacing:.14em;text-transform:uppercase;color:#78716C;margin:0 0 14px">${esc(label)}</div>` : ''}
<h1 style="margin:0 0 16px;font:600 21px/1.3 ${FONT};color:#0A0A0A">${esc(heading)}</h1>
${paras.map((t) => `<p style="margin:0 0 16px;font:15px/1.6 ${FONT};color:#3F3F46">${esc(t).replace(/\n/g, '<br>')}</p>`).join('')}
${button ? `<a href="${esc(button.url)}" style="display:inline-block;background:#0A0A0A;border-radius:8px;padding:13px 24px;font:600 14px/1 ${FONT};color:#FFFFFF;text-decoration:none">${esc(button.label)}</a>` : ''}${also ? `<p style="margin:16px 0 0;font:14px/1.6 ${FONT}"><a href="${esc(also.url)}" style="color:#78716C">${esc(also.label)}</a></p>` : ''}
</div>${fine ? `<div style="padding:18px 4px 0;font:12px/1.7 ${FONT};color:#78716C">${esc(fine)}</div>` : ''}</div></div>`;
    const html = letter ? paras.map((t) => `<p style="margin:0 0 14px;font:15px/1.6 ${FONT}">${esc(t).replace(/\n/g, '<br>')}</p>`).join('') : card;
    const text = letter ? paras.join('\n\n') : [heading, '', ...paras.flatMap((t) => [t, '']), ...(button ? [`${button.label}: ${button.url}`, ''] : []), ...(also ? [`${also.label}: ${also.url}`, ''] : []), ...(fine ? [fine] : [])].join('\n');
    try {
      const sender = as && maySendAs(env, as.email) ? as : { email: from(env), name: as ? as.name : 'Envoy' }, reply = replyTo || (as ? as.email : '');
      const send = (type) => env.EMAIL.send({ from: sender, to, subject, html, text, ...(copy ? { bcc: copy } : {}), ...(reply ? { replyTo: reply } : {}),
        ...(calendar ? { attachments: [{ content: enc.encode(calendar), filename: 'invite.ics', type, disposition: 'attachment' }] } : {}) });
      // Outlook wants the method on the part; if Email Sending refuses a type with parameters, send it plain (Gmail reads METHOD inside the file)
      await send(`text/calendar; method=${/METHOD:CANCEL/.test(calendar || '') ? 'CANCEL' : 'REQUEST'}`).catch((e) => (calendar && /type|valid/i.test(e.message) ? send('text/calendar') : Promise.reject(e)));
      return { ok: true };
    } catch (e) { return { error: e.message }; }
  },
};
