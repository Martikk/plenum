// Parity release R4: contract parties with role types and new/PM flags (T-11); billed care-of organization on the
// contract, work order, invoice print and register (T-12); pre-authorized amount per work order, shown to the tech and
// warned in the office (T-13); invoice note, invoice procedure and account-issue banner (T-14); CSV import keeps them; axe.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
async function signin(b, email, opts = { viewport: { width: 1440, height: 900 } }) {
  const ctx = await b.newContext(opts);
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}

(async () => {
  const b = await chromium.launch();
  const tok = await login('manager@plenum.demo');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  const c1002 = async () => (await boot()).contracts.find((c) => c.id === 1002);
  const m = await signin(b, 'manager@plenum.demo');

  // 1 billing: c/o, pre-auth, invoice note and procedure, account issue; a bad amount blocks Save
  await m.goto(B + '/contracts/view?id=1002'); await m.waitForTimeout(1800);
  const bill = m.getByRole('form', { name: 'Billing and account' });
  await bill.getByLabel('Pre-authorized per work order ($)').fill('-3');
  const blocked = await bill.getByRole('button', { name: 'Save billing' }).isDisabled();
  await bill.getByLabel('Billed care of (c/o)').selectOption({ label: 'Harbourline Property Management' });
  await bill.getByLabel('Pre-authorized per work order ($)').fill('500');
  await bill.getByLabel('Invoice note').fill('Please quote strata plan VR2210 with payment.');
  await bill.getByLabel('Invoice procedure').fill('Attach the service report and upload to the strata portal.');
  await bill.getByLabel(/Account issue/).check(); await bill.getByLabel("What's the issue").fill('Credit hold: 90 days overdue');
  await bill.getByRole('button', { name: 'Save billing' }).click(); await m.waitForTimeout(2000);
  let c = await c1002();
  console.log('1 billing:', blocked, '|', c.coOrgId, c.preAuth, !!c.invoiceNote, !!c.invoiceProcedure, c.accountIssue, c.accountIssueNote, '| axe:', (await axe(m)).join(',') || 'clean');
  const bad = await fetch(API + '/api/contracts/1002', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...c, preAuth: -1 }) });
  const disp = await fetch(API + '/api/contracts/1002', { method: 'PUT', headers: H(await login('dispatch@plenum.demo')), body: JSON.stringify({ ...c, defaultRoles: [] }) });
  console.log('2 server:', bad.status, (await bad.json()).error, '| dispatcher:', disp.status);

  // 3 parties: the old default contact becomes the Invoice Contact (also on PM), the management company's contact the Quote Contact
  await m.reload(); await m.waitForTimeout(1800);
  const parties = m.getByRole('region', { name: 'Parties' });
  const before = await parties.locator('tbody tr').evaluateAll((rows) => rows.map((r) => `${r.querySelector('a')?.textContent}:${r.querySelector('select')?.value}`));
  await parties.getByLabel('Role of Helen Cho').selectOption('Invoice Contact'); await m.waitForTimeout(800);
  await parties.getByLabel('Add to PM work orders: Helen Cho').check(); await m.waitForTimeout(800);
  const add = parties.getByRole('group', { name: 'Add a party' });
  await add.getByLabel('Person to add').selectOption({ label: 'Ravi Gill — Building Manager' }); await add.getByLabel('Role to add').selectOption('Quote Contact');
  await add.getByRole('button', { name: 'Add party' }).click(); await m.waitForTimeout(2000);
  c = await c1002();
  console.log('3 parties:', before.join(' / '), '→', JSON.stringify(c.defaultRoles), '| legacy cleared:', c.defaultRolePersonIds === undefined);

  // 4 new work order: account-issue banner, then the job carries c/o, pre-auth and the parties flagged for new WOs
  await m.goto(B + '/work-orders/new?building=101'); await m.waitForTimeout(1800);
  await m.getByRole('combobox', { name: /^Contract/ }).selectOption('1002'); await m.waitForTimeout(400);
  const banner = await m.getByRole('alert').filter({ hasText: 'Account issue' }).innerText();
  console.log('4 new WO banner:', banner, '| axe:', (await axe(m)).join(',') || 'clean');
  await m.getByLabel("What's wrong *").fill('No heat in suite 404 (R4)');
  await m.getByRole('button', { name: /^Create work order/ }).click(); await m.waitForTimeout(2500);
  const nid = Number(new URL(m.url()).searchParams.get('id'));
  let w = (await boot()).workOrders.find((x) => x.id === nid);
  console.log('5 created:', w.coOrgId, w.preAuth, w.roles.filter((r) => r.personId && r.type.endsWith('Contact')).map((r) => `${r.personId}:${r.type}`).join(','));

  // 7 dispatch: the new job waits in the backlog with the account-issue flag
  await m.goto(B + '/dispatch'); await m.waitForTimeout(2000);
  console.log('7 dispatch flag:', await m.getByText('Account issue', { exact: true }).count() > 0);
  // 6 time past the limit: the office sees "over pre-auth", the tech sees the limit on the phone
  w.roles = w.roles.map((r) => (r.type === 'Primary Tech' ? { ...r, personId: 1, status: 'Assigned', start: new Date().toISOString() } : r));
  w.time = [{ id: 9450, personId: 1, date: new Date().toLocaleDateString('en-CA'), hours: 6, type: 'Regular' }];
  await fetch(API + '/api/work-orders/' + nid, { method: 'PUT', headers: H(tok), body: JSON.stringify(w) });
  await m.goto(B + '/work-orders/view?id=' + nid); await m.waitForTimeout(2000);
  const over = await m.getByText(/^Over pre-auth by \$[\d,.]+/).count();
  const t = await signin(b, 'tech@plenum.demo', { ...devices['iPhone 13'] });
  await t.goto(B + '/my'); await t.waitForTimeout(2000);
  await t.getByRole('button', { name: new RegExp(`#${nid}`) }).first().click(); await t.waitForTimeout(600);
  const techPut = await fetch(API + '/api/work-orders/' + nid, { method: 'PUT', headers: H(await login('tech@plenum.demo')), body: JSON.stringify({ ...(await boot()).workOrders.find((x) => x.id === nid), preAuth: 9999 }) });
  console.log('6 pre-auth:', over, '| banner on WO:', await m.getByRole('alert').filter({ hasText: 'Account issue' }).count(), '| tech sees:', await t.getByText(/Pre-authorized: \$500\b/).count(), '| tech changes it:', techPut.status);


  // 8 an older job: set c/o on the work order, create the invoice; print reads "customer c/o …", the note; review shows the procedure
  await m.goto(B + '/work-orders/view?id=43012'); await m.waitForTimeout(1800);
  await m.getByLabel('Billed care of (c/o)').first().selectOption({ label: 'Harbourline Property Management' }); await m.waitForTimeout(1500);
  await m.getByRole('button', { name: 'Create invoice' }).first().click(); await m.waitForTimeout(2500);
  const inv = Number(new URL(m.url()).searchParams.get('open'));
  const proc = await m.getByRole('note', { name: 'Invoice procedure' }).innerText();
  await m.getByLabel('Billed c/o only').check(); await m.waitForTimeout(500);
  const filtered = await m.locator(`text=${inv}`).count();
  await m.goto(B + `/print?doc=invoice&id=${inv}`); await m.waitForTimeout(1500);
  const txt = await m.locator('body').innerText();
  console.log('8 invoice:', /Strata VR2210 – The Larchway c\/o Harbourline Property Management/.test(txt), /quote strata plan VR2210/.test(txt), '| procedure:', /strata portal/.test(proc), '| c/o filter:', filtered > 0);

  // 9 PM work orders get only the parties flagged for PM
  const p702 = (await boot()).profiles.find((p) => p.id === 702); const month = new Date().getMonth() + 1;
  await fetch(API + '/api/profiles/702', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...p702, months: [...new Set([...p702.months, month])], generated: [] }) });
  await m.goto(B + '/maintenance'); await m.waitForTimeout(1800);
  await m.getByRole('button', { name: /^Generate \d+ work order/ }).click(); await m.waitForTimeout(2500);
  const pm = (await boot()).workOrders.filter((x) => x.profileId && x.contractId === 1002 && x.id > nid);
  console.log('9 PM:', pm.length > 0, pm.every((x) => x.roles.some((r) => r.personId === 40 && r.type === 'Invoice Contact') && !x.roles.some((r) => r.type === 'Quote Contact')), pm.every((x) => x.coOrgId === 1 && x.preAuth === 500));

  // 10 a contract CSV import updates what the file carries and keeps the parties and billing settings
  c = await c1002();
  const { defaultRoles, coOrgId, preAuth, invoiceNote, invoiceProcedure, accountIssue, accountIssueNote, _v, ...row } = c;
  void defaultRoles; void coOrgId; void preAuth; void invoiceNote; void invoiceProcedure; void accountIssue; void accountIssueNote; void _v;
  const imp = await fetch(API + '/api/import', { method: 'POST', headers: H(tok), body: JSON.stringify({ kind: 'contract', items: [{ ...row, poNote: 'Imported note' }] }) });
  const after = await c1002();
  console.log('10 import:', imp.status, '| kept:', after.defaultRoles.length, after.coOrgId, after.preAuth, after.accountIssue, '| updated:', after.poNote);

  await b.close();
})();
