// Parity release R9 (work-order editing and fast entry). T-28: move a work order to another building/contract while
// nothing is invoiced (rates follow), per-job rate overrides, void with a reason (hidden from lists, restorable), quote
// from a work order. T-29: material line details (worker, internal note, PST exempt, manual price). T-30: role
// instruction on add and in place, Undo after removing a line. T-50: header "New ▾" + n-shortcuts, building typeahead
// with wildcards, create + assign in ≤ 6 clicks, compact dispatch blocks, contract term and status. axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });

async function signin(b, email) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message));
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}

(async () => {
  const b = await chromium.launch();
  const tok = await login('manager@plenum.demo'); const ttok = await login('tech@plenum.demo');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  const wo = async (id) => { const d = await boot(); return d.workOrders.find((w) => w.id === id) ?? d.voidedWorkOrders.find((w) => w.id === id); };
  const m = await signin(b, 'manager@plenum.demo');

  // 1 header "New ▾" menu and the n-shortcuts
  await m.goto(B + '/'); await m.waitForTimeout(1500);
  await m.getByRole('button', { name: 'New', exact: true }).click(); await m.waitForTimeout(300);
  const items = await m.getByRole('menu', { name: 'New record' }).getByRole('menuitem').allInnerTexts();
  await m.keyboard.press('Escape'); await m.waitForTimeout(200);
  await m.locator('body').click({ position: { x: 5, y: 600 } }); await m.keyboard.press('n'); await m.keyboard.press('b'); await m.waitForTimeout(1500);
  const bDialog = await m.locator('dialog[open]').count();
  console.log('1 menu:', items.map((x) => x.replace(/\s*n [a-z]$/, '')).join(','), '| n b → building form open:', m.url().endsWith('/buildings') && bDialog > 0);

  // 2 create + assign a work order in ≤ 6 clicks, from the dashboard
  await m.goto(B + '/'); await m.waitForTimeout(1500);
  let clicks = 0; const click = async (loc) => { clicks++; await loc.click(); await m.waitForTimeout(400); };
  await click(m.getByRole('button', { name: 'New', exact: true }));
  await click(m.getByRole('menuitem', { name: /Work order/ })); await m.waitForTimeout(1200);
  await m.getByLabel('Find building').fill('harb*tow'); await m.waitForTimeout(400);
  const opts = await m.getByRole('listbox', { name: 'Matching buildings' }).getByRole('option').count();
  await click(m.getByRole('option', { name: /Harbour View Tower/ }));
  await m.getByLabel("What's wrong *").fill('Lobby fan coil rattling');
  if (await m.getByLabel('PO # (required)').count()) await m.getByLabel('PO # (required)').fill('PO-7781');
  await click(m.getByLabel('Assign & schedule now'));
  clicks++; await m.getByLabel('Technician').selectOption({ index: 1 }); await m.waitForTimeout(400);
  const startVal = await m.getByLabel('Start').inputValue();
  await click(m.getByRole('button', { name: 'Create & schedule' })); await m.waitForTimeout(2500);
  const newId = Number(new URL(m.url()).searchParams.get('id'));
  const nw = await wo(newId); const pr = nw?.roles.find((r) => r.type === 'Primary Tech');
  const h = pr?.start ? new Date(pr.start).getHours() : -1;
  console.log('2 created:', !!nw, '| building 102:', nw?.buildingId === 102, '| wildcard matches:', opts, '| assigned:', !!pr?.personId, pr?.status, '| in hours:', h >= 8 && h < 16, '| start prefilled:', /T\d\d:(00|30)$/.test(startVal), '| clicks:', clicks, clicks <= 6);

  // 3 per-job rates: manager overrides journeyman; a tech can't
  await m.goto(B + '/work-orders/view?id=43012'); await m.waitForTimeout(2200);
  await m.getByRole('button', { name: 'Override rates' }).click(); await m.waitForTimeout(300);
  await m.getByLabel('Journeyman $/h').fill('175'); await m.getByRole('button', { name: 'Save rates' }).click(); await m.waitForTimeout(1500);
  const r1 = await wo(43012);
  const tw = await (await fetch(API + '/api/work-orders/43012', { headers: H(tok) })).json();
  const techTry = await fetch(API + '/api/work-orders/43012', { method: 'PUT', headers: H(ttok), body: JSON.stringify({ ...tw, rateOverride: { journeyman: 999 } }) });
  console.log('3 rate override:', JSON.stringify(r1.rateOverride), '| chip:', await m.getByText('Rates for this work order only').count(), '| tech refused:', techTry.status);

  // 4 material details: worker, note, PST exempt, manual price
  await m.getByRole('button', { name: /^Materials/ }).click(); await m.waitForTimeout(600);
  await m.getByRole('button', { name: 'Details' }).first().click(); await m.waitForTimeout(400);
  const g = m.getByRole('group', { name: /^Details for / });
  await g.getByLabel('Worker').selectOption({ index: 1 }); await m.waitForTimeout(300);
  await g.getByLabel('Internal note').fill('Left spare in the mech room'); await g.getByLabel('Internal note').press('Tab'); await m.waitForTimeout(400);
  await g.getByLabel('PST exempt').check(); await m.waitForTimeout(300);
  await g.getByLabel('Override price (each)').fill('42.5'); await g.getByLabel('Internal note').click(); await m.waitForTimeout(1500);
  const m1 = (await wo(43012)).materials[0];
  console.log('4 details:', !!m1.personId, '|', m1.note, '| PST exempt:', m1.pstExempt, '| price:', m1.sellPrice, '| axe:', (await axe(m)).join(',') || 'clean');

  // 5 Undo after removing a material line
  const before = (await wo(43012)).materials.map((x) => x.id);
  await m.getByRole('button', { name: 'Remove' }).first().click(); await m.waitForTimeout(1200);
  const gone = (await wo(43012)).materials.length === before.length - 1;
  await m.getByRole('button', { name: 'Undo' }).click(); await m.waitForTimeout(1500);
  const back = (await wo(43012)).materials.map((x) => x.id);
  console.log('5 undo: removed', gone, '| restored in place:', JSON.stringify(back) === JSON.stringify(before), '| details kept:', (await wo(43012)).materials[0].note === 'Left spare in the mech room');

  // 6 role instruction on add and in place
  await m.getByRole('button', { name: /^Roles/ }).click(); await m.waitForTimeout(600);
  await m.getByLabel('Add role').selectOption('Secondary Tech'); await m.getByLabel('Person').selectOption({ index: 2 });
  await m.getByLabel('Instruction').fill('Bring the long ladder'); await m.getByLabel('Instruction').locator('xpath=ancestor::div[contains(@class,"border-t")][1]').getByRole('button', { name: 'Add', exact: true }).click(); await m.waitForTimeout(1200);
  await m.getByRole('row').filter({ hasText: 'Bring the long ladder' }).getByRole('button', { name: 'Edit', exact: true }).click(); await m.waitForTimeout(300);
  await m.getByLabel('Role instruction').fill('Bring the long ladder and a drop sheet'); await m.getByRole('button', { name: 'Save', exact: true }).click(); await m.waitForTimeout(1500);
  const rr = (await wo(43012)).roles.find((r) => r.type === 'Secondary Tech' && r.instruction);
  console.log('6 instruction:', rr?.instruction);

  // 7 move to another building/contract (no invoice); rates follow; refused once invoiced
  await m.goto(B + '/work-orders/view?id=43021'); await m.waitForTimeout(2200);
  await m.getByRole('button', { name: 'Move', exact: true }).click(); await m.waitForTimeout(300);
  const dlg = m.getByRole('dialog', { name: 'Change building or contract' });
  await dlg.getByLabel('Search buildings').fill('moody'); await m.waitForTimeout(300);
  await dlg.getByRole('button', { name: /Moody Landing/ }).click(); await m.waitForTimeout(300);
  await dlg.getByLabel('Contract').selectOption('1007'); await m.waitForTimeout(300);
  const ratesNote = await dlg.getByText(/Rates change from/).count();
  await dlg.getByRole('button', { name: 'Move work order' }).click(); await m.waitForTimeout(1500);
  const mv = await wo(43021);
  const iw = await (await fetch(API + '/api/work-orders/42970', { headers: H(tok) })).json();
  const forged = await fetch(API + '/api/work-orders/42970', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...iw, buildingId: 101, contractId: 1002 }) });
  await m.goto(B + '/work-orders/view?id=42970'); await m.waitForTimeout(2000);
  console.log('7 moved:', mv.buildingId, mv.contractId, '| rates note:', ratesNote > 0, '| history:', mv.history.some((x) => x.text.startsWith('Moved from')), '| invoiced refused:', forged.status, '| Move disabled:', await m.getByRole('button', { name: 'Move', exact: true }).isDisabled());

  // 8 void with a reason: gone from lists and bootstrap; restore brings it back
  await m.goto(B + '/work-orders/view?id=43027'); await m.waitForTimeout(2200);
  await m.getByRole('button', { name: 'Void', exact: true }).click(); await m.waitForTimeout(300);
  const vd = m.getByRole('dialog', { name: 'Void work order' });
  const needReason = await vd.getByRole('button', { name: 'Void work order' }).isDisabled();
  await vd.getByLabel('Reason (required)').fill('Duplicate call — same unit as #43033'); await vd.getByRole('button', { name: 'Void work order' }).click(); await m.waitForTimeout(2000);
  const d1 = await boot();
  const banner = await m.getByRole('alert').filter({ hasText: 'Voided' }).count();
  await m.goto(B + '/work-orders'); await m.waitForTimeout(2000);
  const listed = (await m.locator('main').innerText()).includes('43027');
  const techBoot = await (await fetch(API + '/api/bootstrap', { headers: H(ttok) })).json();
  console.log('8 voided:', !d1.workOrders.some((w) => w.id === 43027), '| in voided list:', d1.voidedWorkOrders.some((w) => w.id === 43027 && w.voided.reason.startsWith('Duplicate')), '| reason required:', needReason, '| banner:', banner > 0, '| not listed:', !listed, '| tech sees none:', (techBoot.voidedWorkOrders ?? []).length === 0);
  await m.goto(B + '/work-orders/view?id=43027'); await m.waitForTimeout(2000);
  await m.getByRole('button', { name: 'Restore' }).click(); await m.waitForTimeout(2000);
  const d2 = await boot();
  console.log('9 restored:', d2.workOrders.some((w) => w.id === 43027 && !w.voided), '| history:', d2.workOrders.find((w) => w.id === 43027).history.slice(0, 2).map((x) => x.text.split(':')[0]).join(' / '));

  // 10 quote from a work order, linked both ways
  await m.goto(B + '/work-orders/view?id=43024'); await m.waitForTimeout(2200);
  await m.getByRole('button', { name: 'Quote from WO' }).click(); await m.waitForTimeout(2500);
  const qid = Number(new URL(m.url()).searchParams.get('id'));
  const q = await wo(qid); const src = await wo(43024);
  console.log('10 quote:', q?.kind, q?.quoteStatus, '| same site:', q?.buildingId === src.buildingId, '| linked:', q?.previousWoId === 43024, src.quoteId === qid, '| header link:', await m.getByRole('link', { name: 'from WO #43024' }).count());

  // 11 overview order, contract term chip, compact dispatch, axe
  await m.goto(B + '/work-orders/view?id=43012'); await m.waitForTimeout(2200);
  const labels = await m.locator('main .label').allInnerTexts();
  const order = ['Customer request', 'Work performed', 'Internal instructions', 'PO #', 'Bill type', 'Urgency', 'Equipment'].map((x) => labels.findIndex((l) => l.trim().startsWith(x)));
  console.log('11 overview order:', order.every((v, i) => v >= 0 && (i === 0 || v > order[i - 1])), '| axe:', (await axe(m)).join(',') || 'clean');
  await m.goto(B + '/contracts/view?id=1001'); await m.waitForTimeout(1800);
  const term = await m.getByLabel('Contract term').innerText();
  await m.goto(B + '/dispatch'); await m.waitForTimeout(2200);
  const h0 = await m.locator('a[href^="/work-orders/view"][draggable]').first().boundingBox().catch(() => null);
  await m.getByRole('button', { name: 'Compact' }).click(); await m.waitForTimeout(600);
  const h1 = await m.locator('a[href^="/work-orders/view"][draggable]').first().boundingBox().catch(() => null);
  console.log('12 contract:', /^(Active|Ends soon|Expired|Inactive)/.test(term), /Term:/.test(term), '| compact shorter:', !!h0 && !!h1 && h1.height < h0.height, '| dispatch axe:', (await axe(m)).join(',') || 'clean');
  await m.goto(B + '/work-orders/new'); await m.waitForTimeout(1500);
  await m.getByLabel('Assign & schedule now').check(); await m.waitForTimeout(300);
  console.log('13 new WO axe:', (await axe(m)).join(',') || 'clean');
  await b.close();
})();
