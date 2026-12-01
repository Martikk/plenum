// Assistant and address lookup with no keys on the server (the CI default): features stay hidden or explain why,
// the server refuses cleanly, settings validate; drive-time estimates on the map. (With keys: unit tests use mocks.)
const { chromium } = require('playwright');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
async function signin(b, email) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route('https://tile.openstreetmap.org/**', (r) => r.fulfill({ status: 204, body: '' }));
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
(async () => {
  const b = await chromium.launch();
  const m = await signin(b, 'manager@plenum.demo');
  const tok = await login('manager@plenum.demo');
  const st = await (await fetch(API + '/api/ai/status', { headers: H(tok) })).json();
  console.log('1 ai status: configured', st.configured, '| model', st.model);
  await m.goto(B + '/settings'); await m.waitForTimeout(2000);
  const sec = m.getByRole('region', { name: 'Assistant (AI)' });
  console.log('2 settings:', await sec.getByText(/sent to Anthropic/).count(), '| not set up note:', await sec.getByText(/needs an ANTHROPIC_API_KEY/).count());
  await m.goto(B + '/work-orders/view?id=43018'); await m.waitForTimeout(2000);
  console.log('3 assistant panel hidden:', await m.getByRole('region', { name: 'Assistant' }).count() === 0);
  const r1 = await fetch(API + '/api/ai/wo/43018', { method: 'POST', headers: H(tok), body: JSON.stringify({ task: 'summary' }) });
  const r2 = await fetch(API + '/api/ai/equipment/506', { method: 'POST', headers: H(tok), body: '{}' });
  const r3 = await fetch(API + '/api/ai/wo/43018', { method: 'POST', headers: H(await login('customer@plenum.demo')), body: JSON.stringify({ task: 'summary' }) });
  console.log('4 server:', r1.status, (await r1.json()).error, '| equipment:', r2.status, '| customer:', r3.status);
  const bad = await fetch(API + '/api/settings', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...(await (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json()).settings, aiEnabled: 'yes' }) });
  console.log('5 aiEnabled must be boolean:', bad.status);
  // 6 buildings: locate-all offered for buildings without a position (office); techs don't see it
  await m.goto(B + '/buildings'); await m.waitForTimeout(1500);
  console.log('6 locate button:', (await m.getByRole('button', { name: /^Locate \d+ without a position/ }).innerText().catch(() => 'none')).replace(/\d+/, 'N'));
  const tt = await login('tech@plenum.demo');
  const g = await fetch(API + '/api/geo/buildings', { method: 'POST', headers: H(tt), body: JSON.stringify({ ids: [104] }) });
  const g2 = await fetch(API + '/api/geo/buildings', { method: 'POST', headers: H(tok), body: JSON.stringify({ ids: [] }) });
  console.log('7 geo: tech', g.status, '| no ids', g2.status);
  // 8 map: drive-time estimate on multi-stop routes
  await m.goto(B + '/map'); await m.waitForTimeout(2500);
  const multi = m.locator('section[aria-label^="Route for"]').filter({ hasText: '2 stops' }).first();
  console.log('8 route header:', /~[\d.]+ km, ~\d+ min driving \(est\.\)/.test(await multi.innerText()));
  // 9 help: practice section
  await m.goto(B + '/help'); await m.waitForTimeout(1000);
  console.log('9 help practice:', await m.getByRole('heading', { name: 'Practice without touching real data' }).count());
  await b.close();
})();
