// Offline field work: tech edits a work order with no connection, reloads the app offline,
// the office edits the same work order meanwhile, connection returns → both sets of changes on the server.
const { chromium } = require('playwright');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000'; const D = process.argv[2];
async function signin(b, email, mobile) {
  const ctx = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PE', e.message)); p.on('dialog', d => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1500);
  await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo');
  await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); return { p, ctx };
}
const WO = 43018;
(async () => {
  const b = await chromium.launch();
  const { p: t, ctx: tc } = await signin(b, 'tech@plenum.demo', true);
  await t.goto(B + `/work-orders/view?id=${WO}`); await t.waitForTimeout(2500);
  const swReady = await t.evaluate(async () => { const r = await navigator.serviceWorker.ready; await new Promise((ok) => setTimeout(ok, 3000)); return !!r.active; });
  const cached = await t.evaluate(async () => { const ks = await caches.keys(); let n = 0; for (const k of ks) n += (await (await caches.open(k)).keys()).length; return n; });
  console.log('1 service worker active:', swReady, '| cached files:', cached);

  await tc.setOffline(true); await t.waitForTimeout(500);
  await t.click('button:has-text("History")');
  await t.fill('input[placeholder*="ote"]', 'Offline: unit back online, contactor replaced'); await t.click('div:has(> select[aria-label="Note flag"]) > button'); await t.waitForTimeout(1500);
  await t.click('button:has-text("Overview")'); await t.waitForTimeout(500);
  const wp = t.locator('textarea').nth(1); await wp.fill('Replaced contactor (done offline)'); await wp.blur(); await t.waitForTimeout(1500);
  console.log('2 offline banner:', (await t.getByRole('status').first().innerText().catch(() => 'none')).replace(/\s+/g, ' '));
  console.log('3 outbox entries:', await t.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('plenum-outbox') || '{}')).length));

  await t.reload(); await t.waitForTimeout(3500);
  console.log('4 app opens offline after reload:', await t.locator('h1').first().innerText().catch(() => 'FAILED'), '| offline note still there:', await (async () => { await t.click('button:has-text("History")').catch(() => {}); return t.getByText('Offline: unit back online').count(); })());
  await t.screenshot({ path: D + '/offline.png' });

  // Office edits the same work order meanwhile
  const tok = await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'dispatch@plenum.demo', password: 'plenum-demo' }) })).json();
  const H = { authorization: 'Bearer ' + tok.token, 'content-type': 'application/json' };
  const cur = await (await fetch(`${API}/api/work-orders/${WO}`, { headers: H })).json();
  cur.po = 'PO-OFFICE-777'; cur.history = [{ id: 880001, at: new Date().toISOString(), by: 'Rafael Ortiz', kind: 'Note', text: 'Office: customer asked for invoice by email' }, ...cur.history];
  const put = await fetch(`${API}/api/work-orders/${WO}`, { method: 'PUT', headers: H, body: JSON.stringify(cur) });
  console.log('5 office saved meanwhile:', put.status);

  await tc.setOffline(false); await t.waitForTimeout(6000);
  console.log('6 notice:', await t.getByText(/both sets of changes were kept|made offline to \d+ records? are saved/).first().innerText().catch(() => 'none'));
  console.log('7 outbox after reconnect:', await t.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('plenum-outbox') || '{}')).length));
  const srv = await (await fetch(`${API}/api/work-orders/${WO}`, { headers: H })).json();
  console.log('8 server has tech note:', srv.history.some((h) => h.text.startsWith('Offline: unit back online')), '| tech work performed:', srv.workPerformed === 'Replaced contactor (done offline)', '| office PO:', srv.po, '| office note:', srv.history.some((h) => h.id === 880001));
  await b.close();
})();
