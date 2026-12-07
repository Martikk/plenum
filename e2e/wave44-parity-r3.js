// Parity release R3: building page in the modern layout, opened from every building name, Back returns to the card in
// the list, office edit (T-45); every route fits a 375 px phone for office and tech (T-46); a save the server fails on
// keeps the edit, the footer says "Not saved" and Retry gets it through (T-48); axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const PHONE = { viewport: { width: 375, height: 800 }, isMobile: true, hasTouch: true };
async function signin(b, email, opts = { viewport: { width: 1440, height: 900 } }) {
  const ctx = await b.newContext(opts);
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}
const ROUTES = ['/', '/admin', '/buildings', '/buildings?id=101', '/contracts', '/contracts/view?id=1002', '/dispatch', '/equipment', '/equipment?id=506', '/exports', '/help',
  '/import', '/invoices', '/issues', '/knowledge', '/labels?building=101', '/maintenance', '/map', '/my', '/orgs', '/orgs?id=2', '/people', '/people?id=1', '/pricebook', '/procedures',
  '/projects', '/purchasing', '/quotes', '/quotes/new', '/reports', '/search', '/settings', '/work-orders', '/work-orders/new', '/work-orders/view?id=43018', '/work-orders/view?id=42997'];

(async () => {
  const b = await chromium.launch();
  const tok = await login('manager@plenum.demo');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  const m = await signin(b, 'manager@plenum.demo');

  // 1 building names open the building page (list card, WO header); its sections are there
  await m.goto(B + '/buildings'); await m.waitForTimeout(1500);
  const far = (await boot()).buildings.filter((x) => x.orgId).slice(-1)[0];
  await m.getByRole('link', { name: far.name, exact: true }).click(); await m.waitForTimeout(1500);
  const sections = [];
  for (const n of ['Open work orders', 'Equipment', 'Contracts', 'Open quotes', 'People']) if (await m.getByRole('region', { name: n }).count()) sections.push(n);
  console.log('1 page:', new URL(m.url()).search === '?id=' + far.id, '|', await m.getByRole('heading', { level: 1 }).innerText() === far.name, '|', sections.join(','), '| axe:', (await axe(m)).join(',') || 'clean');
  // 2 Back returns to the same card in the list
  await m.getByRole('main').getByRole('link', { name: 'Buildings', exact: true }).click(); await m.waitForTimeout(1500);
  const back = await m.evaluate((id) => { const el = document.getElementById('b' + id); const r = el?.getBoundingClientRect(); return [location.pathname + location.search + location.hash === '/buildings#b' + id, !!el && r.top < innerHeight && r.bottom > 0 && r.top > 0]; }, far.id);
  console.log('2 back:', back.join(' | in view: '));
  await m.goto(B + '/work-orders/view?id=43018'); await m.waitForTimeout(1800);
  await m.getByRole('heading', { level: 1 }).getByRole('link').click(); await m.waitForTimeout(1500);
  console.log('3 from WO header:', /\/buildings\?id=\d+/.test(m.url()), '| New work order:', await m.getByRole('link', { name: 'New work order' }).getAttribute('href'));

  // 4 office edits the building; the tech can't
  await m.goto(B + '/buildings?id=101'); await m.waitForTimeout(1500);
  await m.getByRole('button', { name: 'Edit building' }).click();
  const form = m.getByRole('form', { name: 'Edit building' });
  await form.getByLabel('Access notes').fill('Concierge has the mechanical room key (R3)');
  await form.getByRole('button', { name: 'Save' }).click(); await m.waitForTimeout(2000);
  const t = await signin(b, 'tech@plenum.demo', PHONE);
  await t.goto(B + '/buildings?id=101'); await t.waitForTimeout(1800);
  console.log('4 edit saved:', (await boot()).buildings.find((x) => x.id === 101).access, '| tech edit button:', await t.getByRole('button', { name: 'Edit building' }).count(),
    '| phone fits:', await t.evaluate(() => document.documentElement.scrollWidth <= 375), '| axe phone:', (await axe(t)).join(',') || 'clean');

  // 5 every route fits a 375 px phone, office and tech
  const wide = [];
  const mp = await signin(b, 'manager@plenum.demo', PHONE);
  for (const [who, p] of [['office', mp], ['tech', t]]) for (const r of ROUTES) {
    await p.goto(B + r); await p.waitForTimeout(1100);
    const w = await p.evaluate(() => document.documentElement.scrollWidth);
    if (w > 375) wide.push(`${who} ${r} ${w}`);
  }
  console.log('5 routes at 375 px:', ROUTES.length * 2, '| too wide:', wide.join('; ') || 'none');

  // 6 the server fails the save: the edit stays, the footer says Not saved, nothing rolls back
  await m.route('**/api/records/building/101', (route) => (route.request().method() === 'PUT' ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"Database unavailable"}' }) : route.continue()));
  await m.goto(B + '/buildings?id=101'); await m.waitForTimeout(1500);
  await m.getByRole('button', { name: 'Edit building' }).click();
  await m.getByRole('form', { name: 'Edit building' }).getByLabel('Building name *').fill('The Larchway (R3 retry)');
  await m.getByRole('form', { name: 'Edit building' }).getByRole('button', { name: 'Save' }).click(); await m.waitForTimeout(2000);
  const alert = m.getByRole('alert').filter({ hasText: /wasn't saved/ });
  console.log('6 failed save:', await m.getByRole('heading', { level: 1 }).innerText(), '| footer:', await m.getByText(/^Not saved · \d+$/).count(), '| alert:', await alert.count(),
    '| server still:', (await boot()).buildings.find((x) => x.id === 101).name);
  // 7 the server is back: Retry saves it, the footer is Synced again
  await m.unroute('**/api/records/building/101');
  await alert.getByRole('button', { name: 'Retry' }).click(); await m.waitForTimeout(2000);
  console.log('7 retry:', (await boot()).buildings.find((x) => x.id === 101).name, '| alert gone:', await alert.count() === 0, '| footer:', await m.getByText('Synced', { exact: true }).count());
  // 8 a save the rules refuse still rolls back with the reason (not kept as "Not saved")
  const before = (await boot()).buildings.find((x) => x.id === 101);
  await m.route('**/api/records/building/101', (route) => (route.request().method() === 'PUT' ? route.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"Name is required"}' }) : route.continue()));
  await m.getByRole('button', { name: 'Edit building' }).click();
  await m.getByRole('form', { name: 'Edit building' }).getByLabel('Building name *').fill('Refused name');
  await m.getByRole('form', { name: 'Edit building' }).getByRole('button', { name: 'Save' }).click(); await m.waitForTimeout(2500);
  console.log('8 refused:', await m.getByText('Name is required').count(), '| rolled back:', await m.getByRole('heading', { level: 1 }).innerText() === before.name, '| not-saved footer:', await m.getByText(/^Not saved/).count());

  await b.close();
})();
