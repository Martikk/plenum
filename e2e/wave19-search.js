// Advanced search across every register (GPP-style): filters, report mode, selection, saved searches, CSV, history.
const { chromium } = require('playwright');
const fs = require('fs');
const B = 'http://localhost:3000'; const D = process.argv[2];
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message));
  await p.goto(B + '/login'); await p.waitForTimeout(1200);
  await p.fill('input[type=email]', 'manager@plenum.demo'); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000);
  const go = async (u) => { await p.goto(B + u); await p.waitForTimeout(2200); };
  const count = async () => (await p.locator('span:has-text("result")').first().innerText()).trim();
  // 1 registers and filter depth
  await go('/search');
  const tabs = await p.locator('nav[aria-label="What to search"] a').allInnerTexts();
  await p.getByRole('button', { name: /All \d+ filters/ }).click();
  console.log('1 registers:', tabs.length, '|', tabs.join(', '), '| WO filters:', await p.locator('section[aria-label=Filters] label, section[aria-label=Filters] .label').count() > 40);
  // 2 old links still work
  await go('/search?kind=WO&org=5'); console.log('2 legacy link:', await count());
  // 3 combined filters on work orders
  await go('/search?e=wo&f.ctype=Service&f.urgency=High'); console.log('3 service+high:', await count());
  await go('/search?e=wo&f.q=thermostat'); console.log('4 text thermostat:', await count());
  await go('/search?e=wo&f.ctype=Maintenance&f.unitsDone=no'); console.log('5 PM with unit tasks not all done:', await count());
  // 6 report mode: hours by worker, totals equal the sum
  await go('/search?e=time&f.est=actual&g=worker');
  const rows = await p.locator('tbody tr').allInnerTexts(); const total = await p.locator('tfoot tr').innerText();
  const sum = rows.reduce((a, r) => a + Number(r.split('\t').filter((x) => !x.endsWith('%')).pop().replace(/,/g, '')), 0);
  console.log('6 hours by worker groups:', rows.length, '| total row:', total.replace(/\s+/g, ' '), '| sum of groups matches:', Math.abs(sum - Number(total.split('\t').filter((x) => !x.endsWith('%')).pop().replace(/,/g, ''))) < 0.01);
  // 7 materials without cost, by vendor
  await go('/search?e=material&f.noCost=yes'); console.log('7 materials missing cost:', await count());
  // 8 roles: unassigned tech roles
  await go('/search?e=role&f.assigned=no&f.type=Primary%20Tech'); console.log('8 unassigned primary tech roles:', await count());
  // 9 selection → show only these → copy
  await go('/search?e=wo&f.kind=WO');
  const before = await count();
  await p.locator('tbody input[type=checkbox]').nth(0).check(); await p.locator('tbody input[type=checkbox]').nth(1).check();
  await p.getByRole('button', { name: 'Show only these' }).click(); await p.waitForTimeout(800);
  console.log('9 selection:', before, '→', await count(), '| ids filter in URL:', /f\.ids=/.test(p.url()));
  // 10 saved search survives reload and reopens
  p.once('dialog', (d) => d.accept('My two WOs'));
  await p.getByRole('button', { name: 'Save search' }).click(); await p.waitForTimeout(500);
  await go('/search?e=wo'); const all = await count();
  await p.getByRole('link', { name: 'My two WOs' }).click(); await p.waitForTimeout(1500);
  console.log('10 saved search:', all, '→', await count());
  // 11 CSV of the results
  await go('/search?e=equipment');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'CSV', exact: true }).click()]);
  const csv = fs.readFileSync(await dl.path(), 'utf8').trim().split('\n'); console.log('11 equipment CSV rows:', csv.length - 1, '| header:', csv[0].replace('﻿', '').slice(0, 60));
  // 12 equipment by type alias / building; open alerts in history
  await go('/search?e=equipment&f.type=PRV'); console.log('12 PRV units:', await count());
  await go('/search?e=history&f.open=yes&f.flag=Alert'); console.log('13 open alerts:', await count());
  // 14 sort by a column
  await go('/search?e=invoice'); await p.getByRole('button', { name: /^Subtotal/ }).click(); await p.waitForTimeout(400);
  const si = (await p.locator('thead th').allInnerTexts()).findIndex((h) => /^Subtotal/.test(h.trim())) + 1;
  const amts = (await p.locator(`tbody tr td:nth-child(${si})`).allInnerTexts()).map((x) => Number(x.replace(/[$,]/g, '')));
  console.log('14 sorted by subtotal ascending:', amts.every((x, i) => i === 0 || x >= amts[i - 1]), '| rows:', amts.length);
  await p.screenshot({ path: D + '/search.png', fullPage: true });
  // 15 history: archived work included on request
  await go('/search?e=time&f.est=actual'); const act = await count();
  await p.getByRole('button', { name: 'Include all history' }).click(); await p.waitForTimeout(4000);
  console.log('15 time entries active → with history:', act, '→', await count());
  await b.close();
})();
