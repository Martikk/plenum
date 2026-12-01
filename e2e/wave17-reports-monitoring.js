// Server-side reports (all history incl. archive, custom period, CSV) and own error monitoring.
// For the history check, load the archive rows first (README "Large history"); the test reports how many it scanned.
const { chromium } = require('playwright');
const fs = require('fs');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000'; const D = process.argv[2];
const api = (path, token, init = {}) => fetch(API + path, { ...init, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) } });
const login = async (email, password = 'plenum-demo') => (await (await api('/api/auth/login', null, { method: 'POST', body: JSON.stringify({ email, password }) })).json()).token;
const ymd = (ms) => new Date(ms).toISOString().slice(0, 10);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage(); p.on('pageerror', (e) => { if (!/E2E boom|E2E rejected promise|errors\/418$/.test(e.message)) console.log('PE', e.message); }); // step 7 throws these on purpose
  await p.goto(B + '/login'); await p.waitForTimeout(1200);
  await p.fill('input[type=email]', 'manager@plenum.demo'); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000);
  const mgr = await login('manager@plenum.demo');

  // 1 reports page uses the server
  await p.goto(B + '/reports'); await p.waitForTimeout(3500);
  const note = await p.getByText(/Calculated on the server/).innerText().catch(() => 'none');
  console.log('1 server note:', note.slice(0, 120), '| revenue tile:', await p.locator('.card:has(.label:text("Billable revenue")) .num').first().innerText(), '| customers rows:', await p.locator('section:has-text("Customers") tbody tr').count());
  await p.screenshot({ path: D + '/reports.png', fullPage: true });
  // 2 server numbers match the active data the browser has
  const now = Date.now(); const from90 = ymd(now - 89 * 864e5), to = ymd(now);
  const r90 = await (await api(`/api/reports?from=${from90}&to=${to}`, mgr)).json();
  const boot = await (await api('/api/bootstrap', mgr)).json();
  const nBoot = boot.workOrders.filter((w) => w.kind === 'WO' && Date.parse(w.createdAt) >= Date.parse(from90 + 'T00:00:00Z')).length;
  console.log('2 90-day WOs server vs loaded:', r90.summary.n, nBoot, '| prev period n:', r90.prev.n, '| months:', r90.monthly.length, '| techs:', r90.techs.length);
  // 3 custom period in the UI
  await p.getByRole('button', { name: 'Custom' }).click(); await p.getByLabel('From').fill(ymd(now - 4 * 365 * 864e5)); await p.waitForTimeout(4000);
  const wide = await p.getByText(/work orders scanned/).innerText().catch(() => 'none');
  console.log('3 custom 4-year period:', wide.match(/\((\d+) work orders scanned\)/)?.[1] ?? wide.slice(0, 80), '| work orders tile:', await p.locator('.card:has(.label:text("Billable revenue")) .text-\\[12\\.5px\\]').first().innerText());
  const t0 = Date.now(); const big = await api(`/api/reports?from=${ymd(now - 4 * 365 * 864e5)}&to=${to}`, mgr); const bj = await big.json();
  console.log('4 4-year report: n =', bj.summary.n, '| scanned', bj.workOrdersScanned, '|', big.headers.get('server-timing'), '| round trip', Date.now() - t0, 'ms');
  // 5 CSV export
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Export CSV' }).click()]);
  const csv = fs.readFileSync(await dl.path(), 'utf8'); console.log('5 CSV:', dl.suggestedFilename(), '| rows:', csv.trim().split('\n').length, '| first:', csv.split('\n')[1].slice(0, 70));
  // 6 access and validation
  const tech = await login('tech@plenum.demo');
  console.log('6 tech:', (await api(`/api/reports?from=${from90}&to=${to}`, tech)).status, '| bad dates:', (await api('/api/reports?from=2026-13-01&to=x', mgr)).status, '| reversed:', (await api(`/api/reports?from=${to}&to=${from90}`, mgr)).status);

  // 7 a browser error is reported, grouped and scrubbed
  for (const n of [123, 456]) { await p.evaluate((n) => setTimeout(() => { throw new Error(`E2E boom on WO ${n} for jane.doe@example.com`); }), n); await p.waitForTimeout(800); }
  await p.evaluate(() => setTimeout(() => { throw new Error('Minified React error #418; visit https://react.dev/errors/418'); })); await p.waitForTimeout(800);
  await p.evaluate(() => { Promise.reject(new Error('E2E rejected promise')); });
  await p.waitForTimeout(1500);
  let open = await (await api('/api/errors', mgr)).json();
  const boom = open.find((e) => e.message.includes('E2E boom'));
  console.log('7 grouped:', boom?.count, '× |', boom?.message, '| url:', boom?.url, '| users:', boom?.users, '| rejection:', open.some((e) => e.message.includes('E2E rejected promise')), '| #418 ignored:', !open.some((e) => e.message.includes('#418')));
  // 8 Admin panel shows it; resolve; recurrence reopens
  await p.goto(B + '/admin'); await p.waitForTimeout(3000);
  const panel = p.locator('section[aria-labelledby=errors-h]');
  console.log('8 admin panel rows:', await panel.locator('li').count());
  await panel.locator('li').filter({ hasText: 'E2E boom' }).getByRole('button', { name: 'Show details' }).click(); await p.waitForTimeout(300);
  await p.screenshot({ path: D + '/errors.png', fullPage: true });
  await panel.locator('li').filter({ hasText: 'E2E boom' }).getByRole('button', { name: 'Resolved' }).click(); await p.waitForTimeout(1500);
  open = await (await api('/api/errors', mgr)).json(); const resolved = await (await api('/api/errors?status=resolved', mgr)).json();
  console.log('9 after resolve — open has it:', open.some((e) => e.id === boom.id), '| resolved has it:', resolved.some((e) => e.id === boom.id));
  await api('/api/errors', mgr, { method: 'POST', body: JSON.stringify({ message: 'Error: E2E boom on WO 789 for x@y.z', stack: boom.stack, url: '/admin' }) }); await p.waitForTimeout(500);
  open = await (await api('/api/errors', mgr)).json(); console.log('10 recurrence reopened:', open.find((e) => e.id === boom.id)?.count ?? 'no');
  // 11 company isolation; anonymous errors only for the platform owner
  await api('/api/errors', null, { method: 'POST', body: JSON.stringify({ message: 'E2E anonymous login-page error', url: '/login?email=a@b.c' }) });
  let owner = await login('owner@platform.example', 'Owner-Platform-2026');
  if (!owner) owner = (await (await api('/api/signup', null, { method: 'POST', body: JSON.stringify({ company: 'Plenum Platform', name: 'Platform Owner', email: 'owner@platform.example', password: 'Owner-Platform-2026' }) })).json()).token;
  const ownerCompany = await (await api('/api/errors', owner)).json(); const plat = await (await api('/api/platform/errors', owner)).json();
  const anon = plat.find((e) => e.message.includes('anonymous'));
  console.log('11 other company sees demo errors:', ownerCompany.some((e) => e.message.includes('E2E boom')), '| manager sees anonymous:', open.some((e) => e.message.includes('anonymous')), '| platform sees anonymous:', !!anon, 'company:', anon?.company ?? 'before sign-in', 'url:', anon?.url, '| platform sees demo boom with company:', plat.find((e) => e.message.includes('E2E boom'))?.company);
  // 12 abuse limit
  const codes = []; for (let i = 0; i < 35; i++) codes.push((await api('/api/errors', null, { method: 'POST', body: JSON.stringify({ message: 'flood ' + i }) })).status);
  console.log('12 flood:', codes.filter((c) => c === 204).length, 'accepted,', codes.filter((c) => c === 429).length, 'refused');
  await b.close();
})();
