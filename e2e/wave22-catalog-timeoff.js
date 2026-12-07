// Equipment catalog (filters/belts priced from the price book, tonnage, status), time off requests & approval,
// BC statutory holidays, automatic Regular / OT / Call Out split.
const { chromium } = require('playwright');
const B = 'http://localhost:3000'; const D = process.argv[2];
async function signin(b, email, mobile) {
  const ctx = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); return p;
}
const ymd = (d) => d.toLocaleDateString('en-CA');
const next = (dow) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + 7 + ((dow - d.getUTCDay() + 7) % 7)); return ymd(d); }; // a future given weekday
(async () => {
  const b = await chromium.launch();
  const m = await signin(b, 'manager@plenum.demo');
  // 1 price book catalog
  await m.goto(B + '/pricebook'); await m.waitForTimeout(2000);
  await m.getByRole('tab', { name: /^Filters/ }).click(); await m.waitForTimeout(300);
  console.log('1 filter catalog rows:', await m.locator('tbody tr').count(), '|', (await m.locator('tbody tr').first().innerText()).replace(/\s+/g, ' ').slice(0, 70));
  // 2 equipment spec sheet with catalog prices; edit filters, tonnage, status
  await m.goto(B + '/equipment?id=506'); await m.waitForTimeout(2500);
  const specs = m.locator('section').filter({ has: m.getByRole('heading', { name: /Specifications/ }) });
  console.log('2 RTU-3 filters/belts:', (await specs.locator('li').allInnerTexts()).join(' / '), '| tonnage:', await specs.getByText(/12\.5 t/).count());
  await specs.getByRole('button', { name: 'Edit' }).click();
  await specs.getByRole('button', { name: 'Add filter size' }).click();
  await specs.getByLabel('Filter 2 quantity').fill('2'); await specs.getByLabel('Filter 2 size').fill('16x20x2'); await specs.getByLabel('Filter 2 type').fill('MERV 8');
  await specs.getByLabel('Customer ref #').fill('NSSD-RTU-03');
  await specs.getByRole('button', { name: 'Save' }).click(); await m.waitForTimeout(2000);
  console.log('3 after edit:', (await specs.locator('li').allInnerTexts()).join(' / '));
  // 4 filters to order for a month the RTU is serviced (fixed future November)
  await m.goto(B + '/maintenance'); await m.waitForTimeout(2000); await m.getByLabel('Period').fill('2030-11'); await m.waitForTimeout(800);
  const fto = m.locator('section').filter({ hasText: 'Filters to order' });
  console.log('4 filters to order:', (await fto.locator('tbody tr').allInnerTexts()).map((r) => r.split('\t').slice(0, 5).join(' ')).join(' / '), '|', (await fto.locator('tfoot').innerText()).replace(/\s+/g, ' '));
  // 5 time off: pending request, approval, BC holidays
  const d = await signin(b, 'dispatch@plenum.demo');
  await d.goto(B + '/dispatch'); await d.waitForTimeout(2500);
  console.log('5 dispatch time off button:', (await d.getByRole('button', { name: /Time off/ }).innerText()).replace(/\s+/g, ' '));
  await d.getByRole('button', { name: /Time off/ }).click(); await d.waitForTimeout(500);
  await d.locator('li').filter({ hasText: 'Sofia Restrepo' }).getByRole('button', { name: 'Approve' }).click(); await d.waitForTimeout(1500);
  console.log('6 after approve, button:', (await d.getByRole('button', { name: /Time off/ }).innerText()).replace(/\s+/g, ' '), '| Sofia listed:', await d.getByText(/Sofia Restrepo · Vacation/).count());
  await d.getByRole('button', { name: `BC holidays ${new Date().getFullYear() + 1}` }).click(); await d.waitForTimeout(800);
  console.log('7 holidays:', await d.locator('[role=status]').first().innerText());
  // 8 tech requests time off, office rejects with a reason, tech sees it
  const t = await signin(b, 'tech@plenum.demo', true);
  await t.goto(B + '/my'); await t.waitForTimeout(2500);
  const mine = t.locator('section[aria-labelledby=my-timeoff-h]');
  await mine.getByRole('button', { name: 'Request' }).click(); await mine.getByLabel('From').fill(next(1)); await mine.getByLabel('To (inclusive)').fill(ymd(new Date(Date.parse(next(1)) + 2 * 864e5)));
  await mine.getByRole('button', { name: 'Send request' }).click(); await t.waitForTimeout(2000);
  console.log('8 tech sees:', (await mine.locator('li').first().innerText()).replace(/\s+/g, ' ').replace(/\w{3} \d{1,2}/g, 'DATE'));
  await d.reload(); await d.waitForTimeout(2500); await d.getByRole('button', { name: /Time off/ }).click(); await d.waitForTimeout(500);
  console.log('9 office pending:', (await d.getByRole('button', { name: /Time off/ }).innerText()).replace(/\s+/g, ' '));
  await d.getByLabel('Reason for Marco Bellini').fill('Shutdown week, please pick other dates'); await d.locator('li').filter({ hasText: 'Marco Bellini' }).getByRole('button', { name: 'Reject' }).click(); await d.waitForTimeout(2000);
  await t.reload(); await t.waitForTimeout(2500);
  console.log('10 tech after rejection:', (await mine.locator('li').first().innerText()).replace(/\s+/g, ' ').replace(/\w{3} \d{1,2}/g, 'DATE'));
  // 11 automatic OT / call-out on a work order (fixed weekday and Saturday dates)
  await m.goto(B + '/work-orders/view?id=43018'); await m.waitForTimeout(2000); await m.getByRole('button', { name: /^Time/ }).click(); await m.waitForTimeout(500);
  const add = async (date, h) => { await m.locator('input[type=date]').last().fill(date); await m.locator('input[type=number][step="0.25"]').last().fill(String(h)); await m.getByRole('button', { name: 'Add', exact: true }).first().click(); await m.waitForTimeout(600); return (await m.getByText(/^Added /).innerText()); };
  const tue = next(2); console.log('11 weekday 6h then 5h:', await add(tue, 6), '|', await add(tue, 5));
  console.log('12 Saturday 10h:', await add(next(6), 10));
  await m.screenshot({ path: D + '/time-auto.png', fullPage: true });
  // 13 search equipment by filter size / status
  await m.goto(B + '/search?e=equipment&f.filterSize=16x20x2'); await m.waitForTimeout(2000);
  console.log('13 units with 16x20x2:', await m.locator('span:has-text("result")').first().innerText());
  await b.close();
})();
