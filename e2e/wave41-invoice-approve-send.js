// Invoice approve and send (parity T-1): "Approve & email customer" approves, then opens the email with this invoice;
// the invoice becomes Sent only when the email is actually delivered (no provider → stays Approved); Approve only;
// Mark as sent; Cancel invoice; approved-but-unsent stays in the review queue; dispatchers can't approve; axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
async function signin(b, email) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}
(async () => {
  const b = await chromium.launch();
  const tok = await login('manager@plenum.demo');
  const inv = async (id) => (await (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json()).invoices.find((i) => i.id === id);
  const m = await signin(b, 'manager@plenum.demo');

  // 1 review: the three choices
  await m.goto(B + '/invoices?open=31010'); await m.waitForTimeout(2000);
  const btn = (name) => m.getByRole('button', { name });
  console.log('1 buttons:', await btn(/^Approve & email customer/).count(), await btn(/^Approve only/).count(), await btn('Cancel invoice').count());

  // 2 approve & email with no email provider: the message is recorded, the invoice stays Approved (not Sent)
  await btn(/^Approve & email customer/).click(); await m.waitForTimeout(1500);
  const dlg = m.getByRole('dialog', { name: 'Send email' });
  console.log('2 email opened:', await dlg.count(), '| type:', await dlg.getByLabel('Type').inputValue(), '| subject:', (await dlg.getByLabel('Subject').inputValue()).replace(/ – .*/, ''), '| axe:', (await axe(m)).join(',') || 'clean');
  await dlg.getByRole('checkbox').first().check();
  await dlg.getByRole('button', { name: /^(Record \(not sent\)|Send)$/ }).click(); await m.waitForTimeout(2500);
  console.log('3 not delivered → status:', (await inv(31010)).status, '| note shown:', await m.getByText('Approved — not sent to the customer yet.').count());

  // 4 approved-but-unsent is still in the review queue
  await m.goto(B + '/invoices'); await m.waitForTimeout(1800);
  console.log('4 in review queue:', await m.getByRole('link', { name: /31010/ }).count() + await m.getByText('31010', { exact: false }).count() > 0);

  // 5 delivered (provider answer simulated): Email to customer → Sent
  await m.route(API + '/api/mail/send', (r) => r.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify({ status: 'sent', provider: 'postmark' }) }));
  await m.goto(B + '/invoices?open=31010'); await m.waitForTimeout(2000);
  await btn('Email to customer').click(); await m.waitForTimeout(1200);
  await dlg.getByRole('checkbox').first().check();
  await dlg.getByRole('button', { name: /^(Record \(not sent\)|Send)$/ }).click(); await m.waitForTimeout(2500);
  console.log('5 delivered → status:', (await inv(31010)).status);
  await m.unroute(API + '/api/mail/send');

  // 6 approve only, then mark as sent (sent another way)
  await m.goto(B + '/invoices?open=31011'); await m.waitForTimeout(2000);
  await btn(/^Approve only/).click(); await m.waitForTimeout(1500);
  console.log('6 approve only:', (await inv(31011)).status);
  await btn('Mark as sent (sent another way)').click(); await m.waitForTimeout(1500);
  const i11 = await inv(31011);
  console.log('7 marked sent:', i11.status, '|', i11.reviewNote);

  // 8 cancel a draft (confirmed)
  await m.goto(B + '/invoices?open=31012'); await m.waitForTimeout(2000);
  await btn('Cancel invoice').click(); await m.waitForTimeout(1500);
  console.log('8 cancelled:', (await inv(31012)).status, '| panel axe:', (await axe(m)).join(',') || 'clean');

  // 9 dispatcher sees no approve or cancel, and the server refuses
  const d = await signin(b, 'dispatch@plenum.demo');
  await d.goto(B + '/invoices?open=31011'); await d.waitForTimeout(2000);
  const dt = await login('dispatch@plenum.demo');
  const cur = await inv(31011);
  const r = await fetch(API + '/api/invoices/31011', { method: 'PUT', headers: H(dt), body: JSON.stringify({ ...cur, status: 'Cancelled' }) });
  console.log('9 dispatcher:', await d.getByRole('button', { name: /^Approve (&|only)/ }).count(), await d.getByRole('button', { name: 'Cancel invoice' }).count(), '| server:', r.status);

  // 10 an approver approves a draft in one step; failing checks are listed in the confirm (T-49)
  const draft = (id) => fetch(API + '/api/invoices/' + id, { method: 'PUT', headers: H(tok), body: JSON.stringify({ id, woId: 42978, date: new Date().toISOString().slice(0, 10), status: 'Draft', progress: false, lines: [{ kind: 'Labour', description: 'Apprentice 2h', amount: 196 }] }) });
  await draft(31091); await draft(31092);
  const asked = []; m.on('dialog', (dl) => asked.push(dl.message()));
  await m.goto(B + '/invoices?open=31091'); await m.waitForTimeout(2000);
  console.log('10 draft buttons:', await btn(/^Approve only/).count(), await btn('Submit for review').count());
  await btn(/^Approve only/).click(); await m.waitForTimeout(1500);
  console.log('11 approved from draft:', (await inv(31091)).status, '| confirm lists checks:', /check(s are| is) failing/.test(asked[0] ?? '') && (asked[0] ?? '').includes('•'));
  // 12 Classic opens a draft on Lines & Review; tax shows as a percentage
  await m.evaluate(() => localStorage.setItem('plenum-wo-layout', 'classic'));
  await m.goto(B + '/invoices?open=31092'); await m.waitForTimeout(2000);
  const sel = await m.getByRole('tab', { selected: true }).first().innerText();
  await m.getByRole('tab', { name: /^Main/ }).click(); await m.waitForTimeout(500);
  console.log('12 classic opens on:', sel.replace(/\d+/g, '').trim(), '| tax label:', await m.getByText('GST @ 5%:', { exact: true }).count());
  await m.evaluate(() => localStorage.removeItem('plenum-wo-layout'));
  await b.close();
})();
