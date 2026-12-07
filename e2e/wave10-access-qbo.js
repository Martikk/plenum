const { chromium } = require('playwright');
const fs = require('fs');
const B = 'http://localhost:3000'; const D = process.argv[2];
async function signin(b, email) {
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })).newPage(); p.on('pageerror', e => console.log('PE', e.message)); p.on('dialog', d => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1500);
  await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo');
  await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); return p;
}
const go = async (p, u) => { await p.goto(B + u); await p.waitForTimeout(2200); };
(async () => {
  const b = await chromium.launch();
  // dispatcher before: cannot approve invoices
  let d = await signin(b, 'dispatch@plenum.demo'); await go(d, '/invoices');
  console.log('1 dispatcher approve buttons before:', await d.locator('button:has-text("Approve")').count(), '| QBO panel:', await d.getByText('QuickBooks Online').count());
  // manager: create group "Senior dispatcher" from dispatcher + invoices.approve, assign dispatch user
  const m = await signin(b, 'manager@plenum.demo'); await go(m, '/settings');
  const sec = m.locator('section:has-text("Access groups")');
  await sec.locator('input[placeholder*="Senior"]').fill('Senior dispatcher'); await sec.locator('button:has-text("Add group")').click();
  await sec.locator('input[aria-label="Senior dispatcher: Approve, send and close invoices"]').check();
  await sec.locator('button:has-text("Save groups")').click(); await m.waitForTimeout(2000);
  await go(m, '/admin');
  await m.locator('select[aria-label="Access group for dispatch@plenum.demo"]').selectOption({ label: 'Senior dispatcher' }); await m.waitForTimeout(2000);
  console.log('2 group assigned:', await m.locator('select[aria-label="Access group for dispatch@plenum.demo"]').inputValue());
  await m.screenshot({ path: D + '/groups.png', fullPage: true });
  // dispatcher after: re-login → can approve; server accepts
  d = await signin(b, 'dispatch@plenum.demo'); await go(d, '/invoices');
  console.log('3 dispatcher QBO panel after:', await d.getByText('QuickBooks Online').count());
  const tok = await d.evaluate(() => localStorage.getItem('plenum-token'));
  const r = await d.evaluate(async (t) => { const res = await fetch('http://localhost:4000/api/me', { headers: { authorization: 'Bearer ' + t } }); return (await res.json()).perms; }, tok);
  console.log('4 dispatcher perms from server include invoices.approve:', Array.isArray(r) && r.includes('invoices.approve'));
  // quote follow-up chip & notification
  await go(d, '/quotes'); console.log('5 follow-up chip:', await d.locator('button:has-text("Needs follow-up")').innerText());
  const c = await signin(b, 'coordinator@plenum.demo'); await c.locator('header button:has(svg.lucide-bell)').first().click().catch(() => {}); await c.waitForTimeout(600);
  console.log('6 coordinator quote reminders:', await c.getByText(/Follow up quote|expires|still in (Draft|Pricing)/).count());
  // QBO export
  await go(m, '/invoices');
  { const qb = m.getByRole('button', { name: /^QuickBooks Online \(/ }); if (await qb.count()) { await qb.click(); await m.waitForTimeout(300); } }
  // customers first: the invoice export stamps what it sends, after which nothing is left to export (R5)
  const [dl2] = await Promise.all([m.waitForEvent('download'), m.click('button:has-text("Customers")')]);
  const customers = fs.readFileSync(await dl2.path(), 'utf8').trim().split('\n').length - 1;
  const [dl] = await Promise.all([m.waitForEvent('download'), m.getByRole('button', { name: /^Export \d+ invoice/ }).click()]);
  const csv = fs.readFileSync(await dl.path(), 'utf8'); console.log('7 QBO csv:', csv.split('\n').slice(0, 2).join(' || '));
  console.log('8 customers csv rows:', customers);
  // tech still blocked by server from sending invoices
  await b.close();
})();
