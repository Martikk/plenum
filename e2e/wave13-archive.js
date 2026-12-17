// Large history: only active work orders load at sign-in; older ones arrive on demand.
// Needs the 6,000 generated archive work orders (see e2e/README.md → "Large history").
const { chromium } = require('playwright');
const B = 'http://localhost:3000';
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  p.on('pageerror', e => console.log('PE', e.message));
  await p.goto(B + '/login'); await p.waitForTimeout(1500);
  await p.fill('input[type=email]', 'manager@plenum.demo'); await p.fill('input[type=password]', 'plenum-demo');
  const t0 = Date.now(); await p.click('button:has-text("Sign in")'); await p.getByText(/Good (morning|afternoon|evening)/).waitFor();
  console.log('1 signed in and Today rendered in', Date.now() - t0, 'ms | WOs in memory:', await p.evaluate(() => (dispatchEvent(new Event('pagehide')), JSON.parse(localStorage.getItem('plenum-demo-v1'))).state.workOrders.length));
  await p.goto(B + '/work-orders/view?id=104242'); await p.waitForTimeout(3000);
  console.log('2 old WO opened by number:', await p.getByText('Glycol leak at heat exchanger HX-7').count() > 0);
  await p.goto(B + '/equipment?id=506'); await p.waitForTimeout(3500);
  console.log('3 equipment history:', await p.locator('div:has-text("Service history")').first().innerText().then((t) => t.match(/Service history \((\d+)\)/)?.[1]));
  await p.goto(B + '/search?q=glycol'); await p.waitForTimeout(3500);
  console.log('4 search finds archived:', await p.getByText('Glycol leak at heat exchanger').count() > 0);
  await p.goto(B + '/reports'); await p.waitForTimeout(2000); await p.click('button:has-text("12 months")'); await p.waitForTimeout(4000);
  console.log('5 12-month report:', await p.getByText(/^\d+ work orders$/).first().innerText());
  const persisted = await p.evaluate(() => { const s = (dispatchEvent(new Event('pagehide')), JSON.parse(localStorage.getItem('plenum-demo-v1'))).state; return { wos: s.workOrders.length, kb: Math.round(localStorage.getItem('plenum-demo-v1').length / 1024) }; });
  const mem = await p.evaluate(() => (window).__n ?? null);
  console.log('6 device storage after browsing history:', persisted.wos, 'WOs,', persisted.kb, 'KB (archived ones are kept in memory only)', mem ?? '');
  await b.close();
})();
