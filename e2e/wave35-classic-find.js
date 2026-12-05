// Classic (GamePlanPro) "Find" screens over Advanced search: "Search <register> (n)", the Find register picker,
// label-left filters for every field, "Search Results (1 to n of m)"; new registers Time Off and Procedures;
// CSV under every Classic search grid; axe; back to modern.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const results = (p) => p.locator('#classic-results span.font-semibold').first().innerText();
const csv = async (p, click) => { const [d] = await Promise.all([p.waitForEvent('download'), click()]); const t = fs.readFileSync(await d.path(), 'utf8').replace(/^﻿/, '').trim().split(/\r?\n/); return { head: t[0], rows: t.length - 1, text: t.join('\n') }; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const m = await ctx.newPage(); m.on('pageerror', (e) => console.log('PE', e.message)); m.on('dialog', (d) => d.accept());
  await m.goto(B + '/login'); await m.waitForTimeout(1200); await m.fill('input[type=email]', 'manager@plenum.demo'); await m.fill('input[type=password]', 'plenum-demo'); await m.click('button:has-text("Sign in")'); await m.waitForTimeout(2500);
  // 1 attach a procedure to a work order (modern view), so the Procedures register has a row
  await m.goto(B + '/work-orders/view?id=43018'); await m.waitForTimeout(1800);
  await m.getByLabel('Checklist to add').selectOption({ index: 1 }); await m.getByRole('button', { name: 'Attach' }).click(); await m.waitForTimeout(1500);
  // 2 Advanced search → Classic: time off
  await m.goto(B + '/search?e=timeoff'); await m.waitForTimeout(1500);
  await m.getByRole('group', { name: 'Page layout' }).getByRole('button', { name: 'Classic (GPP)' }).click(); await m.waitForTimeout(500);
  console.log('2 time off:', await m.locator('h1').first().innerText(), '|', await results(m), '| filters:', (await m.getByRole('search').locator('label').allInnerTexts()).join(' '));
  console.log('3 find registers:', (await m.getByLabel('Find').locator('option').allInnerTexts()).join(' / '));
  await m.getByLabel('Status:').selectOption('Requested'); await m.waitForTimeout(400);
  console.log('4 requested:', await results(m), '| columns:', (await m.locator('#classic-results thead th').allInnerTexts()).slice(1).join(','));
  // 5 procedures register via the Find picker
  await m.getByLabel('Find').selectOption('procedures'); await m.waitForTimeout(1500);
  console.log('5 procedures:', await m.locator('h1').first().innerText(), '|', await results(m), '| row:', (await m.locator('#classic-results tbody tr').first().locator('td').allInnerTexts()).slice(2, 5).join(' · '));
  await m.getByLabel('Status:').selectOption('Done'); await m.waitForTimeout(400);
  console.log('6 done ones:', await results(m));
  // 7 roles: the GPP name, every field label-left, CSV of the results
  await m.getByLabel('Find').selectOption('role'); await m.waitForTimeout(1500);
  const f = await m.getByRole('search').locator('label').count();
  const out = await csv(m, () => m.locator('#classic-results').getByRole('button', { name: 'CSV', exact: true }).click());
  console.log('7 roles:', await m.locator('h1').first().innerText().then((t) => t.replace(/\(\d[\d,]*\)/, '(n)')), '| fields', f > 10, '| csv rows match:', String(out.rows) === (await results(m)).match(/of ([\d,]+)/)[1].replace(/,/g, ''));
  console.log('8 search axe:', (await axe(m)).join(',') || 'clean');
  // 9 CSV under a Classic record search (buildings): header row and one line per building found
  await m.goto(B + '/buildings'); await m.waitForTimeout(1500);
  await m.getByLabel('City').selectOption('Vancouver'); await m.waitForTimeout(300);
  const found = (await m.getByRole('status').filter({ hasText: / found/ }).first().innerText()).match(/(\d+) found/)[1];
  const bc = await csv(m, () => m.getByRole('button', { name: 'CSV', exact: true }).click());
  console.log('9 buildings csv:', bc.head.split(',').slice(0, 3).join(','), '| rows', bc.rows, '= found', found);
  // 10 work orders CSV reads the status badge text
  await m.goto(B + '/work-orders'); await m.waitForTimeout(1500);
  const wc = await csv(m, () => m.getByRole('button', { name: 'CSV', exact: true }).click());
  const st = wc.head.split(',').indexOf('Status');
  console.log('10 WO csv status column filled:', st > 0 && wc.text.split('\n').slice(1).every((l) => /,(Unassigned|Assigned|Responding|Incomplete|Complete|Closed),/.test(l)), '| rows', wc.rows);
  // 11 back to modern on Advanced search
  await m.goto(B + '/search?e=history'); await m.waitForTimeout(1500);
  console.log('11 history:', await m.locator('h1').first().innerText().then((t) => t.replace(/\(\d[\d,]*\)/, '(n)')));
  await m.getByRole('group', { name: 'Page layout' }).getByRole('button', { name: 'Modern' }).click(); await m.waitForTimeout(500);
  console.log('12 modern again:', await m.locator('h1').first().innerText(), '| register chips:', await m.getByRole('navigation', { name: 'What to search' }).getByRole('link').count());
  await b.close();
})();
