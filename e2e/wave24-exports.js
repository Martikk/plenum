// Exports hub: inventory purchase / receipt / materials on closed jobs (filters, totals, CSV), other-export links,
// office-only access; assignments map "Open route in Google Maps".
const { chromium } = require('playwright');
const fs = require('fs');
const B = 'http://localhost:3000';
async function signin(b, email) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await ctx.route('https://tile.openstreetmap.org/**', (r) => r.fulfill({ status: 204, body: '' }));
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}
const ymd = (d) => d.toLocaleDateString('en-CA');
const API = 'http://localhost:4000';
async function srv() {
  const tok = (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'manager@plenum.demo', password: 'plenum-demo' }) })).json()).token;
  const w = await (await fetch(API + '/api/work-orders/43018', { headers: { authorization: 'Bearer ' + tok } })).json();
  return `closed=${!!w.closed}, last status: ${(w.history.find((h) => h.kind === 'Status') || {}).text}`;
}
const status = async (p) => (await p.getByRole('status').filter({ hasText: 'line' }).innerText()).replace(/\s+/g, ' ');
(async () => {
  const b = await chromium.launch();
  const m = await signin(b, 'coordinator@plenum.demo');
  await m.goto(B + '/exports'); await m.waitForTimeout(2000);
  const from = ymd(new Date(Date.now() - 90 * 864e5)), to = ymd(new Date(Date.now() + 30 * 864e5));
  await m.getByLabel('From', { exact: true }).fill(from); await m.getByLabel('To', { exact: true }).fill(to); await m.waitForTimeout(500);
  // 1 purchase: lines, headers, filters
  console.log('1 purchase:', (await status(m)).replace(/\$[\d,.]+/, '$X'), '| headers:', (await m.locator('thead th').allInnerTexts()).slice(0, 6).join(', '));
  const all = Number((await status(m)).match(/^(\d+)/)[1]);
  await m.getByLabel('Paid by card').selectOption('yes'); await m.waitForTimeout(200); const yes = Number((await status(m)).match(/^(\d+)/)[1]);
  await m.getByLabel('Paid by card').selectOption('no'); await m.waitForTimeout(200); const no = Number((await status(m)).match(/^(\d+)/)[1]);
  console.log('2 card yes + no = all:', yes + no === all);
  await m.getByLabel('Paid by card').selectOption('');
  await m.getByLabel(/^Status/).selectOption('Office Received'); await m.waitForTimeout(200);
  console.log('3 status Office Received rows all match:', (await m.locator('tbody tr').allInnerTexts()).every((r) => r.includes('Office Received')));
  await m.getByLabel(/^Status/).selectOption('');
  // 4 CSV download
  const [dl] = await Promise.all([m.waitForEvent('download'), m.getByRole('button', { name: 'Download CSV' }).click()]);
  const csv = fs.readFileSync(await dl.path(), 'utf8').replace(/^﻿/, '').split('\r\n');
  console.log('4 csv:', dl.suggestedFilename().replace(/\d{4}-\d{2}-\d{2}/g, 'D'), '| rows:', csv.length - 1 === all, '| header:', csv[0].split(',').slice(0, 4).join(','));
  // 5 receipt
  await m.getByRole('tab', { name: 'Inventory receipt' }).click(); await m.waitForTimeout(300);
  console.log('5 receipt:', (await status(m)).replace(/\$[\d,.]+/, '$X'), '| has Received by:', (await m.locator('thead th').allInnerTexts()).includes('Received by'));
  // 6 materials on closed jobs: close a job with materials, then it appears
  await m.getByRole('tab', { name: 'Materials (closed jobs)' }).click(); await m.waitForTimeout(300);
  const before = await status(m);
  // coordinator has no right to close jobs; manager does: closing panel lists what's still open, then close
  await m.goto(B + '/work-orders/view?id=43018'); await m.waitForTimeout(2000);
  const coordClose = await m.getByRole('button', { name: 'Close job' }).count();
  const g = await signin(b, 'manager@plenum.demo');
  await g.goto(B + '/work-orders/view?id=43018'); await g.waitForTimeout(2000);
  await g.getByRole('button', { name: 'Close job' }).click();
  const dlg = g.getByRole('dialog', { name: 'Close work order' });
  console.log('6a coordinator close button:', coordClose, '| open items:', (await dlg.locator('li').allInnerTexts()).map((x) => x.replace(/\$[\d,.]+/g, '$X')).join(' / '));
  await dlg.getByRole('button', { name: 'Close anyway' }).click(); await g.waitForTimeout(2500);
  console.log('6b after close: reopen button', await g.getByRole('button', { name: 'Reopen' }).count(), '| create invoice hidden:', await g.getByRole('button', { name: 'Create invoice' }).count() === 0, '| server:', await srv());
  await m.goto(B + '/exports'); await m.waitForTimeout(1500);
  await m.getByLabel('From', { exact: true }).fill(from); await m.getByLabel('To', { exact: true }).fill(to);
  await m.getByRole('tab', { name: 'Materials (closed jobs)' }).click(); await m.waitForTimeout(400);
  console.log('6 closed-job materials before:', before.replace(/\$[\d,.]+/, '$X'), '| after closing #43018:', (await status(m)).replace(/\$[\d,.]+/, '$X'), '| GL 4100:', (await m.locator('tbody tr').first().innerText()).includes('4100'));
  // 7 other exports links
  console.log('7 other exports:', await m.locator('section').filter({ hasText: 'Other exports' }).getByRole('link').count());
  // 7b reopen
  await g.getByRole('button', { name: 'Reopen' }).click(); await g.waitForTimeout(1500);
  console.log('7b reopened:', await g.getByRole('button', { name: 'Close job' }).count(), '| server:', await srv());
  // 8 tech: no access, no nav entry
  const t = await signin(b, 'tech@plenum.demo');
  await t.goto(B + '/exports'); await t.waitForTimeout(1500);
  console.log('8 tech:', await t.getByText('Exports are for the office.').count(), '| nav link:', await t.getByRole('link', { name: 'Exports', exact: true }).count());
  // 9 map: Google Maps route link with all stops
  await m.goto(B + '/map'); await m.waitForTimeout(2000);
  const route = m.locator('section[aria-label^="Route for"]').filter({ hasText: '2 stops' }).first();
  const href = await route.getByRole('link', { name: 'Open route in Google Maps' }).getAttribute('href');
  const u = new URL(href);
  console.log('9 route link:', u.host, u.searchParams.get('travelmode'), '| waypoints:', (u.searchParams.get('waypoints') || '').split('|').length, '| destination has city:', /, (Vancouver|Burnaby|Richmond|North Vancouver|Port Moody), BC$/.test(u.searchParams.get('destination')));
  await b.close();
})();
