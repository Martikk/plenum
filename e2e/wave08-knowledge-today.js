const { chromium } = require('playwright');
const B = 'http://localhost:3000'; const D = process.argv[2];
async function signin(b, email, mobile) {
  const ctx = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PE', e.message)); p.on('dialog', d => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1500);
  await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo');
  await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); return p;
}
const go = async (p, u) => { await p.goto(B + u); await p.waitForTimeout(2200); };
(async () => {
  const b = await chromium.launch();
  const d = await signin(b, 'dispatch@plenum.demo');
  console.log('1 tech status rows:', await d.locator('section:has-text("Technicians now") tbody tr').count(), '| activity items:', await d.locator('section:has-text("Activity") li').count());
  await d.screenshot({ path: D + '/today.png', fullPage: true });
  // hotkeys
  await d.keyboard.press('g'); await d.keyboard.press('d'); await d.waitForTimeout(1500); console.log('2 g d →', d.url().replace(B, ''));
  await d.keyboard.press('Shift+?'); await d.waitForTimeout(300); console.log('3 help dialog:', await d.locator('[aria-label="Keyboard shortcuts"]').count()); await d.keyboard.press('Escape');
  // buildings search
  await go(d, '/buildings'); await d.fill('input[placeholder*="access notes"]', 'kingsway'); console.log('4 buildings kingsway:', await d.locator('span:has-text(" of ")').first().innerText());
  // load in picker
  await go(d, '/work-orders/view?id=43030'); await d.click('button:has-text("Roles")'); await d.locator('select').filter({ hasText: 'Secondary Tech' }).first().selectOption('Secondary Tech').catch(() => {});
  console.log('5 picker option:', (await d.locator('option:has-text("this wk")').first().innerText().catch(() => 'none')));
  // site articles on Larchway WO
  console.log('6 site notes on WO:', await d.getByText('Site notes').count(), await d.getByText('The Larchway – boiler room access').count());
  // knowledge: tech reads, office writes
  await go(d, '/knowledge'); console.log('7 kb articles:', await d.locator('a[href^="/knowledge?id="]').count());
  await d.click('a:has-text("New article")'); await d.waitForTimeout(800);
  await d.locator('input.field').first().fill('Fraser Commons – parking'); await d.locator('textarea').fill('Visitor parking P2, stalls 40–44. Sign in at security.');
  await d.locator('input[placeholder*="safety"]').fill('site, Fraser Commons'); await d.click('button:has-text("Save")'); await d.waitForTimeout(2000);
  console.log('8 saved article url:', d.url().replace(B, ''));
  const t = await signin(b, 'tech@plenum.demo', true); await go(t, '/knowledge');
  console.log('9 tech sees:', await t.getByText('Fraser Commons – parking').count(), '| new button for tech:', await t.locator('a:has-text("New article")').count());
  await go(t, '/work-orders/view?id=42978'); console.log('10 site note on Fraser WO:', await t.getByText('Fraser Commons – parking').count());
  // manager: budget + reports
  const m = await signin(b, 'manager@plenum.demo'); await go(m, '/contracts/view?id=1005');
  console.log('11 budget:', (await m.locator('div.card:has-text("Budget")').first().innerText()).replace(/\s+/g, ' ').slice(0, 140));
  await go(m, '/reports'); console.log('12 pipeline:', (await m.locator('section:has-text("Billing pipeline")').innerText()).split('\n').slice(2, 6).join(' | '));
  console.log('13 PM health rows:', await m.locator('section:has-text("Maintenance health") tbody tr').count());
  await m.locator('header button:has(svg.lucide-bell)').first().click().catch(() => {}); await m.waitForTimeout(500);
  console.log('14 budget notification:', await m.getByText(/of budget/).count());
  await b.close();
})();
