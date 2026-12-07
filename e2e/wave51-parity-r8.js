// Parity release R8 (invoice and quote detail, milestones, reports). T-26: invoice lines as quantity × rate with a
// per-line GST box, a note printed on the invoice, the customer's request printed, "Paid by credit card" with a filter;
// the server keeps amount = quantity × rate. T-27: milestones stamped by the server (assigned … closed, quote sent /
// approved / declined + by whom) and shown on the work order; quote decline reason (office and portal); revision B on
// re-send; reports: pull-through, average times, WIP, estimated vs actual hours; new Advanced-search columns. axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

async function signin(b, email) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message));
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}

(async () => {
  const b = await chromium.launch();
  const tok = await login('manager@plenum.demo');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  const inv = async (id) => (await boot()).invoices.find((i) => i.id === id);
  const wo = async (id) => (await boot()).workOrders.find((w) => w.id === id);
  const m = await signin(b, 'manager@plenum.demo');
  const dialogs = []; m.on('dialog', (d) => { dialogs.push(d.message()); d.accept(); });

  // 1 quantity × rate and a no-GST line on an invoice under review
  await m.goto(B + '/invoices?open=31011'); await m.waitForTimeout(2000);
  await m.getByLabel('Line 1 quantity').fill('3.5'); await m.waitForTimeout(300);
  await m.getByLabel('Line 1 rate').fill('98'); await m.waitForTimeout(600);
  await m.getByRole('button', { name: 'Line', exact: true }).click(); await m.waitForTimeout(600);
  await m.getByLabel('Line 3 description').fill('Disposal fee'); await m.getByLabel('Line 3 amount').fill('25'); await m.waitForTimeout(300);
  await m.getByLabel('Line 3 GST').uncheck(); await m.waitForTimeout(1500);
  const i1 = await inv(31011);
  const gst = r2(i1.lines.reduce((a, l) => a + (l.noGst ? 0 : l.amount), 0) * 0.05); const sub = i1.lines.reduce((a, l) => a + l.amount, 0);
  console.log('1 line 1:', i1.lines[0].qty, '×', i1.lines[0].rate, '=', i1.lines[0].amount, '| amount locked:', await m.getByLabel('Line 1 amount').getAttribute('readonly') !== null,
    '| line 3 no GST:', i1.lines[2].noGst === true, '| header total right:', await m.getByText(new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(sub + gst), { exact: true }).count() > 0);

  // 2 note and paid by card; the server refuses an amount that isn't quantity × rate
  await m.getByLabel('Note printed on the invoice').fill('Thank you — warranty parts were not charged.'); await m.waitForTimeout(400);
  await m.getByLabel('Paid by credit card').check(); await m.waitForTimeout(1500);
  const i2 = await inv(31011);
  const bad = await fetch(API + '/api/invoices/31011', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...i2, lines: [{ ...i2.lines[0], amount: 300 }, ...i2.lines.slice(1)] }) });
  console.log('2 note:', i2.note, '| card:', i2.paidByCard, '| wrong amount:', bad.status, (await bad.json()).error);

  // 3 the printed invoice: note, the customer's request, quantity × rate, no GST, GST only on taxable lines
  await m.goto(B + '/print?doc=invoice&id=31011'); await m.waitForTimeout(2000);
  const body = await m.locator('body').innerText();
  console.log('3 print: note', body.includes('warranty parts were not charged'), '| request', /YOUR REQUEST|Your request/.test(body), '| qty×rate', body.includes('3.5 × $98.00'), '| no GST', body.includes('no GST'),
    '| GST', body.includes(new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(gst)));

  // 4 paid-by-card filter in the list
  await m.goto(B + '/invoices'); await m.waitForTimeout(1800);
  await m.getByRole('button', { name: 'All', exact: true }).click().catch(() => {}); await m.waitForTimeout(400);
  await m.getByLabel('Paid by card').check(); await m.waitForTimeout(800);
  const listed = await m.locator('main').innerText();
  console.log('4 card filter: 31011', listed.includes('31011'), '| 31010', listed.includes('31010'));

  // 5 milestones stamped by the server: assign a tech (API), then the panel on the work order
  const w0 = await wo(43031);
  const w1 = { ...w0, roles: w0.roles.map((r) => (r.type === 'Primary Tech' ? { ...r, personId: 1, status: 'Assigned' } : r)), milestones: { assigned: { at: '2020-01-01T00:00:00Z', by: 'forged' } } };
  const saved = await (await fetch(API + '/api/work-orders/43031', { method: 'PUT', headers: H(tok), body: JSON.stringify(w1) })).json();
  console.log('5 stamped:', saved.milestones?.assigned?.by, '| not forged:', saved.milestones?.assigned?.at !== '2020-01-01T00:00:00Z', '| today:', saved.milestones?.assigned?.at.slice(0, 10) === new Date().toISOString().slice(0, 10));
  await m.goto(B + '/work-orders/view?id=43031'); await m.waitForTimeout(2200);
  const ms = m.getByRole('definition').filter({ hasText: /·/ });
  console.log('6 panel:', await m.getByLabel('Milestones').count(), '| assigned by:', (await m.getByLabel('Milestones').innerText()).includes('Assigned') && (await ms.count()) > 0);

  // 7 decline a sent quote with a reason; revise and send again → revision B
  await m.goto(B + '/work-orders/view?id=42994'); await m.waitForTimeout(2200);
  await m.getByRole('button', { name: 'Declined' }).click(); await m.waitForTimeout(300);
  const markDisabled = await m.getByRole('button', { name: 'Mark declined' }).isDisabled();
  await m.getByLabel('Decline reason').selectOption('Price too high'); await m.getByLabel('Decline note').fill('Going with a lower bid'); await m.getByRole('button', { name: 'Mark declined' }).click(); await m.waitForTimeout(1500);
  const q1 = await wo(42994);
  console.log('7 declined:', q1.quoteStatus, '|', q1.declineReason, '|', q1.declineNote, '| reason required:', markDisabled, '| stamped by:', q1.milestones?.quoteDeclined?.by);
  await m.getByRole('button', { name: 'Revise quote' }).click(); await m.waitForTimeout(800);
  await m.getByRole('button', { name: 'Send to customer' }).click(); await m.waitForTimeout(1500);
  const q2 = await wo(42994);
  console.log('8 revised:', q2.quoteStatus, 'rev', q2.quoteRevision, '| heading:', (await m.locator('h1').first().innerText()).includes('rev B'), '| history:', q2.history.some((h) => h.text.startsWith('Quote sent (revision B)')));

  // 9 the customer declines on the portal with a reason
  const c = await signin(b, 'customer@plenum.demo');
  await c.goto(B + '/portal'); await c.waitForTimeout(2200);
  const card = c.locator('#q42994');
  await card.getByLabel('Your full name').fill('Erin Walsh'); await card.getByLabel('If declining, why? (optional)').selectOption('Doing it in-house');
  await card.getByRole('button', { name: 'Decline' }).click(); await c.waitForTimeout(1800);
  const q3 = await wo(42994);
  console.log('9 portal:', q3.quoteStatus, '|', q3.declineReason, '| first decline kept:', q3.milestones?.quoteDeclined?.at === q1.milestones?.quoteDeclined?.at, '| axe:', (await axe(c)).join(',') || 'clean');
  await c.context().close();

  // 10 reports: pull-through with decline reasons, average times, WIP, estimated vs actual
  await m.goto(B + '/reports'); await m.waitForTimeout(3000);
  const pull = await m.getByLabel('Pull-through').innerText();
  const reasons = await m.getByRole('table', { name: 'Declined by reason' }).innerText().catch(() => '');
  console.log('10 reports:', /Pull-through/.test(pull), '| reasons:', reasons.includes('Doing it in-house'), '| times:', await m.getByText('Created → assigned').count(), '| WIP:', await m.getByLabel('Work in progress').count(), '| est/act:', await m.getByLabel('Estimated vs actual hours').count(), '| axe:', (await axe(m)).join(',') || 'clean');

  // 11 Advanced search: the new work-order columns and filters
  await m.goto(B + '/search?e=wo'); await m.waitForTimeout(2200);
  const heads = await m.locator('thead th').allInnerTexts();
  await m.getByRole('button', { name: /^All \d+ filters/ }).click(); await m.waitForTimeout(500);
  console.log('11 columns:', ['Bill type', 'Contract ID', 'Closed', 'WIP', 'Est. h', 'Actual h'].map((h) => heads.some((x) => x.trim().startsWith(h))).join(' '), '| filters:', ['Decline reason', 'Quote approved', 'Work complete'].map((t) => m.getByText(t, { exact: true }).count()).length, await m.getByText('Decline reason', { exact: true }).count() > 0, await m.getByText('Work complete', { exact: true }).count() > 0);

  // 12 the invoice page after all of it, axe
  await m.goto(B + '/invoices?open=31011'); await m.waitForTimeout(2000);
  console.log('12 invoice axe:', (await axe(m)).join(',') || 'clean', '| dialogs:', dialogs.length);
  await b.close();
})();
