// Two-step sign-in, session revocation, company 2FA policy, admin reset, and the production CSP (injected locally).
const { chromium } = require('playwright');
const crypto = require('crypto');
const fs = require('fs');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000'; const D = process.argv[2];
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const b32 = (s) => { let bits = 0, v = 0; const o = []; for (const c of s.replace(/\s/g, '').toUpperCase()) { v = (v << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { o.push((v >>> (bits - 8)) & 255); bits -= 8; } } return Buffer.from(o); };
const totp = (secret, offset = 0) => { const m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + offset)); const h = crypto.createHmac('sha1', b32(secret)).update(m).digest(); const o = h[19] & 15; return String((((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1e6).padStart(6, '0'); };
const api = (path, token, init = {}) => fetch(API + path, { ...init, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) } });
const login = async (email, password) => (await api('/api/auth/login', null, { method: 'POST', body: JSON.stringify({ email, password }) })).json();
// Same header Netlify sends in production, but with the local API.
const CSP = fs.readFileSync(__dirname + '/../netlify.toml', 'utf8').match(/Content-Security-Policy = "([^"]+)"/)[1].replace('https://plenum-api-045a77e0c8f2.herokuapp.com', API).replace('; upgrade-insecure-requests', '');
(async () => {
  // Routed (header-injected) pages count as public to Chromium's local-network checks, which would block localhost:4000; production has no such issue.
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults,BlockInsecurePrivateNetworkRequests'] });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(B + '/**', async (route) => { const r = await route.fetch(); const h = { ...r.headers() }; if ((h['content-type'] || '').includes('text/html')) h['content-security-policy'] = CSP; await route.fulfill({ response: r, headers: h }); });
  const p = await ctx.newPage(); const csp = [];
  p.on('console', (m) => { if (/Content Security Policy|Refused to/.test(m.text())) csp.push(m.text().slice(0, 160)); });
  p.on('pageerror', (e) => console.log('PE', e.message));
  // 1 manager turns on 2FA in Settings
  await p.goto(B + '/login'); await p.waitForTimeout(1200);
  await p.fill('input[type=email]', 'manager@plenum.demo'); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000);
  await p.goto(B + '/settings'); await p.waitForTimeout(2000);
  await p.click('button:has-text("Set up two-step sign-in")', { timeout: 8000 }); await p.waitForTimeout(1500);
  const secret = (await p.locator('code').filter({ hasText: /^[A-Z2-7 ]{20,}$/ }).first().innerText()).replace(/\s/g, '');
  console.log('1 QR shown:', await p.locator('[aria-label="QR code for your authenticator app"] svg').count() === 1, '| key length:', secret.length);
  await p.fill('[aria-label="Code from the app"]', '000000'); await p.click('button:has-text("Turn on")'); await p.waitForTimeout(1000);
  console.log('2 wrong code refused:', await p.getByText(/code/i).filter({ hasText: /wrong|invalid|incorrect|match/i }).count() > 0);
  await p.fill('[aria-label="Code from the app"]', totp(secret)); await p.click('button:has-text("Turn on")'); await p.waitForTimeout(1500);
  const codes = await p.locator('.font-mono span').allInnerTexts();
  console.log('3 recovery codes shown once:', codes.length);
  await p.screenshot({ path: D + '/2fa-codes.png', fullPage: true });
  await p.click("button:has-text(\"I've saved them\")"); await p.waitForTimeout(500);
  // 4 the session that turned it on keeps working (token refreshed); still on Settings after reload
  await p.reload(); await p.waitForTimeout(2500); console.log('4 still signed in after enable:', p.url().includes('/settings'), '| status:', await p.getByText(/^On ·/).innerText().catch(() => 'none'));
  // 5 password alone is no longer enough
  const pwOnly = await login('manager@plenum.demo', 'plenum-demo'); console.log('5 password-only gives token:', !!pwOnly.token, '| asks code:', !!pwOnly.twoFactor);
  // 6 sign in through the UI with a code
  const p2 = await (await b.newContext()).newPage();
  await p2.goto(B + '/login'); await p2.waitForTimeout(1200); await p2.fill('input[type=email]', 'manager@plenum.demo'); await p2.fill('input[type=password]', 'plenum-demo'); await p2.click('button:has-text("Sign in")'); await p2.waitForTimeout(1500);
  const step2 = await p2.getByText('Two-step sign-in').count() > 0; await p2.screenshot({ path: D + '/2fa-step.png' });
  const used = totp(secret, 1); await p2.fill('input[autocomplete=one-time-code]', used); await p2.click('button:has-text("Sign in")'); await p2.waitForTimeout(3000);
  console.log('6 second step shown:', step2, '| signed in →', new URL(p2.url()).pathname);
  // 7 the same code can't be used twice (replay)
  const t = await login('manager@plenum.demo', 'plenum-demo'); const replay = await api('/api/auth/2fa', null, { method: 'POST', body: JSON.stringify({ ticket: t.ticket, code: used }) });
  console.log('7 replayed code:', replay.status);
  // 8 recovery code works once
  const rc = async () => (await api('/api/auth/2fa', null, { method: 'POST', body: JSON.stringify({ ticket: (await login('manager@plenum.demo', 'plenum-demo')).ticket, code: codes[0] }) })).status;
  console.log('8 recovery code first/second use:', await rc(), await rc());
  // 9 company policy: require for office staff → dispatcher must set up before anything else
  await p.goto(B + '/admin'); await p.waitForTimeout(2000);
  await p.locator('select').filter({ has: p.locator('option[value=office]') }).selectOption('office');
  await p.locator('section').filter({ hasText: 'Security policy' }).getByRole('button', { name: 'Save' }).click(); await p.waitForTimeout(2500);
  const disp = await login('dispatch@plenum.demo', 'plenum-demo');
  const blocked = await api('/api/records/org/1', disp.token, { method: 'PUT', body: '{}' });
  const boot = await (await api('/api/bootstrap', disp.token)).json();
  console.log('9 dispatcher must set up 2FA:', boot.me.must2fa, '| other API calls:', blocked.status);
  const p3 = await (await b.newContext()).newPage();
  await p3.goto(B + '/login'); await p3.waitForTimeout(1200); await p3.fill('input[type=email]', 'dispatch@plenum.demo'); await p3.fill('input[type=password]', 'plenum-demo'); await p3.click('button:has-text("Sign in")'); await p3.waitForTimeout(3000);
  console.log('10 forced setup screen:', await p3.getByRole('heading', { name: 'Set up two-step sign-in' }).count() > 0);
  await p3.screenshot({ path: D + '/2fa-forced.png' });
  const techBoot = await (await api('/api/bootstrap', (await login('tech@plenum.demo', 'plenum-demo')).token)).json(); console.log('11 tech not affected:', !techBoot.me.must2fa);
  // 12 policy back to optional (leave the demo as found), then admin resets the manager's 2FA
  await p.reload(); await p.waitForTimeout(2500);
  await p.locator('select').filter({ has: p.locator('option[value=office]') }).selectOption('none');
  await p.locator('section').filter({ hasText: 'Security policy' }).getByRole('button', { name: 'Save' }).click(); await p.waitForTimeout(2500);
  const row = p.locator('tr').filter({ hasText: 'manager@plenum.demo' }); console.log('12 Logins shows 2-step On:', await row.getByText('On', { exact: true }).count() > 0);
  p.once('dialog', (d) => d.accept()); await row.getByRole('button', { name: 'reset' }).click(); await p.waitForTimeout(2000);
  // resetting your own 2FA revokes sessions — this page's token must be dead now
  console.log('13 after reset old session:', (await p.evaluate(async (A) => (await fetch(A + '/api/bootstrap', { headers: { authorization: 'Bearer ' + localStorage.getItem('plenum-token') } })).status, API)));
  // 14 password change signs out other sessions
  const s1 = (await login('coordinator@plenum.demo', 'plenum-demo')).token; const s2 = (await login('coordinator@plenum.demo', 'plenum-demo')).token;
  const ch = await (await api('/api/me/password', s1, { method: 'POST', body: JSON.stringify({ current: 'plenum-demo', next: 'Coord-New-Pass-2026' }) })).json();
  console.log('14 after password change — other session:', (await api('/api/bootstrap', s2)).status, '| this session (new token):', (await api('/api/bootstrap', ch.token)).status, '| old token:', (await api('/api/bootstrap', s1)).status);
  await api('/api/me/password', ch.token, { method: 'POST', body: JSON.stringify({ current: 'Coord-New-Pass-2026', next: 'plenum-demo' }) }); // leave the demo as found
  console.log('15 CSP violations:', csp.length ? csp : 'none');
  await b.close();
})();
