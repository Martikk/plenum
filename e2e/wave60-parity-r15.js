// Parity release R15 (P3 buildings, equipment, work orders): equipment horsepower, notes and moving a unit to another
// building (office only); equipment print report; building description, Nearby buildings / work (5 km), street #,
// province, parent org, sales rep, contacts and duplicates filters; WO search C/O org, parent org, invoice
// (has / none / progress), maint run, nearby; clear a role's assignee (undo); copy a material line; equipment filter
// and sort on large work orders; quotes / show all in previous work; field report warns when no equipment; axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const layout = async (p, l) => { const g = p.getByRole('group', { name: 'Page layout' }); const btn = (await g.count()) ? g.getByRole('button', { name: l }) : p.getByRole('button', { name: l === 'Classic' ? 'Classic (GPP)' : l, exact: true }); if (await btn.count()) { await btn.first().click(); await p.waitForTimeout(600); } };

(async () => {
  const tok = await login('manager@plenum.demo'); const ttok = await login('tech@plenum.demo');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  const put = (path, body, t = tok) => fetch(API + path, { method: 'PUT', headers: H(t), body: JSON.stringify(body) });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const m = await ctx.newPage(); m.on('pageerror', (e) => console.log('PE', e.message)); m.on('dialog', (d) => d.accept());
  await m.goto(B + '/login'); await m.waitForTimeout(1200); await m.fill('input[type=email]', 'manager@plenum.demo'); await m.fill('input[type=password]', 'plenum-demo'); await m.click('button:has-text("Sign in")'); await m.waitForTimeout(2500);
  // Modern shows "N results", Classic "Search Results (1 to N of N)": report just N.
  const count = async () => { const t = (await m.locator('span:has-text("result"), :text("Search Results")').first().innerText()).trim(); return Number((t.match(/of (\d+)\)/) ?? t.match(/^(\d+) result/) ?? [0, -1])[1]); };

  // 1 equipment horsepower, notes and building (office); the API refuses a tech moving it and a bad horsepower
  { const x = (await boot()).equipment.find((y) => y.id === 506); delete x.hp; delete x.notes; await put('/api/records/equipment/506', { ...x, buildingId: 105 }); }
  await m.goto(B + '/equipment?id=506'); await m.waitForTimeout(2500); await layout(m, 'Modern');
  const specs = m.locator('section').filter({ has: m.getByRole('heading', { name: /Specifications/ }) });
  await specs.getByRole('button', { name: 'Edit' }).click();
  await specs.getByLabel('Horsepower').fill('7.5'); await specs.getByLabel('Equipment notes').fill('Belt guard missing on the supply fan');
  await specs.getByLabel('Building').selectOption('106');
  await specs.getByRole('button', { name: 'Save' }).click(); await m.waitForTimeout(2000);
  let e = (await boot()).equipment.find((x) => x.id === 506);
  const techMove = (await put('/api/records/equipment/506', { ...e, buildingId: 105 }, ttok)).status;
  const badHp = (await put('/api/records/equipment/506', { ...e, hp: -2 })).status;
  const back = (await put('/api/records/equipment/506', { ...e, buildingId: 105 })).status;
  console.log('1 equipment:', e.hp, e.buildingId, e.notes, '| shown:', await specs.getByText('7.5 hp').count() > 0, '| tech move:', techMove, '| bad hp:', badHp, '| office move back:', back);
  await m.goto(B + '/search?e=equipment&f.hp.from=5&f.notes=belt%20guard'); await m.waitForTimeout(2500);
  console.log('2 equipment search:', await count(), '| axe:', (await axe(m)).join(',') || 'clean');

  // 3 equipment print report
  await m.goto(B + '/equipment?id=506'); await m.waitForTimeout(2000); await layout(m, 'Modern');
  await m.getByRole('link', { name: 'Print report' }).first().click(); await m.waitForTimeout(2500);
  console.log('3 print:', m.url().replace(B, ''), '| title:', await m.getByText('Equipment', { exact: true }).count() > 0, '| hp:', await m.getByRole('row', { name: /Horsepower 7.5/ }).count(), '| notes:', await m.getByText('Belt guard missing on the supply fan').count(), '| axe:', (await axe(m)).join(',') || 'clean');

  // 4 building description (Classic), shown on the card, searchable; validated by the API (reset first so reruns save)
  { const x = (await boot()).buildings.find((y) => y.id === 101); delete x.description; await put('/api/records/building/101', x); }
  await m.goto(B + '/buildings?id=101'); await m.waitForTimeout(2500); await layout(m, 'Classic');
  await m.getByLabel('Bldg Desc').fill('14-storey residential tower, two rooftop units'); await m.getByRole('button', { name: 'Save' }).first().click(); await m.waitForTimeout(2000);
  const b101 = (await boot()).buildings.find((x) => x.id === 101);
  const badDesc = (await put('/api/records/building/101', { ...b101, description: 'x'.repeat(1001) })).status;
  await layout(m, 'Modern'); await m.waitForTimeout(800);
  const onCard = await m.getByText('14-storey residential tower, two rooftop units').count();
  await m.goto(B + '/search?e=building&f.desc=rooftop'); await m.waitForTimeout(2500);
  console.log('4 description:', b101.description, '| card:', onCard > 0, '| bad:', badDesc, '| search:', await count());

  // 5 building filters: nearby (5 km), street # range, parent org, duplicates, contacts
  await m.goto(B + '/buildings?id=101'); await m.waitForTimeout(2000); await layout(m, 'Classic');
  await m.getByRole('link', { name: 'Nearby buildings' }).click(); await m.waitForTimeout(2500);
  const near = await count(); const nearUrl = m.url().replace(B, '');
  await m.goto(B + '/search?e=building&f.streetNo.from=1&f.streetNo.to=99999'); await m.waitForTimeout(2000); const st = await count();
  await m.goto(B + '/search?e=building&f.parentOrg=1'); await m.waitForTimeout(2000); const par = await count();
  await m.goto(B + '/search?e=building&f.dups=yes'); await m.waitForTimeout(2000); const dups = await count();
  await m.goto(B + '/search?e=building&f.contacts=yes'); await m.waitForTimeout(2000); const ct = await count();
  console.log('5 nearby:', nearUrl, near, '| street #:', st, '| parent org:', par, '| duplicates:', dups, '| contacts:', ct, '| axe:', (await axe(m)).join(',') || 'clean');

  // 6 work order search: invoice has / none / progress, nearby open work, parent org
  await m.goto(B + '/search?e=wo&f.invoice=progress'); await m.waitForTimeout(2500);
  const prog = await m.getByRole('link', { name: '43018', exact: true }).count();
  await m.goto(B + '/search?e=wo&f.near=101&f.open=yes'); await m.waitForTimeout(2000); const nearWo = await count();
  await m.goto(B + '/search?e=wo&f.parentOrg=1'); await m.waitForTimeout(2000); const parWo = await count();
  console.log('6 WO search: progress has 43018:', prog > 0, '| nearby open:', nearWo, '| parent org:', parWo);

  // 7 clear a role's assignee: back to Posted, person removed, undo puts them back
  await m.goto(B + '/work-orders/view?id=43015'); await m.waitForTimeout(2000); await layout(m, 'Modern');
  await m.getByRole('button', { name: /^Roles/ }).first().click(); await m.waitForTimeout(500);
  await m.getByRole('button', { name: 'Clear', exact: true }).first().click(); await m.waitForTimeout(1500);
  let r = (await boot()).workOrders.find((w) => w.id === 43015).roles.find((x) => x.id === 9003);
  const cleared = `${r.personId ?? 'none'} ${r.status}`;
  await m.getByRole('button', { name: 'Undo' }).first().click(); await m.waitForTimeout(1500);
  r = (await boot()).workOrders.find((w) => w.id === 43015).roles.find((x) => x.id === 9003);
  console.log('7 clear assignee:', cleared, '| undone:', r.personId, r.status);

  // 8 copy a material line
  { const w = (await boot()).workOrders.find((x) => x.id === 43015); if (w.materials.some((x) => x.item === 'Contactor 40A R15')) await put('/api/work-orders/43015', { ...w, materials: w.materials.filter((x) => x.item !== 'Contactor 40A R15') }); await m.reload(); await m.waitForTimeout(2000); }
  await m.getByRole('button', { name: /^Materials/ }).first().click(); await m.waitForTimeout(500);
  await m.getByLabel('Item').fill('Contactor 40A R15'); await m.getByLabel('Unit cost').fill('42'); await m.getByLabel('Item').locator('xpath=ancestor::div[contains(@class,"bg-sunken")][1]').getByRole('button', { name: 'Add', exact: true }).click(); await m.waitForTimeout(1200);
  await m.getByRole('button', { name: 'Copy Contactor 40A R15' }).first().click(); await m.waitForTimeout(1500);
  const mats = (await boot()).workOrders.find((w) => w.id === 43015).materials.filter((x) => x.item === 'Contactor 40A R15');
  console.log('8 copy line:', mats.length, mats.map((x) => x.unitCost).join(','), '| distinct ids:', new Set(mats.map((x) => x.id)).size, '| axe:', (await axe(m)).join(',') || 'clean');

  // 9 equipment filter and sort on a large work order
  await m.goto(B + '/work-orders/view?id=43012'); await m.waitForTimeout(2500); await layout(m, 'Modern');
  const box = m.getByLabel('Filter equipment').first();
  const before = await box.count();
  const d9 = await boot(); const firstType = d9.equipment.find((x) => x.id === d9.workOrders.find((w) => w.id === 43012).equipmentIds[0]).type;
  if (before) { await box.fill(firstType); await m.waitForTimeout(500); await m.getByLabel('Sort equipment').first().selectOption('tag'); }
  console.log('9 equipment filter:', before > 0, '| sort options:', await m.getByLabel('Sort equipment').first().locator('option').count());

  // 10 previous work: quotes toggle and show all
  const pw = m.locator('.card').filter({ has: m.getByRole('heading', { name: /Previous work here/ }) }).first();
  const kinds = await pw.getByRole('group', { name: 'Show' }).count();
  if (kinds) { await pw.getByRole('button', { name: 'Quotes' }).click(); await m.waitForTimeout(400); }
  console.log('10 previous work:', await pw.count() > 0, '| kind toggle:', kinds > 0, '| quotes pressed:', kinds ? await pw.getByRole('button', { name: 'Quotes' }).getAttribute('aria-pressed') : 'n/a');

  // 11 field report warns when the work order has no equipment
  const noEq = (await boot()).workOrders.find((w) => w.kind === 'WO' && !w.voided && w.equipmentIds.length === 0);
  await m.goto(B + `/print?doc=wo&id=${noEq.id}`); await m.waitForTimeout(2000);
  const warn = await m.getByRole('note').filter({ hasText: 'No equipment is on this work order' }).count();
  await m.goto(B + '/print?doc=wo&id=43012'); await m.waitForTimeout(2000);
  console.log('11 report warning:', warn, '| with equipment:', await m.getByRole('note').filter({ hasText: 'No equipment' }).count());

  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
