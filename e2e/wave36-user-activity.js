// User activity (GPP "Find > User Activity"): opening a record card logs "Viewed" (one per person per record every
// 10 minutes), saves log Created/Updated, logins log Login; manager searches by entity type/ID, activity, user, date;
// CSV; access only with "audit.view"; reachable from the Classic Find picker; axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const api = async (tok, path, init = {}) => fetch(API + path, { ...init, headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json', ...(init.headers ?? {}) } });
async function signin(b, email) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}
const status = (p) => p.locator('#classic-results [role=status]').innerText();
const search = async (p) => { await p.getByRole('search').getByRole('button', { name: 'Search' }).click(); await p.waitForTimeout(1200); };
(async () => {
  const b = await chromium.launch();
  const tok = await login('manager@plenum.demo');
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Vancouver' });
  // 1 dispatcher opens a building and a work order (views are logged for anyone on staff)
  const d = await signin(b, 'dispatch@plenum.demo');
  await d.goto(B + '/buildings?id=101'); await d.waitForTimeout(1500);
  await d.goto(B + '/work-orders/view?id=43018'); await d.waitForTimeout(1500);
  // 2 opening the same building again in a new session within 10 minutes adds no second "Viewed"
  const d2 = await signin(b, 'dispatch@plenum.demo');
  await d2.goto(B + '/buildings?id=101'); await d2.waitForTimeout(1500);
  const views = await (await api(tok, '/api/activity?kind=building&entityId=101&activity=Viewed')).json();
  console.log('2 views of building 101:', views.total, '| by', views.rows[0]?.email, '| name:', views.rows[0]?.entity_name);
  // 3 a save is logged as Updated
  const bd = (await (await api(tok, '/api/bootstrap')).json()).buildings.find((x) => x.id === 101);
  await api(tok, '/api/records/building/101', { method: 'PUT', body: JSON.stringify(bd) });
  // 4 dispatcher can't search activity (no audit.view)
  console.log('4 dispatcher API:', (await api(await login('dispatch@plenum.demo'), '/api/activity')).status);
  await d.goto(B + '/search?e=activity'); await d.waitForTimeout(1500);
  console.log('5 dispatcher screen:', await d.getByText("Your account can't see the activity log.").count(), '| chip:', await d.getByRole('link', { name: 'User activity' }).count());
  // 6 manager: from the Classic Find picker
  const m = await signin(b, 'manager@plenum.demo');
  await m.goto(B + '/search?e=wo'); await m.waitForTimeout(1500);
  await m.getByRole('group', { name: 'Page layout' }).getByRole('button', { name: 'Classic (GPP)' }).click(); await m.waitForTimeout(400);
  await m.getByLabel('Find').selectOption('activity'); await m.waitForTimeout(1800);
  console.log('6 screen:', (await m.locator('h1').first().innerText()).replace(/\(\d[\d,]*\)/, '(n)'), '| filters:', (await m.getByRole('search').locator('label').allInnerTexts()).join(' '));
  // 7 building 101: viewed and updated
  await m.getByLabel('Entity Type:').selectOption('building'); await m.getByLabel('Entity ID:').fill('101'); await search(m);
  const acts = [...new Set(await m.locator('table[aria-label="User activity found"] tbody tr td:nth-child(3)').allInnerTexts())].sort();
  console.log('7 building 101:', await status(m), '| activities:', acts.join(','), '| name link:', await m.locator('table[aria-label="User activity found"] a[href="/buildings?id=101"]').count() > 0);
  // 8 only views by dispatch today
  await m.getByLabel('Activity Type:').selectOption('Viewed'); await m.getByLabel('User:').fill('dispatch'); await m.getByLabel('Date:').fill(today); await m.getByLabel('Date to').fill(today); await search(m);
  console.log('8 dispatch views today:', await status(m));
  // 9 clear → logins are there too; CSV of everything shown
  await m.getByRole('button', { name: 'Clear' }).click(); await m.waitForTimeout(1200);
  await m.getByLabel('Activity Type:').selectOption('Login'); await search(m);
  const n = Number((await status(m)).match(/of ([\d,]+)/)[1].replace(/,/g, ''));
  const [dl] = await Promise.all([m.waitForEvent('download'), m.getByRole('button', { name: 'CSV' }).click()]);
  const lines = fs.readFileSync(await dl.path(), 'utf8').trim().split(/\r?\n/);
  console.log('9 logins:', n >= 4, '| csv:', lines[0].replace(/^﻿/, ''), '| rows match:', lines.length - 1 === Math.min(n, 500));
  // 10 address keeps the filters
  console.log('10 url:', new URL(m.url()).searchParams.get('activity'), '| axe:', (await axe(m)).join(',') || 'clean');
  await m.getByRole('group', { name: 'Page layout' }).getByRole('button', { name: 'Modern' }).click(); await m.waitForTimeout(300);
  await b.close();
})();
