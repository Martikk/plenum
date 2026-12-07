// Parity release R6 (sign-in): "Forgot password?" emails a single-use, 1-hour link; the reply is the same for unknown
// emails; using it signs out every session and remembered device (T-19). "Keep me signed in on this device": the
// session renews itself, the refresh token rotates, devices are listed in Settings and can be signed out by the user
// or an admin, which ends that device's session on its next request (T-20); axe.
const { chromium } = require('playwright');
const fs = require('fs');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const PGURL = process.env.PGURL ?? 'postgres://plenum_app:plenum_app@localhost:5432/plenum_app';
const psql = (sql) => execFileSync('psql', [PGURL, '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-c', `SET app.bypass = 'on'; ${sql}`], { encoding: 'utf8' }).trim();
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const post = (path, body, tok) => fetch(API + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body) });
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const login = async (email, password, remember) => (await post('/api/auth/login', { email, password, remember })).json();
const me = async (tok) => (await fetch(API + '/api/me/devices', { headers: H(tok) })).status;
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
/** The test can't read the email, so it swaps the newest link's stored hash for one of a token it knows. */
const plantToken = (uid, token, expired) => psql(`UPDATE password_resets SET token_hash = '${sha(token)}'${expired ? ", expires_at = now() - interval '1 minute'" : ''} WHERE id = (SELECT max(id) FROM password_resets WHERE user_id = ${uid} AND used_at IS NULL)`);

