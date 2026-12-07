// Purchasing: parts to order → on order (ETA) → received / pickup → supplier invoice reconciled → QuickBooks bill export.
const { chromium } = require('playwright');
const fs = require('fs');
const B = 'http://localhost:3000'; const D = process.argv[2];
async function signin(b, email, mobile) {
  const ctx = await b.newContext({ ...(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } }), acceptDownloads: true });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message));
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); return p;
}
const plus = (d) => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA');
(async () => {
  const b = await chromium.launch();
  const m = await signin(b, 'dispatch@plenum.demo');
  const counts = async () => (await m.locator('[role=tablist] [role=tab]').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()).join(' | ');
  await m.goto(B + '/purchasing'); await m.waitForTimeout(2500);
  console.log('1 queues:', await counts(), '| nav badge:', await m.locator('aside nav a[href="/purchasing"], nav a[href="/purchasing"]').first().innerText().then((t) => t.replace(/\s+/g, ' ')));
  // 2 order the expansion tank
  await m.getByLabel('Select Expansion tank 4.4 gal on 43012').check();
  await m.getByLabel('Supplier').fill('Emco Burnaby'); await m.getByLabel('Order / PO #').fill('EB-1001'); await m.getByLabel('ETA').fill(plus(3));
  await m.getByRole('button', { name: 'Mark ordered' }).click(); await m.waitForTimeout(1500);
  console.log('2 after ordering:', await counts());
  // 3 late curb adapter arrives at the office
  await m.getByRole('tab', { name: /On order/ }).click(); await m.waitForTimeout(300);
  console.log('3 on order, first row (soonest ETA):', (await m.locator('tbody tr').first().innerText()).replace(/\s+/g, ' ').slice(0, 90), '| late flagged:', await m.locator('tbody [aria-label=late]').count());
  await m.getByLabel('Select Curb adapter (custom) on 43018').check(); await m.getByRole('button', { name: 'Received at office' }).click(); await m.waitForTimeout(1500);
  console.log('4 after receiving:', await counts());
  // 5 reconcile two lines against one supplier invoice
  await m.getByRole('tab', { name: /Needs supplier invoice/ }).click(); await m.waitForTimeout(300);
  await m.getByLabel('Select all').check();
  const disabledBefore = await m.getByRole('button', { name: 'Reconcile' }).isDisabled();
  await m.getByLabel('Supplier invoice #').fill('MIX-7781'); await m.getByRole('button', { name: 'Reconcile' }).click(); await m.waitForTimeout(1500);
  console.log('5 reconcile disabled without invoice #:', disabledBefore, '|', await counts());
  // 6 bills for QuickBooks
  await m.getByRole('tab', { name: /Ready for QuickBooks/ }).click(); await m.waitForTimeout(300); await m.getByLabel('Select all').check();
  const [dl] = await Promise.all([m.waitForEvent('download'), m.getByRole('button', { name: /Export bills/ }).click()]);
  const csv = fs.readFileSync(await dl.path(), 'utf8').replace('﻿', '').trim().split(/\r?\n/);
  await m.waitForTimeout(1500);
  console.log('6 bill CSV:', dl.suggestedFilename().replace(/\d{4}-\d{2}-\d{2}/, 'DATE'), '| lines:', csv.length - 1, '| header:', csv[0], '| bills:', [...new Set(csv.slice(1).map((l) => l.split(',')[0]))].sort().join(' '));
  console.log('7 after export:', await counts());
  await m.screenshot({ path: D + '/purchasing.png', fullPage: true });
  // 8 tech: picks up the curb adapter, flags a part to order
  const t = await signin(b, 'tech@plenum.demo', true);
  await t.goto(B + '/my'); await t.waitForTimeout(2500);
  const card = t.locator('.card').filter({ hasText: '#43018' }).first();
  console.log('8 tech sees:', (await card.locator('li').filter({ hasText: 'Curb adapter' }).innerText()).replace(/\s+/g, ' '));
  await card.locator('li').filter({ hasText: 'Curb adapter' }).getByRole('button', { name: 'Picked up' }).click(); await t.waitForTimeout(800);
  await card.getByPlaceholder('Part / material').fill('Economizer actuator'); await card.getByLabel('Where it comes from').selectOption('Tech to Order');
  await card.locator('select[aria-label="Where it comes from"] + button').click(); await t.waitForTimeout(2500);
  console.log('9 tech list now:', (await card.locator('li').filter({ hasText: /Curb adapter|Economizer/ }).allInnerTexts()).map((x) => x.replace(/\s+/g, ' ')).join(' / '));
  await t.screenshot({ path: D + '/purchasing-tech.png', fullPage: true });
  await m.reload(); await m.waitForTimeout(2500);
  console.log('10 office queues after tech:', await counts());
  // 11 search register + work order column
  await m.goto(B + '/search?e=material&f.stage=ordered'); await m.waitForTimeout(2000);
  console.log('11 search on order:', await m.locator('span:has-text("result")').first().innerText());
  await m.goto(B + '/work-orders/view?id=43012'); await m.waitForTimeout(2000); await m.getByRole('button', { name: /^Materials/ }).click(); await m.waitForTimeout(600);
  console.log('12 WO purchasing column:', await m.getByLabel('Status of Magna3 seal kit').inputValue(), '| ETA field:', await m.getByLabel('ETA of Magna3 seal kit').inputValue() !== '');
  await b.close();
})();
