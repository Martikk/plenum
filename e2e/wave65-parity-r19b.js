// Parity release R19 (second part): business unit required on new contracts; organization card › new project;
// created date on organizations and people (and a contact save can't overwrite a staff record); Admin read-only mode
// (in a fresh company, so a failure can't freeze the demo data); axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email, pw = 'plenum-demo') => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: pw }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const layout = async (p, l) => { const g = p.getByRole('group', { name: 'Page layout' }); const btn = (await g.count()) ? g.getByRole('button', { name: l }) : p.getByRole('button', { name: l === 'Classic' ? 'Classic (GPP)' : l, exact: true }); if (await btn.count()) { await btn.first().click(); await p.waitForTimeout(600); } };
const today = () => new Date().toISOString().slice(0, 10);

(async () => {
  const tok = await login('manager@plenum.demo');
  const boot = async (t = tok) => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  const put = (path, body, t = tok) => fetch(API + path, { method: 'PUT', headers: H(t), body: JSON.stringify(body) });
  const post = (path, body, t = tok) => fetch(API + path, { method: 'POST', headers: H(t), body: JSON.stringify(body) });
  const del = (path, t = tok) => fetch(API + path, { method: 'DELETE', headers: H(t) });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const m = await ctx.newPage(); m.on('pageerror', (e) => console.log('PE', e.message)); m.on('dialog', (d) => d.accept());
  await m.goto(B + '/login'); await m.waitForTimeout(1200); await m.fill('input[type=email]', 'manager@plenum.demo'); await m.fill('input[type=password]', 'plenum-demo'); await m.click('button:has-text("Sign in")'); await m.waitForTimeout(2500);
  const count = async (u, p = m) => { await p.goto(B + u); await p.waitForTimeout(2200); const t = (await p.locator('span:has-text("result"), :text("Search Results")').first().innerText()).trim(); return Number((t.match(/of (\d+)\)/) ?? t.match(/^(\d+) result/) ?? [0, -1])[1]); };

  // 1 new contracts need a business unit; the New contract form offers one
  { const d = await boot(); const id = Math.max(...d.contracts.map((c) => c.id)) + 1; const src = d.contracts.find((c) => c.id === 1005);
    const { _v, businessUnit, ...rest } = src; void _v; void businessUnit;
    const st = (await put('/api/contracts/' + id, { ...rest, id, rateLog: [] })).status;
    const ex = (await put('/api/contracts/1005', src)).status;
    await m.goto(B + '/contracts'); await m.waitForTimeout(2200); await layout(m, 'Modern');
    await m.getByRole('button', { name: 'New contract' }).click(); await m.waitForTimeout(500);
    const sel = m.locator('div.card').filter({ has: m.getByRole('heading', { name: 'New contract' }) }).getByLabel('Business unit');
    console.log('1 business unit: new without one', st, '| existing contract still saves', ex, '| form default:', await sel.inputValue().catch(() => 'none'), '| axe:', (await axe(m)).join(',') || 'clean'); }

  // 2 organization card › new project
  { for (const p of (await boot()).projects.filter((x) => x.name === 'R19 org project')) await del('/api/simple/projects/' + p.id);
    await m.goto(B + '/orgs?id=2'); await m.waitForTimeout(2500); await layout(m, 'Classic');
    await m.getByRole('tab', { name: /^Projects/ }).first().click(); await m.waitForTimeout(500);
    await m.getByLabel('New project name').fill('R19 org project'); await m.getByRole('button', { name: 'Add project' }).click(); await m.waitForTimeout(3000);
    const p = (await boot()).projects.find((x) => x.name === 'R19 org project');
    console.log('2 org project:', !!p, p && p.orgId, p && p.status, '| opened:', p ? m.url().endsWith('id=' + p.id) : false);
    if (p) await del('/api/simple/projects/' + p.id); }

  // 3 a fresh company: created date on orgs and people; read-only mode blocks changes, then lifts
  { const stamp = Date.now(); const email = `owner+${stamp}@readonly.example`;
    const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Read Only Co ${stamp}`, name: 'Owner', email, password: 'Read-Only-2026' }) })).json()).token;
    try {
      const o = await (await put('/api/records/org/1', { id: 1, name: 'Strata One', categories: ['Customer'] }, t)).json();
      const staffClash = (await put('/api/records/contact/1', { id: 1, name: 'Pat Contact', initials: 'PC', kind: 'contact', orgId: 1 }, t)).status;
      const c = await (await put('/api/records/contact/2', { id: 2, name: 'Pat Contact', initials: 'PC', kind: 'contact', orgId: 1 }, t)).json();
      const on = await post('/api/admin/freeze', { on: true, note: 'Migration test' }, t);
      const blocked = await put('/api/records/org/1', { ...o, name: 'Changed' }, t);
      const msg = (await blocked.json()).error; const read = (await fetch(API + '/api/bootstrap', { headers: H(t) })).status;
      const settingsFreeze = (await boot(t)).settings.freeze;
      const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
      await p.goto(B + '/login'); await p.waitForTimeout(1000); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'Read-Only-2026'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000);
      const banner = await p.getByRole('alert').filter({ hasText: 'Read-only mode: Migration test' }).count();
      const orgsToday = await count(`/search?e=org&f.created.from=${today()}`, p); const peopleToday = await count(`/search?e=person&f.created.from=${today()}`, p);
      await p.goto(B + '/admin'); await p.waitForTimeout(2500);
      const card = p.getByRole('region', { name: 'Read-only mode' });
      const cardOn = await card.getByRole('button', { name: 'Switch off' }).count();
      const ax = (await axe(p)).join(',') || 'clean';
      await card.getByRole('button', { name: 'Switch off' }).click(); await p.waitForTimeout(3000);
      const ok = (await put('/api/records/org/1', { ...o, name: 'Changed' }, t)).status;
      const techOff = await post('/api/admin/freeze', { on: false }, tok);
      console.log('3 created: org', !!o.createdAt, '| person', !!c.createdAt, '| contact save on a staff id refused', staffClash, '| search today', orgsToday, peopleToday);
      console.log('  read-only: on', on.status, '| change refused', blocked.status, /read-only mode \(Migration test\)/.test(msg), '| reading', read, '| in settings', !!settingsFreeze, '| banner', banner,
        '| admin card', cardOn, '| switched off, change saves', ok, '| axe:', ax);
      void techOff;
    } finally { await post('/api/admin/freeze', { on: false }, t); } }

  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