(async () => {
  const b = await chromium.launch();
  const mgr = (await login('manager@plenum.demo', 'plenum-demo')).token;
  // a login of its own (removed by the next reset), so the demo accounts keep their passwords
  const taken = new Set((await (await fetch(API + '/api/users', { headers: H(mgr) })).json()).map((u) => u.person_id));
  const person = (await (await fetch(API + '/api/bootstrap', { headers: H(mgr) })).json()).people.find((p) => p.kind === 'staff' && !taken.has(p.id));
  const email = `reset.${Date.now()}@example.com`; const pw1 = 'first-password-1';
  const created = await (await post('/api/users', { email, password: pw1, personId: person.id, role: 'tech' }, mgr)).json();
  psql(`UPDATE users SET must_change = false WHERE id = ${created.id}`);
  const uid = created.id;

  // 1 forgot password on the sign-in page: same answer for a real and an unknown email; nothing tells them apart
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message));
  await p.goto(B + '/login'); await p.waitForTimeout(1200);
  await p.getByRole('button', { name: 'Forgot password?' }).click();
  const form = p.getByRole('form', { name: 'Reset your password' });
  await form.getByLabel('Email').fill(email); await form.getByRole('button', { name: 'Email me a reset link' }).click(); await p.waitForTimeout(1200);
  const msgReal = await form.getByRole('status').innerText();
  const t0 = Date.now(); const unknown = await (await post('/api/auth/forgot', { email: 'nobody.here@example.com' })).json(); const tUnknown = Date.now() - t0;
  const t1 = Date.now(); await post('/api/auth/forgot', { email }); const tReal = Date.now() - t1;
  console.log('1 forgot:', msgReal === unknown.message, '|', msgReal, '| timing gap under 150 ms:', Math.abs(tReal - tUnknown) < 150, '| links on file:', psql(`SELECT count(*) FROM password_resets WHERE user_id = ${uid}`), 'only newest open:', psql(`SELECT count(*) FROM password_resets WHERE user_id = ${uid} AND used_at IS NULL`), '| axe:', (await axe(p)).join(',') || 'clean');

  // 2 sessions before the reset: a plain one and a remembered device
  const plain = (await login(email, pw1)).token; const kept = await login(email, pw1, true);
  console.log('2 before:', await me(plain), await me(kept.token), '| refresh token:', /^\d+\.[\w-]{20,}$/.test(kept.refreshToken));

  // 3 the link: passwords must match; then the new password works, the token leaves the address bar
  const token = crypto.randomBytes(32).toString('base64url'); plantToken(uid, token);
  await p.goto(B + '/reset?token=' + token); await p.waitForTimeout(1200);
  const urlAfter = new URL(p.url()).search;
  const rf = p.getByRole('form', { name: 'Choose a new password' });
  await rf.getByLabel('New password (min 10 characters)').fill('second-password-2'); await rf.getByLabel('Repeat new password').fill('second-password-X');
  await rf.getByRole('button', { name: 'Set new password' }).click(); await p.waitForTimeout(500);
  const mismatch = await rf.getByRole('alert').innerText();
  await rf.getByLabel('Repeat new password').fill('second-password-2'); await rf.getByRole('button', { name: 'Set new password' }).click(); await p.waitForTimeout(1500);
  console.log('3 reset:', await rf.getByRole('status').innerText(), '| mismatch:', mismatch, '| token in URL after load:', urlAfter !== '', '| axe:', (await axe(p)).join(',') || 'clean');

  // 4 single use; every old session and remembered device is out; old password refused, new one works
  const again = await post('/api/auth/reset', { token, password: 'third-password-3' });
  const oldRefresh = await post('/api/auth/refresh', { refreshToken: kept.refreshToken });
  console.log('4 after:', again.status, (await again.json()).error, '| old sessions:', await me(plain), await me(kept.token), '| old device refresh:', oldRefresh.status,
    '| old password:', (await post('/api/auth/login', { email, password: pw1 })).status, '| new password:', (await post('/api/auth/login', { email, password: 'second-password-2' })).status);

  // 5 an expired link is refused
  await post('/api/auth/forgot', { email }); const t2 = crypto.randomBytes(32).toString('base64url'); plantToken(uid, t2, true);
  const exp = await post('/api/auth/reset', { token: t2, password: 'third-password-3' });
  console.log('5 expired:', exp.status, (await exp.json()).error, '| too many for this email:', (await post('/api/auth/forgot', { email })).status, (await post('/api/auth/forgot', { email })).status);

  // 6 keep me signed in: the 12-hour session is gone, the app renews it from the device token (which rotates)
  const ctx2 = await b.newContext({ viewport: { width: 1440, height: 900 } }); const q = await ctx2.newPage(); q.on('pageerror', (e) => console.log('PE', e.message));
  await q.goto(B + '/login'); await q.waitForTimeout(1200);
  await q.fill('input[type=email]', email); await q.fill('input[type=password]', 'second-password-2');
  await q.getByLabel('Keep me signed in on this device').check(); await q.click('button:has-text("Sign in")'); await q.waitForTimeout(3000);
  const r1 = await q.evaluate(() => localStorage.getItem('plenum-refresh'));
  await q.evaluate(() => localStorage.removeItem('plenum-token'));
  await q.goto(B + '/my'); await q.waitForTimeout(3000);
  const r2 = await q.evaluate(() => localStorage.getItem('plenum-refresh'));
  const reused = await post('/api/auth/refresh', { refreshToken: r1 });
  console.log('6 remembered:', !!r1, '| still in after losing the session:', new URL(q.url()).pathname, '| rotated:', !!r2 && r2 !== r1, '| old device token:', reused.status);

  // 7 Settings lists the devices; signing out the other one ends its session on its next request
  const other = await login(email, 'second-password-2', true);
  await q.goto(B + '/settings'); await q.waitForTimeout(2500);
  const list = q.getByRole('region', { name: 'Signed-in devices' });
  const items = await list.locator('li').count(); const current = await list.getByText('this device', { exact: true }).count();
  await list.locator('li', { hasNotText: 'this device' }).first().getByRole('button', { name: 'Sign out' }).click(); await q.waitForTimeout(1500);
  console.log('7 devices:', items, current, '| after sign-out:', await list.locator('li').count(), '| other session:', await me(other.token), '| other refresh:', (await post('/api/auth/refresh', { refreshToken: other.refreshToken })).status, '| axe:', (await axe(q)).join(',') || 'clean');

  // 8 an admin signs the login out of every device: the remembered browser lands on the sign-in page
  const m = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await m.goto(B + '/login'); await m.waitForTimeout(1200); await m.fill('input[type=email]', 'manager@plenum.demo'); await m.fill('input[type=password]', 'plenum-demo'); await m.click('button:has-text("Sign in")'); await m.waitForTimeout(2500);
  m.on('dialog', (d) => d.accept());
  await m.goto(B + '/admin'); await m.waitForTimeout(2500);
  await m.getByRole('button', { name: `Sign out remembered devices of ${email}` }).click(); await m.waitForTimeout(1500);
  const note = await m.getByRole('status').filter({ hasText: 'signed out' }).innerText();
  await q.goto(B + '/my'); await q.waitForTimeout(3500);
  const techTry = await fetch(API + `/api/users/${uid}/devices`, { method: 'DELETE', headers: H((await login('tech@plenum.demo', 'plenum-demo')).token) });
  console.log('8 admin:', note.replace(email, '<login>'), '| remembered browser now at:', new URL(q.url()).pathname, '| refresh token cleared:', await q.evaluate(() => localStorage.getItem('plenum-refresh')) === null, '| non-admin:', techTry.status);

  await b.close();
})();
