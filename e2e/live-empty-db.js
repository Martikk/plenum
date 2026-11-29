const { chromium } = require('playwright');
const B = 'http://localhost:3000';
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(`${p.url().replace(B, '')}: ${e.message}`));
  await p.goto(B + '/login'); await p.waitForTimeout(1500);
  await p.fill('input[type=email]', 'owner@northline.example'); await p.fill('input[type=password]', 'Owner-Real-2026!');
  await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000);
  console.log('greeting:', await p.locator('h1').first().innerText().catch(()=>'?'));
  for (const u of ['/', '/my', '/dispatch', '/work-orders', '/work-orders/new', '/quotes', '/quotes/new', '/invoices', '/contracts', '/orgs', '/people', '/buildings', '/equipment', '/maintenance', '/procedures', '/pricebook', '/search', '/knowledge', '/reports', '/settings', '/admin', '/import']) {
    await p.goto(B + u); await p.waitForTimeout(1800);
    const crashed = await p.getByText(/Application error|client-side exception/i).count();
    if (crashed) errs.push(`${u}: CRASH`);
  }
  console.log(errs.length ? errs.join('\n') : 'no errors');
  await b.close();
})();
