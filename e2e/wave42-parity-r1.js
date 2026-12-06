// Parity release R1: skip link (T-47); New building from the list and inline on a new WO (T-2); add/remove buildings on
// an existing contract (T-3); quote price override with server rules (T-4); 24-hour schedule board opening at 06:00
// (T-5); all 11 service types on a new contract (T-6); quote validity from validUntil, never "Valid 30 days" (T-7);
// WO header invoice button builds the final invoice and then reopens it (T-44); axe on the new dialogs.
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
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  const m = await signin(b, 'manager@plenum.demo');

  // 1 skip link: first Tab, Enter moves focus to <main>
  await m.goto(B + '/work-orders'); await m.waitForTimeout(1500);
  await m.keyboard.press('Tab');
  const first = await m.evaluate(() => document.activeElement?.textContent);
  await m.keyboard.press('Enter'); await m.waitForTimeout(300);
  console.log('1 skip link:', first, '→', await m.evaluate(() => document.activeElement?.id));

  // 2 New building from the list: required fields, then created and synced
  await m.goto(B + '/buildings'); await m.waitForTimeout(1500);
  await m.getByRole('button', { name: 'New building' }).click();
  const dlg = m.getByRole('dialog', { name: 'New building' });
  await dlg.getByRole('button', { name: 'Create building' }).click();
  console.log('2 empty:', await dlg.getByRole('alert').allTextContents(), '| axe:', (await axe(m)).join(',') || 'clean');
  await dlg.getByLabel('Building name *').fill('Test Tower R1'); await dlg.getByLabel('Customer *').selectOption('3');
  await dlg.getByLabel('Street address').fill('100 Example St'); await dlg.getByLabel('City').fill('Burnaby');
  await dlg.getByRole('button', { name: 'Create building' }).click(); await m.waitForTimeout(2500);
  const nb = (await boot()).buildings.find((x) => x.name === 'Test Tower R1');
  console.log('3 created:', await m.getByText('Test Tower R1').count() > 0, '| synced:', !!nb, nb && nb.orgId, nb && nb.city);

  // 4 inline on a new work order: the new building becomes the selected one
  await m.goto(B + '/work-orders/new'); await m.waitForTimeout(1500);
  await m.getByRole('button', { name: 'New building' }).click();
  const d2 = m.getByRole('dialog', { name: 'New building' });
  await d2.getByLabel('Building name *').fill('Inline Site R1'); await d2.getByLabel('Customer *').selectOption('3');
  await d2.getByRole('button', { name: 'Create building' }).click(); await m.waitForTimeout(800);
  const sel = await m.locator('select').first().evaluate((el) => el.options[el.selectedIndex].text);
  console.log('4 inline selected:', sel.startsWith('Inline Site R1'));

  // 5 contract buildings: add one of the customer's buildings, remove it again; dispatcher can't (403)
  await m.goto(B + '/contracts/view?id=1007'); await m.waitForTimeout(1500);
  const sec = m.getByRole('region', { name: 'Buildings' });
  await sec.getByLabel('Add building').selectOption('103'); await sec.getByRole('button', { name: 'Add' }).click(); await m.waitForTimeout(2000);
  console.log('5 added:', (await boot()).contracts.find((c) => c.id === 1007).buildingIds.join(','), '| axe:', (await axe(m)).join(',') || 'clean');
  await sec.getByRole('button', { name: /^Remove .* from this contract$/ }).last().click(); await m.waitForTimeout(2000);
  const c7 = (await boot()).contracts.find((c) => c.id === 1007);
  const dtok = await login('dispatch@plenum.demo');
  const dres = await fetch(API + '/api/contracts/1007', { method: 'PUT', headers: H(dtok), body: JSON.stringify({ ...c7, buildingIds: [108, 104] }) });
  console.log('6 removed:', c7.buildingIds.join(','), '| dispatcher:', dres.status);

  // 7 quote price override: shown to customer price, used on the PDF; tech refused by the server
  await m.goto(B + '/work-orders/view?id=42997'); await m.waitForTimeout(1800);
  const ov = m.getByLabel('Quoted price (override)');
  await ov.fill('4850'); await ov.press('Enter'); await m.waitForTimeout(2000);
  const q = (await boot()).workOrders.find((w) => w.id === 42997);
  console.log('7 override:', q.quotedSellOverride, '| shown:', await m.getByText('Customer sees $4,850.00', { exact: false }).count());
  await m.goto(B + '/print?doc=quote&id=42997'); await m.waitForTimeout(1500);
  const qtxt = await m.locator('body').innerText();
  // the demo tech is a senior tech who may send quotes; the "not allowed" case is in the rules unit test
  const cres = await fetch(API + '/api/work-orders/42997', { method: 'PUT', headers: H(await login('customer@plenum.demo')), body: JSON.stringify({ ...q, quotedSellOverride: 1 }) });
  console.log('8 pdf uses it:', /4,850\.00/.test(qtxt), '| no "Valid 30 days":', !/Valid 30 days/.test(qtxt), '| customer:', cres.status);

  // 9 quote with a validity date shows it on the PDF
  await m.goto(B + '/print?doc=quote&id=42994'); await m.waitForTimeout(1500);
  console.log('9 valid until:', /Valid until /.test(await m.locator('body').innerText()));

  // 10 schedule board covers 24 hours and opens at 06:00
  await m.goto(B + '/dispatch'); await m.waitForTimeout(2000);
  const board = m.getByRole('region', { name: 'Schedule board, 24 hours' });
  console.log('10 board:', await board.getByText('00:00', { exact: true }).count(), await board.getByText('23:00', { exact: true }).count(), '| scrolled:', (await board.evaluate((el) => el.scrollLeft)) > 0);

  // 11 new contract offers the 11 service types
  await m.goto(B + '/contracts'); await m.waitForTimeout(1500);
  await m.getByRole('button', { name: 'New contract' }).click(); await m.waitForTimeout(500);
  console.log('11 service types:', await m.locator('select:has(option[value="Training"]), select:has(option:text-is("Training"))').first().locator('option').count());

  // 12 WO header: Create invoice builds the final invoice; the same button then opens it
  await m.goto(B + '/work-orders/view?id=43012'); await m.waitForTimeout(1800);
  await m.getByRole('button', { name: 'Create invoice' }).first().click(); await m.waitForTimeout(2500);
  const openId = Number(new URL(m.url()).searchParams.get('open'));
  const inv = (await boot()).invoices.find((i) => i.id === openId);
  await m.goto(B + '/work-orders/view?id=43012'); await m.waitForTimeout(1800);
  console.log('12 invoice:', inv && inv.woId, inv && inv.lines[0].description, '| button now:', await m.getByRole('button', { name: `Open invoice ${openId}` }).count() > 0);

  await b.close();
})();
