// Test copy: a manager makes a separate company holding a copy of every record, signs in to it as name+test@…,
// sees the test-copy banner; changes there don't reach live work; email never leaves the copy; encrypted site
// codes still open; refresh replaces it; delete removes it and its login; only management can make one; axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const api = async (tok, path, init = {}) => fetch(API + path, { ...init, headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json', ...(init.headers ?? {}) } });
const boot = async (tok) => (await api(tok, '/api/bootstrap')).json();
async function signin(b, email) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}
(async () => {
  const b = await chromium.launch();
  const tok = await login('manager@plenum.demo');
  // site codes on a building, so the copy has something encrypted to carry over
  await api(tok, '/api/secure/building/101', { method: 'PUT', body: JSON.stringify({ text: 'Lockbox 2210' }) });
  const live = await boot(tok);

  // 1 manager makes the copy from Admin
  const m = await signin(b, 'manager@plenum.demo');
  await m.goto(B + '/admin'); await m.waitForTimeout(1800);
  await m.getByRole('button', { name: 'Make a test copy' }).click(); await m.waitForTimeout(3000);
  console.log('1 made:', (await m.getByRole('status').filter({ hasText: 'Copied' }).innerText()).replace(/Copied \d+ records/, 'Copied N records'));
  console.log('2 admin axe:', (await axe(m)).join(',') || 'clean');

  // 3 sign in to the copy: same records, banner on every screen
  const tTok = await login('manager+test@plenum.demo');
  const copy = await boot(tTok);
  const same = ['orgs', 'buildings', 'equipment', 'people', 'contracts', 'workOrders', 'invoices', 'profiles'].every((k) => copy[k].length === live[k].length);
  console.log('3 copy:', copy.tenant.name, '| test copy:', copy.tenant.testCopy, '| same records:', same, '| auto emails off:', JSON.stringify(copy.settings.autoEmail));
  const t = await signin(b, 'manager+test@plenum.demo');
  await t.goto(B + '/work-orders'); await t.waitForTimeout(1800);
  console.log('4 banner:', await t.getByRole('note').filter({ hasText: 'Test copy of' }).count(), '| axe:', (await axe(t)).join(',') || 'clean');

  // 5 a change in the copy stays there
  const w = copy.workOrders.find((x) => x.id === 43018);
  await api(tTok, '/api/work-orders/43018', { method: 'PUT', body: JSON.stringify({ ...w, customerRequest: 'Changed in the test copy' }) });
  console.log('5 copy changed:', (await boot(tTok)).workOrders.find((x) => x.id === 43018).customerRequest, '| live untouched:', (await boot(tok)).workOrders.find((x) => x.id === 43018).customerRequest !== 'Changed in the test copy');

  // 6 email never leaves the copy
  const mail = await (await api(tTok, '/api/mail/send', { method: 'POST', body: JSON.stringify({ kind: 'test', to: ['x@example.com'], subject: 'Hello', body: 'Test' }) })).json();
  console.log('6 email:', mail.status, '|', mail.error);
  // 7 encrypted codes carried over
  console.log('7 site codes:', (await (await api(tTok, '/api/secure/building/101')).json()).text);
  // 8 nobody but the maker can sign in to the copy; inside the copy you can't make another
  console.log('8 dispatcher+test login:', !(await login('dispatch+test@plenum.demo')), '| copy of a copy:', (await api(tTok, '/api/admin/test-copy', { method: 'POST' })).status);
  // 9 only management
  console.log('9 dispatcher:', (await api(await login('dispatch@plenum.demo'), '/api/admin/test-copy', { method: 'POST' })).status);

  // 10 refresh: the change in the copy is gone
  await m.goto(B + '/admin'); await m.waitForTimeout(1800);
  await m.getByRole('button', { name: 'Refresh test copy' }).click(); await m.waitForTimeout(3000);
  const t2 = await login('manager+test@plenum.demo');
  console.log('10 refreshed:', (await boot(t2)).workOrders.find((x) => x.id === 43018).customerRequest !== 'Changed in the test copy');

  // 11 delete: copy and its login are gone
  await m.getByRole('button', { name: 'Delete test copy' }).click(); await m.waitForTimeout(2500);
  console.log('11 deleted:', await m.getByRole('button', { name: 'Make a test copy' }).count(), '| login gone:', !(await login('manager+test@plenum.demo')));
  await api(tok, '/api/secure/building/101', { method: 'PUT', body: JSON.stringify({ text: '' }) });
  await b.close();
})();
