const { chromium } = require('playwright');
const B = 'http://localhost:3000'; const D = process.argv[2];
async function signin(b, email, next) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PE', e.message)); p.on('dialog', d => d.accept());
  await p.goto(B + (next ?? '/login')); await p.waitForTimeout(1500);
  await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo');
  await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); return p;
}
const go = async (p, u) => { await p.goto(B + u); await p.waitForTimeout(2200); };
(async () => {
  const b = await chromium.launch();
  let m = await signin(b, 'manager@plenum.demo');
  // 1 template → apply
  await go(m, '/contracts/view?id=1006');
  console.log('1 template panel:', await m.getByText('Set all rates from this template').count());
  await m.click('button:has-text("Apply to")'); await m.waitForTimeout(1500);
  console.log('2', await m.getByText(/Rates copied to/).innerText());
  await go(m, '/contracts/view?id=1001'); console.log('3 1001 journeyman:', await m.locator('input.field.num').first().inputValue());
  // 4 edit a contract
  await m.locator('input.field.num').nth(1).fill('105'); await m.click('button:has-text("Save contract")'); await m.waitForTimeout(1500);
  await m.reload(); await m.waitForTimeout(2500); console.log('4 apprentice persisted:', await m.locator('input.field.num').nth(1).inputValue());
  // 5 new contract from template
  await go(m, '/contracts'); await m.click('button:has-text("New contract")'); await m.waitForTimeout(300);
  const sel = m.locator('select.field'); await sel.nth(2).selectOption({ label: 'Cedarpoint Living' });
  console.log('5 template note:', (await m.getByText(/Rates from template|No rates template/).innerText()));
  await m.locator('label:has-text("Cedarpoint – Building A") input').check(); await m.click('button:has-text("Create contract")'); await m.waitForTimeout(2500);
  console.log('6 new contract url:', m.url().split('?')[1], 'journeyman', await m.locator('input.field.num').first().inputValue());
  // 7 fee increase
  await go(m, '/maintenance'); const before = await m.locator('section:has-text("Maintenance fee increase") tbody tr').first().innerText();
  await m.click('button:has-text("Apply increase")'); await m.waitForTimeout(1500);
  console.log('7 fee:', before.replace(/\s+/g, ' '), '|', await m.getByText(/Raised \d+ profile/).innerText());
  // 8 statement
  await go(m, '/orgs?id=4'); await m.click('a:has-text("Statement")'); await m.waitForTimeout(2500);
  console.log('8 statement:', (await m.locator('body').innerText()).match(/Balance due\s*\S+/)?.[0]); await m.screenshot({ path: D + '/statement.png', fullPage: true });
  // 9 merge buildings 103+104
  await go(m, '/buildings'); await m.locator('#b103 button[aria-label="More actions"]').click(); await m.locator('#b103').getByRole('menuitem', { name: /Merge duplicate/ }).click();
  await m.locator('#b103 select').selectOption('104'); await m.locator('#b103 button:has-text("Merge")').last().click(); await m.waitForTimeout(3000);
  console.log('9 merge:', await m.locator('#b103').getByText(/Merged\./).innerText().catch(() => 'no msg'), '| b104 left:', await m.locator('#b104').count());
  // 10 metrics
  await go(m, '/settings'); console.log('10 usage:', (await m.locator('section:has-text("Usage · last 30 days")').innerText()).split('\n').slice(0, 4).join(' | '));
  // 11 notes flags as coordinator
  let c = await signin(b, 'coordinator@plenum.demo');
  await go(c, '/work-orders/view?id=42978'); await c.click('button:has-text("History")');
  const addNote = async (txt, flag) => { await c.fill('input[placeholder*="ote"]', txt); await c.selectOption('select[aria-label="Note flag"]', flag); await c.click('div:has(> select[aria-label="Note flag"]) > button'); await c.waitForTimeout(1200); };
  await addNote('Replacement thermostat warranty registered', 'Public');
  await addNote('Check invoice address with Erin', 'Pending');
  await addNote('Dog on site – call ahead', 'Alert');
  await c.reload(); await c.waitForTimeout(2500);
  console.log('11 alert banner:', await c.locator('[role=alert]').innerText().catch(() => 'none'));
  await go(c, '/'); console.log('12 pending on Today:', (await c.locator('section:has-text("Pending notes")').innerText()).split('\n').slice(0, 2).join(' | '));
  // 13 PM proposal on quote 42994 (Sent)
  await go(c, '/work-orders/view?id=42994');
  await c.locator('label:has-text("proposes a maintenance plan") input').check(); await c.waitForTimeout(800);
  await c.locator('label:has-text("Price / visit") input, div:has(> div:text("Price / visit")) input').first().fill('650').catch(async () => {});
  const price = c.locator('input.field.num').nth(1); await price.fill('650'); await c.click('button:has-text("Save proposal")'); await c.waitForTimeout(1200);
  await c.click('button:has-text("Record approval")'); await c.waitForTimeout(1200);
  await c.click('button:has-text("Create maintenance profile")'); await c.waitForTimeout(2000);
  console.log('13 PM:', await c.getByText(/Converted to a maintenance profile/).innerText().catch(() => 'no'));
  await go(c, '/maintenance'); console.log('14 profile exists:', await c.getByText('PM – Fraser Commons').count());
  // 15 portal shows public note
  const cu = await signin(b, 'customer@plenum.demo'); await cu.waitForTimeout(1500);
  await cu.click('button:has-text("Reports"), a:has-text("Reports")').catch(() => {}); await cu.waitForTimeout(1500);
  const body = await cu.locator('body').innerText();
  console.log('15 portal public note:', body.includes('warranty registered'), '| leaked pending:', body.includes('invoice address'), '| leaked alert:', body.includes('Dog on site'));
  // 16 what's new for dispatcher
  let d = await signin(b, 'dispatch@plenum.demo'); await go(d, '/work-orders/view?id=42978');
  await c.goto(B + '/work-orders/view?id=42978'); await c.waitForTimeout(2000); await c.click('button:has-text("History")');
  await c.fill('input[placeholder*="ote"]', 'Customer called back, all good'); await c.click('div:has(> select[aria-label="Note flag"]) > button'); await c.waitForTimeout(1500);
  await go(d, '/work-orders/view?id=42978'); await d.waitForTimeout(1500);
  console.log('16 whats new:', await d.getByText(/update(s)? since you last opened/).innerText().catch(() => 'none'));
  await d.screenshot({ path: D + '/whatsnew.png' });
  // 17 tech cannot see contract save / fee increase
  const t = await signin(b, 'tech@plenum.demo'); await go(t, '/contracts/view?id=1001');
  console.log('17 tech save btn:', await t.locator('button:has-text("Save contract")').count());
  await b.close();
})();
