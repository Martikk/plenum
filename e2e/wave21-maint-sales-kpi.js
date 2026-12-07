// Maintenance reports (premiums, hours by profile/tech, tracking), sales report by salesperson, KPI history.
const { chromium } = require('playwright');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000'; const D = process.argv[2];
const api = (path, token, init = {}) => fetch(API + path, { ...init, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) } });
const login = async (email) => (await (await api('/api/auth/login', null, { method: 'POST', body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); p.on('pageerror', (e) => console.log('PE', e.message));
  await p.goto(B + '/login'); await p.waitForTimeout(1200);
  await p.fill('input[type=email]', 'manager@plenum.demo'); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000);
  const foot = async () => (await p.locator('tfoot tr').first().innerText()).replace(/\s+/g, ' ');
  // 1-4 maintenance
  await p.goto(B + '/reports?tab=maintenance'); await p.waitForTimeout(2500);
  console.log('1 premiums:', await p.locator('tbody tr').count(), 'contracts |', await foot());
  await p.getByRole('button', { name: 'Hours / profiles' }).click(); await p.waitForTimeout(300); console.log('2 hours by profile:', await p.locator('tbody tr').count(), '|', await foot());
  await p.getByRole('button', { name: 'Hours / techs' }).click(); await p.waitForTimeout(300); console.log('3 hours by tech:', await p.locator('tbody tr').count(), 'techs |', (await foot()).split(' ').pop());
  await p.getByRole('button', { name: 'Maintenance tracking' }).click(); await p.waitForTimeout(300);
  await p.getByLabel('Month').fill('2026-04'); await p.waitForTimeout(800);
  console.log('4 tracking April:', await p.locator('tbody tr').count(), 'visits |', await foot());
  // 5 sales, then credit a contract to someone else
  await p.goto(B + '/reports?tab=sales'); await p.waitForTimeout(3000);
  const rows = async () => (await p.locator('tbody tr').allInnerTexts()).map((r) => r.split('\t').slice(0, 2).join(':')).join(' | ');
  console.log('5 sales:', await rows(), '| total:', await foot());
  await p.goto(B + '/contracts/view?id=1003'); await p.waitForTimeout(2000);
  await p.getByLabel('Sales rep').selectOption({ label: 'Chris Lindqvist' }); await p.getByRole('button', { name: 'Save contract' }).click(); await p.waitForTimeout(2000);
  await p.goto(B + '/reports?tab=sales'); await p.waitForTimeout(3000);
  console.log('6 after re-crediting #1003:', await rows());
  await p.screenshot({ path: D + '/sales.png', fullPage: true });
  // 7 KPI history
  await p.goto(B + '/reports?tab=kpi'); await p.waitForTimeout(3500);
  console.log('7 KPI cards:', await p.locator('button[aria-pressed]:not(.rounded-full)').count(), '| margin:', (await p.locator('button[aria-pressed]:not(.rounded-full)').first().innerText()).replace(/\s+/g, ' ').slice(0, 60));
  await p.getByRole('button', { name: /90-day callbacks/ }).click(); await p.waitForTimeout(300);
  console.log('8 detail:', await p.locator('section h2').last().innerText(), '| points:', await p.locator('section svg circle').count() > 30);
  await p.screenshot({ path: D + '/kpi.png', fullPage: true });
  // 9 API: history rows, access
  const mgr = await login('manager@plenum.demo'); const tech = await login('tech@plenum.demo');
  const k = await (await api('/api/kpis?days=120', mgr)).json();
  console.log('9 KPI rows:', k.length > 500, '| kpis:', new Set(k.map((r) => r.kpi)).size, '| tech sales/kpis:', (await api('/api/reports/sales', tech)).status, (await api('/api/kpis', tech)).status);
  // 10 search by sales rep
  await p.goto(B + '/search?e=contract&g=rep'); await p.waitForTimeout(2000);
  console.log('10 contracts by rep:', (await p.locator('tbody tr').allInnerTexts()).map((r) => r.split('\t').slice(0, 2).join(':')).join(' | '));
  await b.close();
})();
