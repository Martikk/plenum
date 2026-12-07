// Email from records with no provider configured: drafts per type, recipients from contacts, "recorded, not sent",
// history entry, mail log, test message, validation (bad address, header injection), permissions, daily limit shape.
const { chromium } = require('playwright');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
async function signin(b, email) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
(async () => {
  const b = await chromium.launch();
  const c = await signin(b, 'coordinator@plenum.demo');
  // 1 quote email: draft, contact preselected, provider warning
  await c.goto(B + '/work-orders/view?id=42990'); await c.waitForTimeout(2000);
  await c.getByRole('button', { name: 'Email', exact: true }).click(); await c.waitForTimeout(800);
  const d = c.getByRole('dialog', { name: 'Send email' });
  console.log('1 quote draft:', await d.getByRole('textbox', { name: /^Subject/ }).inputValue(), '| body starts:', (await d.getByRole('textbox', { name: /^Message/ }).inputValue()).split('\n')[0].slice(0, 40), '| warning:', await d.getByText('No email provider is set up yet').count(), '| button:', await d.getByRole('button', { name: /Record \(not sent\)|Send/ }).innerText());
  const to = d.getByRole('group', { name: 'To' }); const checked = await to.locator('input[type=checkbox]:checked').count();
  console.log('2 recipients offered:', await to.locator('label').count(), '| preselected:', checked);
  await d.getByLabel('Other addresses').fill('board@strata-example.com');
  await d.getByRole('button', { name: /Record \(not sent\)/ }).click(); await c.waitForTimeout(2000);
  console.log('3 dialog closed:', await c.getByRole('dialog', { name: 'Send email' }).count() === 0);
  const tok = await login('manager@plenum.demo');
  const w = await (await fetch(API + '/api/work-orders/42990', { headers: H(tok) })).json();
  console.log('4 history:', (w.history.find((h) => h.kind === 'Email Sent') || {}).text?.replace(/\S+@\S+/g, 'ADDR'));
  // 5 invoice email on a WO with a sent invoice: totals in the body
  await c.goto(B + '/work-orders/view?id=43018'); await c.waitForTimeout(2000);
  await c.getByRole('button', { name: 'Email', exact: true }).click(); await c.waitForTimeout(600);
  const d2 = c.getByRole('dialog', { name: 'Send email' });
  await d2.getByRole('combobox', { name: /^Type/ }).selectOption('invoice'); await c.waitForTimeout(200);
  console.log('5 invoice draft:', (await d2.getByRole('textbox', { name: /^Subject/ }).inputValue()).replace(/#\d+/g, '#N'), '| has totals:', /\+ GST \$[\d,.]+ = \$[\d,.]+/.test(await d2.getByRole('textbox', { name: /^Message/ }).inputValue()));
  await d2.getByRole('combobox', { name: /^Type/ }).selectOption('report'); await c.waitForTimeout(200);
  console.log('6 report draft:', (await d2.getByRole('textbox', { name: /^Subject/ }).inputValue()), '| mentions work performed:', (await d2.getByRole('textbox', { name: /^Message/ }).inputValue()).includes('Work performed:'));
  await d2.getByRole('button', { name: 'Close' }).click();
  // 7 settings: status + test + log
  await c.goto(B + '/settings'); await c.waitForTimeout(2000);
  const sec = c.getByRole('region', { name: 'Email' }).first();
  console.log('7 settings status:', (await sec.locator('p').first().innerText()).slice(0, 60));
  await sec.getByRole('button', { name: 'Send me a test' }).click(); await c.waitForTimeout(1500);
  console.log('8 test:', await sec.getByRole('status').innerText(), '| log rows:', await c.getByRole('region', { name: 'Email log' }).locator('tbody tr').count() >= 2);
  // 9 server validation and permissions
  const ct = await login('coordinator@plenum.demo'); const tt = await login('tech@plenum.demo');
  const post = (t, body) => fetch(API + '/api/mail/send', { method: 'POST', headers: H(t), body: JSON.stringify(body) });
  const base = { kind: 'note', woId: 43018, to: ['ok@example.com'], subject: 'Hi', body: 'Hello' };
  const r1 = await post(ct, { ...base, to: ['not-an-address'] });
  const r2 = await post(ct, { ...base, to: ['a@example.com\nBcc: x@evil.com'] });
  const r3 = await post(ct, { ...base, subject: 'Line1\r\nBcc: x@evil.com' });
  const r4 = await post(tt, base);
  const r5 = await post(ct, { ...base, kind: 'invoice', invoiceId: 999999 });
  const r6 = await post(ct, { ...base, to: Array.from({ length: 11 }, (_, i) => `p${i}@example.com`) });
  const log = await (await fetch(API + '/api/mail/log?wo=43018', { headers: H(ct) })).json();
  console.log('9 bad address:', r1.status, '| injected address:', r2.status, '| subject newline:', r3.status, (await r3.json()).status, '| subject stored flat:', log.some((x) => x.subject === 'Line1 Bcc: x@evil.com'), '| tech:', r4.status, '| foreign invoice:', r5.status, '| 11 recipients:', r6.status);
  const st = await (await fetch(API + '/api/mail/status', { headers: H(ct) })).json();
  console.log('10 status:', st.provider, '| limit:', st.limit, '| customer blocked:', (await fetch(API + '/api/mail/status', { headers: H(await login('customer@plenum.demo')) })).status);
  await b.close();
})();
