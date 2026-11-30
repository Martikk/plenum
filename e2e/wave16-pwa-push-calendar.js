// Installable app, push notifications end to end, calendar feed.
// A local fake push service (allowed only outside production) receives what the API sends: we check the VAPID
// signature and decrypt the payload like a browser would. Then the service worker gets a real push via CDP.
const { chromium } = require('playwright');
const http = require('http'); const crypto = require('crypto');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000'; const D = process.argv[2];
const api = (path, token, init = {}) => fetch(API + path, { ...init, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) } });
const login = async (email) => (await (await api('/api/auth/login', null, { method: 'POST', body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const u8 = (s) => Buffer.from(s, 'base64url');
const hmac = (k, d) => crypto.createHmac('sha256', k).update(d).digest();
function decrypt(ua, auth, msg) {
  const salt = msg.subarray(0, 16); const n = msg[20]; const as = msg.subarray(21, 21 + n); const ct = msg.subarray(21 + n);
  const prk = hmac(salt, hmac(hmac(auth, ua.computeSecret(as)), Buffer.concat([Buffer.from('WebPush: info\0'), ua.getPublicKey(), as, Buffer.from([1])])));
  const d = crypto.createDecipheriv('aes-128-gcm', hmac(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01')).subarray(0, 16), hmac(prk, Buffer.from('Content-Encoding: nonce\0\x01')).subarray(0, 12));
  d.setAuthTag(ct.subarray(-16)); const pt = Buffer.concat([d.update(ct.subarray(0, -16)), d.final()]); return JSON.parse(pt.subarray(0, -1).toString());
}
function vapidOk(h, serverKey) {
  const [, t, k] = h.match(/^vapid t=([^,]+), k=(.+)$/) || []; if (k !== serverKey) return false;
  const [a, b, s] = t.split('.'); const raw = u8(k);
  const key = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') }, format: 'jwk' });
  return crypto.verify('sha256', Buffer.from(a + '.' + b), { key, dsaEncoding: 'ieee-p1363' }, u8(s));
}
(async () => {
  // fake push service with one "device" per user
  const devices = {}; const inbox = {};
  const srv = http.createServer((req, res) => { const id = req.url.split('/').pop(); const chunks = []; req.on('data', (c) => chunks.push(c)); req.on('end', () => {
    (inbox[id] ||= []).push({ auth: req.headers.authorization, enc: req.headers['content-encoding'], body: Buffer.concat(chunks) }); res.writeHead(id === 'gone' ? 410 : 201); res.end(); }); }).listen(9911);
  const fakeDevice = async (name, token) => { const ua = crypto.createECDH('prime256v1'); ua.generateKeys(); const auth = crypto.randomBytes(16); devices[name] = { ua, auth };
    return (await api('/api/me/push', token, { method: 'POST', body: JSON.stringify({ endpoint: `http://localhost:9911/push/${name}`, keys: { p256dh: ua.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } }) })).status; };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const read = (name) => (inbox[name] || []).map((m) => decrypt(devices[name].ua, devices[name].auth, m.body));

  // Push needs a non-incognito profile and the full (new) headless Chromium; the old headless shell denies notifications.
  const ctx = await chromium.launchPersistentContext(require('os').tmpdir() + '/plenum-e2e-' + Date.now(), { channel: 'chromium', viewport: { width: 1280, height: 860 } });
  const b = ctx; await ctx.grantPermissions(['notifications'], { origin: B });
  const p = ctx.pages()[0] || await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message));
  // 1 installable
  await p.goto(B + '/login'); await p.waitForTimeout(1500);
  await p.fill('input[type=email]', 'tech@plenum.demo'); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3500);
  const cdp = await ctx.newCDPSession(p);
  const inst = await cdp.send('Page.getInstallabilityErrors');
  const man = await (await fetch(B + '/manifest.webmanifest')).json();
  console.log('1 installability errors:', JSON.stringify(inst.installabilityErrors), '| manifest:', man.name, man.display, man.icons.length, 'icons');
  // 2 the tech's /my page shows the device card
  await p.goto(B + '/my'); await p.waitForTimeout(2500);
  console.log('2 device card on My jobs:', await p.getByRole('heading', { name: 'This device' }).count(), '| calendar link:', /\/api\/calendar\/.+\.ics$/.test(await p.getByLabel('Calendar link').inputValue()));
  // 3 real browser subscription: Chromium registers with Google's push service (android.clients.google.com), blocked in the sandbox
  await p.getByRole('button', { name: 'Turn on notifications' }).click({ timeout: 4000 }).catch(() => {}); await p.waitForTimeout(23000);
  // Informational only (not in expectations.json): depends on the environment — is the vendor push service reachable,
  // does headless Chromium answer the permission request (in GitHub Actions it never does). Steps 4–11 cover the push path.
  const card = p.locator('section[aria-labelledby=device-h]');
  const sub = await card.getByText('On for this device').count() ? 'on' : await card.locator('[role=status]').count() ? (await card.locator('[role=status]').innerText()).slice(0, 90)
    : 'state: ' + (await card.innerText()).split('\n').filter((l) => /notification|Turn on|Blocked|support/i.test(l)).join(' / ').slice(0, 160);
  console.log('3 browser subscribe:', /^on$|^Done|Couldn't reach|weren't allowed/.test(sub) ? 'handled' : sub);
  await p.screenshot({ path: D + '/device-card.png', fullPage: true });

  // 4 server → push service: a dispatcher assigns the tech; the tech's device gets an encrypted, signed push
  const tech = await login('tech@plenum.demo'); const disp = await login('dispatch@plenum.demo'); const mgr = await login('manager@plenum.demo');
  const { publicKey } = await (await api('/api/push/key', tech)).json();
  console.log('4 subscribe status:', await fakeDevice('tech', tech), await fakeDevice('dispatch', disp), '| bad endpoint:', (await api('/api/me/push', tech, { method: 'POST', body: JSON.stringify({ endpoint: 'ftp://x', keys: { p256dh: 'a', auth: 'b' } }) })).status);
  const boot = await (await api('/api/bootstrap', disp)).json(); const techPid = (await (await api('/api/bootstrap', tech)).json()).me.personId;
  const w = boot.workOrders.find((x) => x.kind === 'WO' && !x.closed && !x.roles.some((r) => r.personId === techPid));
  const start = new Date(Date.now() + 2 * 86400000); start.setUTCHours(17, 0, 0, 0);
  const upd = { ...w, roles: [...w.roles, { id: Date.now(), type: 'Secondary Tech', status: 'Assigned', personId: techPid, start: start.toISOString(), end: new Date(start.getTime() + 3 * 3600000).toISOString() }] };
  const put = await api(`/api/work-orders/${w.id}`, disp, { method: 'PUT', body: JSON.stringify(upd) }); await wait(1500);
  const got = read('tech');
  console.log('5 assign → tech push:', put.status, '|', got.map((m) => m.title).join(' / '), '| url:', got[0]?.url, '| VAPID valid:', vapidOk(inbox.tech?.[0]?.auth || '', publicKey), '| encoding:', inbox.tech?.[0]?.enc, '| dispatcher (did it) got:', read('dispatch').length);
  // 6 move the visit
  const v2 = (await (await api(`/api/work-orders/${w.id}`, mgr)).json()); const moved = { ...v2, roles: v2.roles.map((r) => r.personId === techPid ? { ...r, start: new Date(start.getTime() + 86400000).toISOString() } : r) }; delete moved._v;
  await api(`/api/work-orders/${w.id}`, mgr, { method: 'PUT', body: JSON.stringify(moved) }); await wait(1500);
  console.log('6 moved → tech:', read('tech').slice(-1)[0]?.title, '|', read('tech').slice(-1)[0]?.body);
  // 7 customer portal request → office device
  const cust = await login('customer@plenum.demo'); const portal = await (await api('/api/portal', cust)).json();
  await api('/api/portal/requests', cust, { method: 'POST', body: JSON.stringify({ buildingId: portal.buildings[0].id, description: 'Water leaking from ceiling in unit 4B', name: 'Jordan Lee', urgency: 'High' }) }); await wait(1500);
  console.log('7 portal request → dispatcher:', read('dispatch').slice(-1)[0]?.title);
  // 8 expired subscription is removed
  await fakeDevice('gone', tech); await api('/api/me/push/test', tech, { method: 'POST' }); await wait(1500);
  const left = await (await api('/api/me/push', tech)).json();
  console.log('8 410 from push service → device removed; tech devices now:', left.devices);
  // 9 service worker shows the notification (real push event via CDP)
  await p.goto(B + '/my'); await p.waitForTimeout(1500);
  await cdp.send('ServiceWorker.enable'); const regs = await new Promise((r) => { cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => r(e.registrations)); setTimeout(() => r([]), 3000); });
  const reg = regs.find((x) => x.scopeURL.startsWith(B));
  if (reg) {
    await cdp.send('ServiceWorker.deliverPushMessage', { origin: B, registrationId: reg.registrationId, data: JSON.stringify({ title: 'New assignment: WO #1 · Test', body: 'Primary Tech', url: '/my', tag: 't1' }) }); await p.waitForTimeout(1500);
    const shown = await p.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => n.title + ' | ' + n.body));
    console.log('9 service worker displayed:', shown);
  } else console.log('9 no service worker registration found');
  // 10 calendar feed
  const cal = (await (await api('/api/me/calendar', tech)).json()).url; const ics = await (await fetch(cal)).text();
  const ev = (ics.match(/BEGIN:VEVENT/g) || []).length;
  console.log('10 ICS:', (await fetch(cal)).headers.get('content-type'), '| events:', ev, '| has new visit:', ics.includes(`UID:wo-${w.id}-role-`), '| unfolded summary:', (ics.replace(/\r\n /g, '').match(/SUMMARY:[^\r]+/) || [])[0]);
  const renewed = (await (await api('/api/me/calendar', tech, { method: 'POST' })).json()).url;
  console.log('11 old link after renew:', (await fetch(cal)).status, '| new link:', (await fetch(renewed)).status, '| bogus token:', (await fetch(API + '/api/calendar/xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx.ics')).status, '| customer calendar:', (await api('/api/me/calendar', cust)).status);
  require('fs').writeFileSync(D + '/tech.ics', ics);
  // cleanup: drop the extra assignment and fake devices
  const v3 = await (await api(`/api/work-orders/${w.id}`, mgr)).json(); delete v3._v; v3.roles = v3.roles.filter((r) => r.personId !== techPid);
  await api(`/api/work-orders/${w.id}`, mgr, { method: 'PUT', body: JSON.stringify(v3) });
  for (const [n, t] of [['tech', tech], ['dispatch', disp]]) await api('/api/me/push', t, { method: 'DELETE', body: JSON.stringify({ endpoint: `http://localhost:9911/push/${n}` }) });
  await b.close(); srv.close();
})();
