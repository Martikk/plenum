// Parity release R12 (design polish, design-review D-15…D-21): QuickBooks export behind one button on the review page;
// reports show n on rates, a "My queues" table, a compact comparison when there's no prior data and keyboard-reachable
// scroll areas; Merge duplicate in a "⋯" menu and tonnage in tons (TR); Classic counts of the filtered set and a
// Quoted / Invoiced totals row; Classic building civic address, parent building, belts and History & Files; empty lists
// offer "Clear filters"; axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p, rules) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async (r) => (await window.axe.run(document, { runOnly: r ? r : { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id), rules); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
async function signin(b, email, viewport = { width: 1440, height: 900 }) {
  const ctx = await b.newContext({ viewport });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}
const layout = async (p, l) => { const g = p.getByRole('group', { name: 'Page layout' }); if (await g.count()) { await g.getByRole('button', { name: l }).click(); await p.waitForTimeout(600); } };

(async () => {
  const b = await chromium.launch();
  const tok = await login('manager@plenum.demo');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  const m = await signin(b, 'manager@plenum.demo');

  // 1 D-15 QuickBooks export behind a button; D-21 empty invoice chip names the status and offers Clear filters
  await m.goto(B + '/invoices'); await m.waitForTimeout(1800); await layout(m, 'Modern');
  const qb = m.getByRole('button', { name: /^QuickBooks Online \(\d+\)/ });
  const before = await m.getByRole('region', { name: 'QuickBooks Online export' }).count();
  const exp0 = await qb.getAttribute('aria-expanded');
  await qb.click(); await m.waitForTimeout(300);
  const after = await m.getByRole('region', { name: 'QuickBooks Online export' }).count();
  const queueFirst = await m.evaluate(() => { const q = document.querySelector('[aria-label="QuickBooks Online export"]'); const chips = [...document.querySelectorAll('button')].find((x) => /Review queue/.test(x.textContent)); return !!q && !!chips && !!(q.compareDocumentPosition(chips) & Node.DOCUMENT_POSITION_FOLLOWING); });
  await m.getByRole('button', { name: /^Hide/ }).click(); await m.waitForTimeout(200);
  await m.getByRole('button', { name: /^Changes Reqd/ }).click(); await m.waitForTimeout(300);
  const emptyMsg = await m.getByText('No invoices in Changes Reqd.').count();
  await m.getByRole('button', { name: 'Clear filters' }).click(); await m.waitForTimeout(300);
  const allRows = await m.getByRole('button', { name: /^All\b/ }).first().getAttribute('aria-pressed');
  console.log('1 QuickBooks block before / after open:', before, after, '| collapsed:', exp0, '| open above the queue:', queueFirst, '| empty chip:', emptyMsg, '| cleared to All:', allRows, '| axe:', (await axe(m)).join(',') || 'none');

  // 2 D-16 reports: win rate n, My queues, compact comparison, focusable scroll areas at 375 px
  await m.goto(B + '/reports'); await m.waitForTimeout(3000);
  const win = (await m.getByRole('link', { name: /^Quote win rate/ }).innerText()).replace(/\s+/g, ' ');
  const q = m.getByRole('table', { name: 'My queues' });
  const qRows = (await q.locator('tbody tr').allInnerTexts()).map((x) => x.split('\t')[0]);
  const qTotals = (await q.locator('tbody tr').allInnerTexts()).filter((x) => /^Work orders /.test(x)).map((x) => Number(x.trim().split('\t').pop()));
  const w = (await boot()).workOrders;
  const openWO = w.filter((x) => x.kind === 'WO' && !x.closed).length;
  const cmp = await m.getByText(/^Compared with the previous/).count() + await m.getByText(/^No work in the previous/).count();
  const ph = await signin(b, 'manager@plenum.demo', { width: 375, height: 812 });
  await ph.goto(B + '/reports'); await ph.waitForTimeout(3500);
  const scroll375 = await axe(ph, ['scrollable-region-focusable']);
  await ph.goto(B + '/reports?tab=maintenance'); await ph.waitForTimeout(2500);
  const scrollM = await axe(ph, ['scrollable-region-focusable']);
  console.log('2 win rate tile:', /\d+% \d+ of \d+ decided|— no quotes decided/.test(win.replace(/Quote win rate /, '')), '| My queues:', qRows.join(','), '| WO totals add up:', qTotals.reduce((a, x) => a + x, 0) === openWO, '| comparison shown once:', cmp, '| phone scroll areas:', scroll375.join(',') || 'ok', scrollM.join(',') || 'ok', '| axe:', (await axe(m)).join(',') || 'none');

  // 3 D-17 Merge duplicate lives in "⋯"; Escape closes; tonnage in tons
  await m.goto(B + '/buildings'); await m.waitForTimeout(1500); await layout(m, 'Modern');
  const mergeBtns = await m.getByRole('button', { name: 'Merge duplicate' }).count();
  const menus = await m.getByRole('button', { name: 'More actions' }).count();
  await m.locator('#b103').getByRole('button', { name: 'More actions' }).click(); await m.waitForTimeout(200);
  const items = await m.getByRole('menuitem').allInnerTexts();
  const exp = await m.locator('#b103').getByRole('button', { name: 'More actions' }).getAttribute('aria-expanded');
  await m.keyboard.press('Escape'); await m.waitForTimeout(200);
  const closed = await m.getByRole('menu').count();
  await m.locator('#b103').getByRole('button', { name: 'More actions' }).click(); await m.getByRole('menuitem', { name: /Merge duplicate/ }).click(); await m.waitForTimeout(200);
  const form = await m.locator('#b103').getByLabel('Duplicate building to fold into this one').count();
  await m.goto(B + '/equipment?id=506'); await m.waitForTimeout(1800);
  const ton = await m.getByText(/\d tons \(TR\)/).count();
  console.log('3 merge buttons on the list:', mergeBtns, '| ⋯ menus:', menus > 0, '| menu:', items.join(','), exp, '| Escape closes:', closed === 0, '| merge form opens:', form, '| tonnage in tons:', ton > 0);

  // 4 D-19 Classic: heading counts the filtered set; WO search totals Quoted / Invoiced
  await m.goto(B + '/quotes'); await m.waitForTimeout(1500); await layout(m, 'Classic (GPP)');
  const head = await m.locator('h1').first().innerText();
  const n = Number(head.match(/\((\d+)\)/)?.[1]);
  const shown = await m.locator('#classic-results tbody tr').count();
  const quotes = w.filter((x) => x.kind === 'QO').length;
  const foot = await m.locator('#classic-results tfoot td').allInnerTexts();
  const hs = await m.locator('#classic-results thead th').allInnerTexts();
  const qi = hs.findIndex((x) => x.trim() === 'Quoted'); const ii = hs.findIndex((x) => x.trim() === 'Invoiced');
  const sumQ = (await m.locator(`#classic-results tbody tr td:nth-child(${qi + 1})`).allInnerTexts()).reduce((a, x) => a + (Number(x.replace(/[$,]/g, '')) || 0), 0);
  console.log('4 heading counts quotes:', n === quotes && n === shown, '| totals row:', foot[0], '| Quoted total matches rows:', Math.abs(Number(foot[qi].replace(/[$,]/g, '')) - sumQ) < 1, '| Invoiced total:', /^\$[\d,]+\.\d\d$/.test(foot[ii]));

  // 5 D-20 Classic building: civic address, parent, belts, History & Files; server checks
  await m.goto(B + '/buildings?id=104'); await m.waitForTimeout(1800);
  await m.getByLabel('Extra Addr').fill('Rear entrance, 1520 Cedar Lane'); await m.getByLabel('Province').selectOption('BC');
  await m.getByLabel('Postal Code').fill('12345'); await m.waitForTimeout(150);
  const bad = await m.getByRole('alert').filter({ hasText: 'Postal code' }).count(); const saveOff = await m.getByRole('button', { name: 'Save' }).isDisabled();
  await m.getByLabel('Postal Code').fill('v7j1a4'); await m.getByLabel('Parent Bldg').selectOption('103'); await m.getByLabel('Belts Included').check();
  await m.getByRole('button', { name: 'Save' }).click(); await m.waitForTimeout(2000);
  const b104 = (await boot()).buildings.find((x) => x.id === 104);
  await m.getByRole('tab', { name: /History & Files/ }).click(); await m.waitForTimeout(800);
  const files = await m.getByRole('region', { name: 'Site files & notes' }).count();
  const b103 = (await boot()).buildings.find((x) => x.id === 103);
  const self = await fetch(API + '/api/records/building/104', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...b104, parentBuildingId: 104 }) });
  const loop = await fetch(API + '/api/records/building/103', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...b103, parentBuildingId: 104 }) });
  const ghost = await fetch(API + '/api/records/building/104', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...b104, parentBuildingId: 9999 }) });
  const badPost = await fetch(API + '/api/records/building/104', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...b104, postal: 'ABC' }) });
  const cax = await axe(m);
  await layout(m, 'Modern'); await m.waitForTimeout(800);
  const modern = await m.getByText(/part of Cedarpoint – Building A/).count();
  console.log('5 bad postal flagged:', bad, saveOff, '| saved:', b104.extraAddress, b104.province, b104.postal, b104.parentBuildingId, b104.beltsIncluded, '| History & Files:', files, '| refused self / loop / missing / postal:', self.status, loop.status, ghost.status, badPost.status, '| modern shows parent:', modern, '| axe:', cax.join(',') || 'none');

  // 6 D-21 empty lists recover with Clear filters
  await m.goto(B + '/work-orders?q=zzzz'); await m.waitForTimeout(1500);
  const wEmpty = await m.getByText('No work orders match these filters.').count();
  await m.getByRole('button', { name: 'Clear filters' }).click(); await m.waitForTimeout(400);
  const wRows = await m.locator('tbody tr').count();
  await m.goto(B + '/buildings'); await m.waitForTimeout(1500);
  await m.getByPlaceholder(/Name, address/).fill('zzzz'); await m.waitForTimeout(300);
  const bEmpty = await m.getByText('No buildings match these filters.').count();
  await m.getByRole('button', { name: 'Clear filters' }).click(); await m.waitForTimeout(300);
  const bCards = await m.locator('[id^="b1"]').count();
  await m.goto(B + '/contracts'); await m.waitForTimeout(1500);
  await m.getByLabel('Find contract').fill('zzzz'); await m.waitForTimeout(300);
  const cEmpty = await m.getByText('No contracts match these filters.').count();
  await m.getByRole('button', { name: 'Clear filters' }).click(); await m.waitForTimeout(300);
  const cRows = await m.locator('tbody tr').count();
  await m.goto(B + '/orgs'); await m.waitForTimeout(1500); await layout(m, 'Classic (GPP)');
  await m.getByRole('search').locator('input').first().fill('zzzz'); await m.waitForTimeout(300);
  const clEmpty = await m.getByText('Nothing matches.').count();
  await m.getByRole('button', { name: 'Clear filters' }).click(); await m.waitForTimeout(300);
  const clRows = await m.locator('#classic-results tbody tr').count();
  await layout(m, 'Modern');
  console.log('6 work orders empty → cleared:', wEmpty, wRows > 0, '| buildings:', bEmpty, bCards, '| contracts:', cEmpty, cRows, '| classic search:', clEmpty, clRows > 0);
  await b.close();
})();
