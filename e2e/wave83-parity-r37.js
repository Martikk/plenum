// Parity release R37: several alternate addresses per building (M-332); distinct complexes / buildings in the contracts
// report (M-565); technician backlog hours (M-025); building contacts on the work order (M-108); time-off notices by
// email to people without push, with "Skip email notice" (M-635, M-225); axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const login = async (email, pw) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: pw }) })).json()).token;
const signIn = async (p, email, pw) => { await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', pw); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); };
const layout = async (p, l) => { const g = p.getByRole('group', { name: 'Page layout' }); const btn = (await g.count()) ? g.getByRole('button', { name: l }) : p.getByRole('button', { name: l === 'Classic' ? 'Classic (GPP)' : l, exact: true }); if (await btn.count()) { await btn.first().click(); await p.waitForTimeout(600); } };
const ymd = (d) => d.toLocaleDateString('en-CA');

(async () => {
  const demo = await (await fetch(API + '/api/bootstrap', { headers: H(await login('manager@plenum.demo', 'plenum-demo')) })).json();
  const stamp = Date.now(); const email = `owner+${stamp}@r37.example`; const pw = 'Sites-R37-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Sites Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const req = (m) => (path, body, tok = t) => fetch(API + path, { method: m, headers: H(tok), body: body ? JSON.stringify(body) : undefined });
  const put = req('PUT'); const post = req('POST');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  const today = ymd(new Date());
  await put('/api/records/org/1', { id: 1, name: 'Harbour Strata', categories: ['Customer'] });
  await put('/api/records/building/1', { id: 1, name: 'Harbour Complex', orgId: 1, address: '9 Quay St', city: 'Vancouver' });
  await put('/api/records/building/2', { id: 2, name: 'Harbour Tower B', orgId: 1, address: '11 Quay St', city: 'Vancouver', parentBuildingId: 1 });
  await put('/api/records/building/3', { id: 3, name: 'Cedar Court', orgId: 1, address: '40 Cedar Ave', city: 'Burnaby' });
  const src = demo.contracts.find((c) => c.id === 1001); const { _v, rateLog, businessUnit, watchers, createdAt, ...ct } = src; void _v; void rateLog; void businessUnit; void watchers; void createdAt;
  const k = (id, buildingIds) => put('/api/contracts/' + id, { ...ct, id, orgId: 1, coOrgId: undefined, buildingIds, ratesTemplate: false, defaultRolePersonIds: [], active: true });
  await k(1001, [1, 2]); await k(1002, [2, 3]);
  await put('/api/records/staff/50', { id: 50, kind: 'staff', name: 'Theo Tech', initials: 'TT', group: 'Journeyman', skills: [] });
  await put('/api/records/contact/60', { id: 60, kind: 'contact', name: 'Sam Site', initials: 'SS', orgId: 1, phone: '604-555-0160', email: 'sam@site.example', positions: [{ id: 1, buildingId: 1, position: 'Site Contact', status: 'Active' }] });
  const tooMany = (await put('/api/records/building/3', { id: 3, name: 'Cedar Court', orgId: 1, address: '40 Cedar Ave', city: 'Burnaby', moreAddresses: Array(11).fill('x') })).status;
  const wt = demo.workOrders.find((w) => w.kind === 'WO' && w.roles.length);
  const role = { ...wt.roles[0], id: 1, type: 'Primary Tech', personId: 50, start: undefined, end: undefined, status: 'Assigned', skill: undefined, skillRequired: false };
  const base = { ...wt, id: undefined, _v: undefined, quoteId: undefined, orgId: 1, buildingId: 1, contractId: 1001, roles: [role], history: [], time: [], materials: [], quotedMaterials: [], quotedTime: [], watchers: [], equipmentIds: [], createdAt: new Date().toISOString() };
  const w = await (await post('/api/work-orders', { ...base, customerRequest: 'Boiler replacement', quotedTime: [{ id: 1, personId: 50, hours: 6, type: 'Regular' }], time: [{ id: 1, personId: 50, date: today, hours: 2, type: 'Regular' }] })).json();
  await post('/api/work-orders', { ...base, customerRequest: 'Done job', quotedTime: [{ id: 1, personId: 50, hours: 9, type: 'Regular' }], roles: [{ ...role, status: 'Complete' }] });

  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PE', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('CE', m.text().slice(0, 400)));
  await signIn(p, email, pw);

  // 1 M-332: other addresses, one per line; shown on the card, searchable, capped at 10 more
  { await p.goto(B + '/buildings?id=3'); await p.waitForTimeout(2500); await layout(p, 'Modern');
    await p.getByRole('button', { name: 'Edit building' }).click(); await p.waitForTimeout(500);
    const ta = p.getByRole('textbox', { name: 'Other addresses' }); await ta.click(); await p.keyboard.type('Rear entrance, 12 Cedar Lane'); await p.keyboard.press('Enter'); await p.keyboard.type('Parkade, 44 Cedar Ave');
    await p.getByRole('form', { name: 'Edit building' }).getByRole('button', { name: 'Save' }).click(); await p.waitForTimeout(1800);
    const bb = (await boot()).buildings.find((x) => x.id === 3);
    const also = await p.getByText('Also: Rear entrance, 12 Cedar Lane; Parkade, 44 Cedar Ave').count(); const ax = (await axe(p)).join(',') || 'clean';
    await p.goto(B + '/search?e=building&f.name=Parkade'); await p.waitForTimeout(2200); const found = (await p.locator('span:has-text("result")').first().innerText()).trim();
    await p.goto(B + '/buildings?id=3'); await p.waitForTimeout(2200); await layout(p, 'Classic'); const classic = await p.getByRole('textbox', { name: 'Extra Addr' }).inputValue().catch(() => 'n/a'); await layout(p, 'Modern');
    console.log('1 addresses: saved', JSON.stringify([bb.extraAddress, bb.moreAddresses]), '| shown', also > 0, '| search', found, '| classic', JSON.stringify(classic), '| 11 refused', tooMany === 400 || tooMany === 403, '| axe:', ax); }

  // 2 M-565: distinct complexes (Tower B belongs to Harbour Complex) and buildings over contracts
  { await p.goto(B + '/search?e=contract&g=type'); await p.waitForTimeout(2500);
    const head = (await p.locator('thead tr').first().innerText()).replace(/\s+/g, ' ');
    const total = (await p.locator('tfoot tr').innerText()).replace(/\s+/g, ' ');
    console.log('2 complexes: header', /Distinct complexes\s+Distinct buildings/.test(head), '| total', total, '| axe:', (await axe(p)).join(',') || 'clean'); }

  // 3 M-025: Hrs load = quoted hours not yet worked on open jobs (the completed role doesn't count)
  { await p.goto(B + '/'); await p.waitForTimeout(2500);
    const sec = p.locator('section[aria-labelledby="ts-h"]'); const hs = (await sec.locator('thead th').allInnerTexts()).map((x) => x.trim());
    const row = sec.locator('tbody tr').filter({ hasText: 'Theo Tech' }); const cells = await row.locator('td').allInnerTexts();
    console.log('3 backlog: column', hs.includes('Hrs load'), '| Theo', cells[hs.indexOf('Hrs load')]?.trim(), '| axe:', (await axe(p)).join(',') || 'clean'); }

  // 4 M-108: building contacts on the work order (modern and classic)
  { await p.goto(B + '/work-orders/view?id=' + w.id); await p.waitForTimeout(2500); await layout(p, 'Modern');
    const list = p.getByRole('list', { name: 'Building contacts' }); const modern = (await list.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
    const ax = (await axe(p)).join(',') || 'clean';
    await layout(p, 'Classic'); const classic = (await p.getByRole('list', { name: 'Building contacts' }).innerText().catch(() => '')).replace(/\s+/g, ' ').trim(); await layout(p, 'Modern');
    console.log('4 building contacts: modern', modern, '| classic', classic, '| axe:', ax); }

  // 5 M-635 / M-225: time-off decision emailed to a tech without push; "Skip email notice" suppresses it
  { const tEmail = `theo+${stamp}@mock.example`; await post('/api/users', { email: tEmail, password: 'Temp-Theo-2026', personId: 50, role: 'tech' });
    const D = ymd(new Date(Date.now() + 20 * 864e5)); const D2 = ymd(new Date(Date.now() + 40 * 864e5));
    await put('/api/simple/timeoff/801', { id: 801, personId: 50, kind: 'Vacation', start: D, end: D, status: 'Requested', requestedAt: new Date().toISOString(), requestedBy: 'Theo Tech' });
    await put('/api/simple/timeoff/802', { id: 802, personId: 50, kind: 'Training', start: D2, end: D2, status: 'Requested', requestedAt: new Date().toISOString(), requestedBy: 'Theo Tech' });
    const log0 = await (await fetch(API + '/api/mail/log', { headers: H(t) })).json();
    const reqMails = log0.filter((m) => m.kind === 'timeoff' && /Time off request: Theo Tech/.test(m.subject));
    await p.goto(B + '/dispatch'); await p.waitForTimeout(2500);
    await p.getByRole('button', { name: /^Time off/ }).first().click(); await p.waitForTimeout(800);
    const vac = p.locator('li').filter({ hasText: 'Vacation' }).filter({ has: p.getByRole('button', { name: 'Approve' }) });
    await vac.getByRole('button', { name: 'Approve' }).click(); await p.waitForTimeout(2000);
    await p.getByLabel('Skip email notice').check();
    const tr = p.locator('li').filter({ hasText: 'Training' }).filter({ has: p.getByRole('button', { name: 'Approve' }) });
    await tr.getByRole('button', { name: 'Approve' }).click(); await p.waitForTimeout(2000);
    const ax = (await axe(p)).join(',') || 'clean';
    const log = (await (await fetch(API + '/api/mail/log', { headers: H(t) })).json()).filter((m) => m.kind === 'timeoff' && m.recipients.includes(tEmail));
    const off = (await boot()).timeOff;
    console.log('5 time-off email: office request mails', reqMails.length, reqMails[0]?.status, '| approved', off.find((x) => x.id === 801)?.status, off.find((x) => x.id === 802)?.status,
      '| emails to Theo', log.length, log[0]?.subject, log[0]?.status, '| skip flag saved', off.find((x) => x.id === 802)?.skipEmail === true, '| axe:', ax); }

  await b.close();
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
