// Parity release R11 (customer, building and equipment records). T-34 org status + structured address; T-35 positions,
// phones, building contacts, default contact on new WOs, hand-over; T-36 files & notes on records; T-37 refrigerants,
// warranty, sort, type codes, building equipment table, building report; T-38 contract search + contract statements;
// T-39 invoice filters, Parent, totals; T-40 portal equipment + visit confirmation; T-41 skills; T-42 org WO Type column.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
async function signin(b, email, viewport = { width: 1440, height: 900 }) {
  const ctx = await b.newContext({ viewport });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}

(async () => {
  const b = await chromium.launch();
  const tok = await login('manager@plenum.demo'); const ttok = await login('tech@plenum.demo'); const ctok = await login('customer@plenum.demo');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  const m = await signin(b, 'manager@plenum.demo');

  // 1 org status + structured address; inactive orgs leave lists and pickers; server refuses new links
  await m.goto(B + '/orgs?id=3'); await m.waitForTimeout(1800);
  await m.getByRole('button', { name: 'Edit' }).first().click(); await m.waitForTimeout(300);
  await m.getByLabel('Status').selectOption('Inactive');
  const ms = m.locator('fieldset').filter({ has: m.locator('legend', { hasText: /^Mailing address/ }) });
  await ms.getByLabel('Street 1').fill('1500 West Georgia St'); await ms.getByLabel('City').fill('Vancouver'); await ms.getByLabel('Postal code').fill('V6G2Z6X');
  const badPostal = await m.getByRole('alert').filter({ hasText: 'Postal code' }).count();
  await ms.getByLabel('Postal code').fill('v6g2z6'); await m.waitForTimeout(200);
  await m.getByRole('button', { name: 'Save' }).click(); await m.waitForTimeout(2000);
  const o3 = (await boot()).orgs.find((o) => o.id === 3);
  const chip = await m.locator('h1').getByText('Inactive').count();
  await m.goto(B + '/orgs'); await m.waitForTimeout(1500);
  const listed = await m.getByRole('link', { name: 'Cedarpoint Living' }).count();
  await m.getByLabel(/Show inactive and defunct/).check(); await m.waitForTimeout(200);
  const listedAll = await m.getByRole('link', { name: 'Cedarpoint Living' }).count();
  await m.goto(B + '/people?new=1'); await m.waitForTimeout(1500);
  const inPicker = await m.getByLabel('Organization').locator('option', { hasText: 'Cedarpoint Living' }).count();
  const bl = (await boot()).buildings.find((x) => x.id === 106);
  const link = await fetch(API + '/api/records/building/106', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...bl, orgId: 3 }) });
  const badAddr = await fetch(API + '/api/records/org/3', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...o3, mail: { ...o3.mail, postal: '123' } }) });
  console.log('1 saved:', o3.status, o3.mail?.postal, '| address line:', o3.address, '| bad postal flagged:', badPostal, '| header chip:', chip, '| list hides / shows:', listed, listedAll, '| in picker:', inPicker, '| link refused:', link.status, '| bad postal refused:', badAddr.status);

  // 2 contact phones + positions; building contacts; new WO takes the building PM; hand-over
  await m.goto(B + '/people?id=41'); await m.waitForTimeout(1800);
  await m.getByRole('button', { name: 'Edit' }).first().click(); await m.waitForTimeout(300);
  await m.getByLabel('Mobile').fill('604-555-0199'); await m.getByLabel('Main phone').fill('604-555-0100');
  await m.getByRole('button', { name: 'Save' }).click(); await m.waitForTimeout(1500);
  const pos = m.getByRole('region', { name: /^Positions/ });
  await pos.getByRole('button', { name: 'Add position' }).click(); await m.waitForTimeout(200);
  await pos.getByLabel(/^At/).selectOption('building'); await m.waitForTimeout(100); await pos.getByLabel(/^Building/).selectOption('106');
  await pos.getByLabel(/^Position/).selectOption('Property Manager'); await pos.getByRole('button', { name: 'Add', exact: true }).click(); await m.waitForTimeout(1500);
  await pos.getByRole('button', { name: 'Add position' }).click(); await m.waitForTimeout(200);
  await pos.getByLabel(/^At/).selectOption('org'); await m.waitForTimeout(100);
  await pos.getByLabel(/^Organization/).selectOption('2'); await pos.getByLabel(/^Position/).selectOption('Strata Manager'); await pos.getByRole('button', { name: 'Add', exact: true }).click(); await m.waitForTimeout(1500);
  const ravi = (await boot()).people.find((p) => p.id === 41);
  const sms = await m.locator('a[href="sms:604-555-0199"]').count();
  await m.goto(B + '/orgs?id=2'); await m.waitForTimeout(1500);
  const atOrg = await m.locator('li').filter({ hasText: 'Ravi Gill' }).filter({ hasText: 'Strata Manager' }).count();
  await m.goto(B + '/buildings?id=106'); await m.waitForTimeout(1800);
  const bc = m.getByRole('region', { name: /Building contacts/ });
  const bcRow = await bc.locator('li').filter({ hasText: 'Ravi Gill' }).filter({ hasText: 'Property Manager' }).count();
  await m.goto(B + '/work-orders/new'); await m.waitForTimeout(1500);
  await m.getByLabel('Find building').fill('fraser'); await m.waitForTimeout(300); await m.getByRole('option', { name: /Fraser Commons/ }).first().click(); await m.waitForTimeout(300);
  await m.getByLabel("What's wrong *").fill('Garage exhaust fan noisy');
  if (await m.getByLabel('PO # (required)').count()) await m.getByLabel('PO # (required)').fill('PO-1');
  await m.getByRole('button', { name: /^Create/ }).first().click(); await m.waitForTimeout(2500);
  const nid = Number(new URL(m.url()).searchParams.get('id'));
  const nw = (await boot()).workOrders.find((w) => w.id === nid);
  const pc = nw?.roles.find((r) => r.type === 'Property Contact');
  await m.goto(B + '/people?id=40'); await m.waitForTimeout(1800);
  const ho = m.getByRole('region', { name: /Hand over/ }).or(m.locator('section[aria-labelledby="ho-h"]'));
  await ho.getByLabel(/^Replace with/).selectOption('42'); await ho.getByRole('button', { name: 'Hand over' }).click(); await m.waitForTimeout(2500);
  const st = await boot();
  console.log('2 phones:', ravi.mobile, ravi.phone2, '| sms link:', sms, '| positions:', ravi.positions?.map((x) => `${x.position}@${x.orgId ? 'org' + x.orgId : 'b' + x.buildingId}`).join(','), '| at org card:', atOrg, '| building contacts:', bcRow,
    '| new WO contact:', nw?.id > 0, pc?.personId, '| hand-over contracts:', [1002, 1003].map((id) => JSON.stringify(st.contracts.find((c) => c.id === id).defaultRoles ?? st.contracts.find((c) => c.id === id).defaultRolePersonIds)).join(' '));

  // 3 files and notes on a building; tech may see building files, not contract files; customer can't
  await m.goto(B + '/buildings?id=106'); await m.waitForTimeout(1800);
  const sf = m.getByRole('region', { name: 'Site files & notes' });
  await sf.getByLabel('Add a file to this building').setInputFiles({ name: 'floor-plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% plan\n') }); await m.waitForTimeout(2000);
  await sf.getByLabel('Note on this building').fill('Keys moved to concierge desk'); await sf.getByRole('button', { name: 'Add note' }).click(); await m.waitForTimeout(1500);
  const fileShown = await sf.getByRole('button', { name: 'floor-plan.pdf' }).count();
  const noteShown = await sf.getByText('Keys moved to concierge desk').count();
  const att = await (await fetch(API + '/api/record/building/106/attachments', { headers: H(ttok) })).json();
  const tf = await fetch(API + '/api/files/' + att.files[0].id, { headers: H(ttok) });
  const tContract = await fetch(API + '/api/record/contract/1006/attachments', { headers: H(ttok) });
  const cBuilding = await fetch(API + '/api/record/building/106/attachments', { headers: H(ctok) });
  const cFile = await fetch(API + '/api/files/' + att.files[0].id, { headers: H(ctok) });
  console.log('3 file + note shown:', fileShown, noteShown, '| tech sees:', att.files.length, att.notes.length, tf.status, '| tech (full access) contract files:', tContract.status, '| customer:', cBuilding.status, cFile.status, '| axe:', (await axe(m)).join(',') || 'none');

  // 4 equipment: refrigerants, warranty badge, sort; building equipment table; Add unit presets the building; report
  await m.goto(B + '/equipment?id=501'); await m.waitForTimeout(1800);
  await m.getByRole('button', { name: 'Edit' }).first().click(); await m.waitForTimeout(300);
  const refs = await m.getByLabel('Refrigerant').locator('option').allInnerTexts();
  await m.getByLabel('Warranty until').fill('2030-06-30'); await m.getByLabel('Sort').fill('2'); await m.getByLabel('Refrigerant').selectOption('R-1234YF');
  await m.getByRole('button', { name: 'Save' }).first().click(); await m.waitForTimeout(1800);
  const badge = await m.locator('h1').getByText('Under warranty').count();
  const e501 = (await boot()).equipment.find((e) => e.id === 501);
  await m.goto(B + '/buildings?id=101'); await m.waitForTimeout(1800);
  const eqT = m.getByRole('region', { name: 'Equipment' });
  const ths = (await eqT.locator('th').allInnerTexts()).join(',');
  const firstTag = (await eqT.locator('tbody tr').first().locator('td').first().innerText()).trim();
  const wBadge = await eqT.getByText('Under warranty').count();
  await eqT.getByRole('link', { name: 'Add unit' }).click(); await m.waitForTimeout(1800);
  const preset = await m.getByLabel('Building').first().inputValue();
  await m.goto(B + '/print?doc=building&id=101'); await m.waitForTimeout(1800);
  const rep = await m.locator('h2').allInnerTexts();
  const repTitle = await m.getByText('Building report').count();
  console.log('4 refrigerants:', refs.length >= 20, refs.includes('R-1234YF'), refs.includes('R-744'), '| saved:', e501.warrantyUntil, e501.sort, e501.refrigerant, '| badge:', badge, '| grid:', ths, '| first by sort:', firstTag, '| table badge:', wBadge, '| add unit preset:', preset, '| report:', repTitle > 0, rep.map((x) => x.replace(/\s*\(\d+\)/, '')).join(','));

  // 5 contracts list search/filters; contract statements
  await m.goto(B + '/contracts'); await m.waitForTimeout(1500);
  if (await m.getByRole('button', { name: 'Modern' }).count()) { await m.getByRole('button', { name: 'Modern' }).first().click(); await m.waitForTimeout(800); }
  await m.getByLabel('Status').selectOption(''); await m.getByLabel('Find contract').fill('larchway'); await m.waitForTimeout(300);
  const found = await m.locator('tbody tr').count();
  await m.getByLabel('Find contract').fill(''); await m.getByLabel('Parent organization').selectOption('1'); await m.waitForTimeout(300);
  const byParent = (await m.locator('tbody tr td:first-child').allInnerTexts()).join(',');
  await m.goto(B + '/contracts/view?id=1002'); await m.waitForTimeout(1500);
  await m.getByRole('link', { name: 'Quote statement' }).click(); await m.waitForTimeout(1500);
  const qs = await m.getByText('Quote statement').count(); const qsC = await m.getByText('Contract #1002').count();
  await m.goto(B + '/print?doc=statement&contract=1002'); await m.waitForTimeout(1500);
  const isC = await m.getByText('Contract #1002').count();
  console.log('5 search larchway rows:', found, '| parent Harbourline:', byParent, '| quote statement:', qs > 0, qsC, '| invoice statement for contract:', isC);

  // 6 invoice register: Parent column, building filter, totals
  await m.goto(B + '/invoices'); await m.waitForTimeout(1500);
  if (await m.getByRole('button', { name: 'Classic' }).count()) { await m.getByRole('button', { name: 'Classic' }).first().click(); await m.waitForTimeout(1000); }
  const heads = await m.getByRole('table', { name: 'Invoices found' }).locator('th').allInnerTexts();
  const foot0 = await m.getByRole('table', { name: 'Invoices found' }).locator('tfoot td').first().innerText();
  await m.locator('#cs-Building').fill('larchway'); await m.waitForTimeout(400);
  const foot1 = await m.getByRole('table', { name: 'Invoices found' }).locator('tfoot td').first().innerText().catch(() => 'none');
  const reps = await m.locator('#cs-Sales\\ Rep option').count();
  console.log('6 parent col:', heads.includes('Parent'), '| totals row:', /^Total \(\d+\)$/.test(foot0), '| building filter narrows:', foot0 !== foot1, '| sales rep filter:', reps > 0);
  await m.locator('#cs-Building').fill(''); await m.getByRole('button', { name: 'Modern' }).first().click(); await m.waitForTimeout(500);

  // 7 portal: equipment tab and visit confirmation (dispatch / WO show it)
  const w6 = (await boot()).workOrders.find((w) => w.orgId === 5 && w.kind === 'WO' && !w.closed);
  const start = new Date(Date.now() + 3 * 864e5); start.setUTCHours(17, 0, 0, 0);
  const role = { id: 9901, type: 'Primary Tech', personId: 2, status: 'Assigned', start: start.toISOString(), end: new Date(start.getTime() + 2 * 36e5).toISOString() };
  await fetch(API + '/api/work-orders/' + w6.id, { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...w6, roles: [...w6.roles.filter((r) => r.id !== 9901), role] }) });
  const c = await signin(b, 'customer@plenum.demo', { width: 390, height: 844 });
  await c.goto(B + '/portal'); await c.waitForTimeout(2000);
  const vis = c.getByRole('region', { name: 'Upcoming visits' });
  const visN = await vis.locator('li').count();
  // Confirm every open visit on this work order (seeded visits can also fall in the window, depending on today's date).
  const mine = vis.locator('li', { hasText: '#' + w6.id }).filter({ has: c.getByRole('button', { name: 'Confirm this time' }) });
  for (let i = 0; i < 5 && await mine.count(); i++) { await mine.first().getByRole('button', { name: 'Confirm this time' }).click(); await c.waitForTimeout(1500); }
  const confirmed = Math.min(1, await vis.getByText('Confirmed').count());
  await c.getByRole('button', { name: /Equipment/ }).click(); await c.waitForTimeout(500);
  const units = await c.locator('section[aria-label="Fraser Commons"] li').count();
  const cax = await axe(c);
  const after = (await boot()).workOrders.find((w) => w.id === w6.id).roles.find((r) => r.id === 9901);
  const other = await fetch(API + '/api/portal/visits/' + (await boot()).workOrders.find((w) => w.orgId !== 5 && w.kind === 'WO').id + '/1', { method: 'POST', headers: H(ctok), body: JSON.stringify({ answer: 'confirm' }) });
  await m.goto(B + '/work-orders/view?id=' + w6.id); await m.waitForTimeout(1800);
  await m.getByRole('button', { name: /^Roles/ }).first().click().catch(() => {}); await m.waitForTimeout(400);
  const onWo = await m.getByText('Customer confirmed').count();
  console.log('7 visits:', visN >= 1, '| confirmed:', confirmed, !!after.customerConfirmedAt, after.customerConfirmedStart === role.start, '| other org refused:', other.status, '| equipment units (phone):', units, '| on WO:', onWo > 0, '| axe:', cax.join(',') || 'none');

  // 8 skills include GPP's list; org WO grid has a Type column; possible duplicates
  await m.goto(B + '/work-orders/new'); await m.waitForTimeout(1500);
  const sk = await m.locator('select option', { hasText: 'Warehouse Assistant' }).count();
  await fetch(API + '/api/records/org/90', { method: 'PUT', headers: H(tok), body: JSON.stringify({ id: 90, name: 'Harbourline Property Management Ltd.', category: 'Customer' }) });
  await m.goto(B + '/orgs'); await m.waitForTimeout(1500);
  await m.getByRole('button', { name: /Possible duplicates/ }).click(); await m.waitForTimeout(300);
  const dupRows = await m.locator('tbody tr').count();
  await m.goto(B + '/orgs?id=1'); await m.waitForTimeout(1500);
  const typeCol = await m.locator('section').filter({ hasText: 'Open work orders' }).locator('td.font-mono').count();
  console.log('8 skill Warehouse Assistant offered:', sk > 0, '| duplicate orgs:', dupRows, '| org WO type codes:', typeCol > 0, '| axe org:', (await axe(m)).join(',') || 'none');
  await b.close();
})();
