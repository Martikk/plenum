const { chromium } = require('playwright');
const B = 'http://localhost:3000'; const D = process.argv[2];
async function signin(b, email, pw = 'plenum-demo') {
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); p.on('pageerror', e => console.log('PE', e.message)); p.on('dialog', d => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1500);
  await p.fill('input[type=email]', email); await p.fill('input[type=password]', pw);
  await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); return p;
}
const go = async (p, u) => { await p.goto(B + u); await p.waitForTimeout(2200); };
const note = async (p, text, flag = '') => { await p.fill('input[placeholder*="ote"]', text); await p.selectOption('select[aria-label="Note flag"]', flag); await p.click('div:has(> select[aria-label="Note flag"]) > button'); };
(async () => {
  const b = await chromium.launch();
  // 1 conflict
  const a = await signin(b, 'dispatch@plenum.demo'); const c = await signin(b, 'coordinator@plenum.demo');
  await go(a, '/work-orders/view?id=43015'); await go(c, '/work-orders/view?id=43015');
  await a.locator('textarea').first().fill('MUA-1 not starting – corridor pressurization alarm (dispatcher edit)'); await a.locator('textarea').first().blur(); await a.waitForTimeout(2500);
  await c.locator('textarea').nth(2).fill('Coordinator internal note edit'); await c.locator('textarea').nth(2).blur(); await c.waitForTimeout(3000);
  const toast = await c.getByText(/Someone else .* saved this record/).count();
  console.log('1 conflict detected for stale editor:', toast > 0, '| request now shows A\'s edit:', (await c.locator('textarea').first().inputValue()).includes('dispatcher edit'));
  // 2 rapid edits by one user: no false conflict
  await go(a, '/work-orders/view?id=43015'); await a.click('button:has-text("History")');
  for (let i = 1; i <= 4; i++) await note(a, `Rapid note ${i}`);
  await a.waitForTimeout(4000);
  console.log('2 rapid edits error shown:', await a.getByText(/Someone else/).count(), '| notes saved:', await (async () => { await a.reload(); await a.waitForTimeout(2500); await a.click('button:has-text("History")'); return a.getByText(/Rapid note \d/).count(); })());
  // 3 private notes
  const m = await signin(b, 'manager@plenum.demo'); await go(m, '/work-orders/view?id=43015'); await m.click('button:has-text("History")');
  await note(m, 'Customer disputes last invoice — hold', 'Private'); await m.waitForTimeout(2500);
  await go(a, '/work-orders/view?id=43015'); await a.click('button:has-text("History")');
  console.log('3 dispatcher sees private note:', await a.getByText('Customer disputes last invoice').count(), '| Private option for dispatcher:', await a.locator('select[aria-label="Note flag"] option[value="Private"]').count());
  await note(a, 'Dispatcher note after private'); await a.waitForTimeout(2500);
  await go(m, '/work-orders/view?id=43015'); await m.click('button:has-text("History")');
  console.log('4 private note survived dispatcher save:', await m.getByText('Customer disputes last invoice').count(), '| dispatcher note there:', await m.getByText('Dispatcher note after private').count());
  // 5 admin: staff + login + temp password + forced change
  await go(m, '/admin'); await m.click('button:has-text("Add staff member")');
  const st = m.locator('section:has(h2:has-text("Staff"))');
  await st.locator('input.field').nth(0).fill('Nadia Okafor'); await st.locator('input.field').nth(1).fill('Refrigeration Mechanic');
  await st.locator('button:has-text("Save")').click(); await m.waitForTimeout(2500);
  await m.reload(); await m.waitForTimeout(3000);
  console.log('5 staff persisted:', await m.getByText('Nadia Okafor').count() > 0);
  const lg = m.locator('section:has(h2:has-text("Logins"))');
  await lg.locator('input[type=email]').fill('nadia@northline.example');
  await lg.locator('select').last().selectOption({ index: 1 + (await lg.locator('select').last().locator('option').allInnerTexts()).slice(1).findIndex((t) => t === 'Nadia Okafor') });
  await lg.locator('button:has-text("Create login")').click(); await m.waitForTimeout(2000);
  const temp = await lg.locator('code').first().innerText(); console.log('6 temp password shown:', /^[A-Z][a-z]{5}-\d{4}-[a-z]{4}$/.test(temp));
  const n = await signin(b, 'nadia@northline.example', temp);
  console.log('7 forced change screen:', await n.getByText('Choose your password').count());
  const pw = n.locator('input[type=password]'); await pw.nth(0).fill(temp); await pw.nth(1).fill('Nadia-Real-2026!'); await pw.nth(2).fill('Nadia-Real-2026!');
  await n.click('button:has-text("Save and continue")'); await n.waitForTimeout(4000);
  console.log('8 after change, app loaded:', (await n.getByText(/Good (morning|afternoon|evening)/).count()) + (await n.getByRole('heading', { name: 'My jobs', exact: true }).count()));   // techs land on My jobs (R10)
  // 9 disable
  await go(m, '/admin'); await m.locator('tr:has-text("nadia@northline.example") button[title*="Disable"]').click(); await m.waitForTimeout(1500);
  const r = await m.evaluate(async () => (await fetch('http://localhost:4000/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'nadia@northline.example', password: 'Nadia-Real-2026!' }) })).status);
  console.log('9 disabled login status:', r);
  await m.screenshot({ path: D + '/admin.png', fullPage: true });
  await b.close();
})();
