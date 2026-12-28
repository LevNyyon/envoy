// GATEWAY mailer: Cloudflare Email Sending (the send_email binding). One plain card: heading, a few lines, one button. Only mail to the people of the install: sign in links, and what a call brought back.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const FONT = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
// the address mail goes out from: envoy@ the domain the install may send for (FROM_EMAIL overrides it)
export const from = (env) => env.FROM_EMAIL || `envoy@${env.MAIL_DOMAIN}`;

export default {
  slug: 'mailer',
  service: 'Cloudflare Email Sending',
  async call(env, { to, subject, label, heading, paras = [], button, fine, replyTo } = {}) {
    if (!env.EMAIL) return { error: 'no send_email binding' };
    const html = `<div style="background:#FAFAF9;padding:32px 16px"><div style="max-width:520px;margin:0 auto">
<div style="font:600 14px/1.1 ${FONT};letter-spacing:.02em;color:#0A0A0A;margin:0 4px 16px">Envoy</div>
<div style="background:#FFFFFF;border:1px solid #E7E5E4;border-radius:12px;padding:32px 28px">
${label ? `<div style="font:500 10px/1 ${FONT};letter-spacing:.14em;text-transform:uppercase;color:#78716C;margin:0 0 14px">${esc(label)}</div>` : ''}
<h1 style="margin:0 0 16px;font:600 21px/1.3 ${FONT};color:#0A0A0A">${esc(heading)}</h1>
${paras.map((t) => `<p style="margin:0 0 16px;font:15px/1.6 ${FONT};color:#3F3F46">${esc(t).replace(/\n/g, '<br>')}</p>`).join('')}
${button ? `<a href="${esc(button.url)}" style="display:inline-block;background:#0A0A0A;border-radius:8px;padding:13px 24px;font:600 14px/1 ${FONT};color:#FFFFFF;text-decoration:none">${esc(button.label)}</a>` : ''}
</div>${fine ? `<div style="padding:18px 4px 0;font:12px/1.7 ${FONT};color:#78716C">${esc(fine)}</div>` : ''}</div></div>`;
    const text = [heading, '', ...paras.flatMap((t) => [t, '']), ...(button ? [`${button.label}: ${button.url}`, ''] : []), ...(fine ? [fine] : [])].join('\n');
    try {
      await env.EMAIL.send({ from: { email: from(env), name: 'Envoy' }, to, subject, html, text, ...(replyTo ? { replyTo } : {}) });
      return { ok: true };
    } catch (e) { return { error: e.message }; }
  },
};
