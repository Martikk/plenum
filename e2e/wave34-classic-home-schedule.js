// Classic (GamePlanPro) Home and Schedule: GPP tab bar with counts, Company Notices grid (post + delete),
// assignments grid grouped by contract type, Schedule toolbar (today ‹ › Refresh, day | 7 days | week | month | list,
// Colour By), resource groups that fold, GPP bar labels, technician on a phone, axe, back to modern.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
async function signin(b, email, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const boot = async (tok) => (await fetch(API + '/api/bootstrap', { headers: { authorization: 'Bearer ' + tok } })).json();
const tabs = async (p) => (await p.getByRole('tablist', { name: 'Home lists' }).getByRole('tab').allInnerTexts()).map((t) => t.replace(/\s*\(\d+\)$/, '')).join(' | ');
(async () => {
  const b = await chromium.launch();
  const tok = await login('dispatch@plenum.demo');
  const d = await signin(b, 'dispatch@plenum.demo');
  // 1 home: switch to classic
  await d.goto(B + '/'); await d.waitForTimeout(1500);
  await d.getByRole('group', { name: 'Page layout' }).getByRole('button', { name: 'Classic (GPP)' }).click(); await d.waitForTimeout(500);
  console.log('1 home tabs:', await tabs(d));
  // 2 unassigned orders: count in the tab matches the grid, grouped by contract type
  await d.getByRole('tab', { name: /^Unassigned Orders/ }).click(); await d.waitForTimeout(300);
  const n = (await d.getByRole('tab', { name: /^Unassigned Orders/ }).innerText()).match(/\((\d+)\)/)[1];
  const rows = await d.locator('table[aria-label="Work orders"] tbody tr:has(td)').count();
  console.log('2 unassigned tab', n, '= rows', rows, '| groups:', (await d.locator('table[aria-label="Work orders"] th[scope=colgroup]').allInnerTexts()).map((t) => t.replace(/\s*\(\d+\)$/, '')).join(', '));
  console.log('3 columns:', (await d.locator('table[aria-label="Work orders"] thead th').allInnerTexts()).join(','));
  // 4 company notice: post one, it shows in the grid and on the server, then delete it
  await d.getByRole('button', { name: 'New notice' }).click();
  await d.getByRole('form', { name: 'New company notice' }).getByLabel('Note').fill('Classic notice: shop closed Friday at noon.');
  await d.getByRole('form', { name: 'New company notice' }).getByRole('button', { name: 'Post' }).click(); await d.waitForTimeout(2000);
  const posted = (await boot(tok)).notices.find((x) => x.text.startsWith('Classic notice'));
  console.log('4 notice in grid:', await d.locator('table[aria-label="Company notices"]').getByText('Classic notice').count(), '| on server:', !!posted);
  await d.getByRole('button', { name: `Delete notice ${posted.id}` }).click(); await d.waitForTimeout(2000);
  console.log('5 notice deleted:', !(await boot(tok)).notices.some((x) => x.text.startsWith('Classic notice')));
  // 6 expand all lists; axe
  await d.getByRole('button', { name: 'Expand all lists' }).click(); await d.waitForTimeout(300);
  if (process.env.SHOTS) await d.screenshot({ path: process.env.SHOTS + '/w34-home.png', fullPage: true });
  console.log('6 expanded grids:', await d.locator('section[aria-label]').count() >= 6, '| axe:', (await axe(d)).join(',') || 'clean');
  // 7 schedule: same layout, GPP toolbar
  await d.goto(B + '/dispatch'); await d.waitForTimeout(1500);
  console.log('7 schedule:', await d.locator('h1').first().innerText(), '| views:', (await d.getByRole('group', { name: 'Schedule view' }).getByRole('button').allInnerTexts()).join(' | '), '| resource col:', await d.getByText('Resource', { exact: true }).count());
  const today = new Date(); const ymd = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  console.log('8 title is today:', (await d.locator('h2[aria-live]').innerText()).endsWith(ymd(today)));
  // 9 resource groups fold
  const before = await d.locator('[data-lane]').count();
  await d.getByRole('button', { name: /^1\) Journeyman/ }).click(); await d.waitForTimeout(300);
  const folded = await d.locator('[data-lane]').count();
  await d.getByRole('button', { name: /^1\) Journeyman/ }).click(); await d.waitForTimeout(300);
  console.log('9 fold journeymen:', before > folded, '| expanded again:', (await d.locator('[data-lane]').count()) === before);
  // 10 bars read "WO# name - address - description" (walk back to a day with bookings), then today
  let bars = await d.locator('[data-lane] a').allInnerTexts();
  for (let i = 0; i < 10 && !bars.length; i++) { await d.getByRole('button', { name: 'Previous' }).click(); await d.waitForTimeout(300); bars = await d.locator('[data-lane] a').allInnerTexts(); }
  console.log('10 bar label GPP style:', bars.length > 0 && bars.every((x) => / - .* - /.test(x)));
  await d.getByRole('button', { name: 'today' }).click(); await d.waitForTimeout(300);
  // 11 7 days starts on the shown day; week starts Monday
  await d.getByRole('button', { name: '7 days' }).click(); await d.waitForTimeout(300);
  console.log('11 7 days from today:', (await d.locator('h2[aria-live]').innerText()).startsWith(ymd(today)), '| day columns:', await d.locator('table thead th').count() - 1);
  await d.getByRole('button', { name: 'week', exact: true }).click(); await d.waitForTimeout(300);
  const mon = new Date(today); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
  console.log('12 week from Monday:', (await d.locator('h2[aria-live]').innerText()).startsWith(ymd(mon)));
  await d.getByRole('button', { name: 'day', exact: true }).click(); await d.waitForTimeout(300);
  if (process.env.SHOTS) await d.screenshot({ path: process.env.SHOTS + '/w34-schedule.png' });
  console.log('13 schedule axe:', (await axe(d)).join(',') || 'clean');
  // 14 technician on a phone: classic home lists their own assignments
  const t = await signin(b, 'tech@plenum.demo', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await t.evaluate(() => localStorage.setItem('plenum-wo-layout', 'classic'));
  await t.goto(B + '/'); await t.waitForTimeout(2000);
  const mine = (await t.getByRole('tab', { name: /^Your Assignments/ }).innerText()).match(/\((\d+)\)/)[1];
  console.log('14 tech tabs:', await tabs(t), '| assignments', mine, '= rows', await t.locator('table[aria-label="Work orders"] tbody tr:has(td)').count(), '| width ok:', await t.evaluate(() => document.documentElement.scrollWidth <= 391));
  await t.goto(B + '/dispatch'); await t.waitForTimeout(2000);
  console.log('15 tech schedule:', await t.locator('h1').first().innerText(), '| width ok:', await t.evaluate(() => document.documentElement.scrollWidth <= 391));
  // 16 back to modern from the schedule; home is modern too
  await d.getByRole('group', { name: 'Page layout' }).getByRole('button', { name: 'Modern' }).click(); await d.waitForTimeout(500);
  console.log('16 modern again:', await d.locator('h1').first().innerText(), '| home:', await (async () => { await d.goto(B + '/'); await d.waitForTimeout(1500); return (await d.locator('h1').first().innerText()) !== 'Home' ? 'greeting' : 'still classic'; })());
  await b.close();
})();
