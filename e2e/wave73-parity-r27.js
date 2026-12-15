// Parity release R27: System Access tab on a person (M-292); project milestone status (M-586); equipment worksheet for a
// quote (M-605/M-721); notify staff from a note on any card (M-030); email dialog picks several files (M-028); axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const login = async (email, pw = 'plenum-demo') => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: pw }) })).json()).token;
const signIn = async (p, email, pw) => { await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', pw); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); };
const layout = async (p, l) => { const g = p.getByRole('group', { name: 'Page layout' }); const btn = (await g.count()) ? g.getByRole('button', { name: l }) : p.getByRole('button', { name: l === 'Classic' ? 'Classic (GPP)' : l, exact: true }); if (await btn.count()) { await btn.first().click(); await p.waitForTimeout(600); } };

(async () => {
  const demo = await (await fetch(API + '/api/bootstrap', { headers: H(await login('manager@plenum.demo')) })).json();
  const stamp = Date.now(); const email = `owner+${stamp}@r27.example`; const pw = 'Sheet-R27-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Sheet Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const put = (path, body) => fetch(API + path, { method: 'PUT', headers: H(t), body: JSON.stringify(body) });
  const post = (path, body) => fetch(API + path, { method: 'POST', headers: H(t), body: JSON.stringify(body) });
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  await put('/api/records/org/1', { id: 1, name: 'Harbour Strata', categories: ['Customer'] });
  await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St', city: 'Vancouver' });
  { const src = demo.contracts.find((c) => c.id === 1005); const { _v, rateLog, businessUnit, watchers, createdAt, ...ct } = src; void _v; void rateLog; void businessUnit; void watchers; void createdAt;
    await put('/api/contracts/1001', { ...ct, id: 1001, orgId: 1, coOrgId: undefined, buildingIds: [1], ratesTemplate: false, defaultRolePersonIds: [] }); }
  await put('/api/records/staff/50', { id: 50, kind: 'staff', name: 'Theo Tech', initials: 'TT', group: 'Journeyman', skills: [], email: 'theo@mock.example' });
  await put('/api/records/equipment/1', { id: 1, buildingId: 1, type: 'Rooftop unit', tag: 'RTU-1', manufacturer: 'Carrier', model: '48TC', serial: 'SN-4410', refrigerant: 'R-410A', voltage: '208', phase: '3', filters: '2x 20x25x2' });
  await put('/api/records/equipment/2', { id: 2, buildingId: 1, type: 'Boiler', tag: 'B-1', manufacturer: 'Lochinvar', serial: 'LB-77' });
  const wt = demo.workOrders.find((w) => w.kind === 'WO' && w.roles.length);
  const q = await (await post('/api/work-orders', { ...wt, id: undefined, _v: undefined, quoteId: undefined, kind: 'QO', quoteStatus: 'Draft', orgId: 1, buildingId: 1, contractId: 1001, roles: [], history: [], time: [], materials: [], quotedMaterials: [], quotedTime: [], watchers: [], equipmentIds: [1], customerRequest: 'Replace RTU-1 compressor', createdAt: new Date().toISOString() })).json();
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  p.on('pageerror', (e) => console.log('PE', e.message));
  await signIn(p, email, pw);

  // 1 System Access: the owner's own person card lists their login; a tech can't see the tab
  { const me = (await boot()).people.find((x) => x.kind === 'staff' && x.name === 'Olive Owner');
    await p.goto(B + '/people?id=' + me.id); await p.waitForTimeout(2200); await layout(p, 'Classic');
    const tab = p.getByRole('tab', { name: 'System Access' }).or(p.getByRole('button', { name: 'System Access', exact: true }));
    const has = await tab.count(); if (has) { await tab.first().click(); await p.waitForTimeout(1500); }
    const shown = await p.getByText(email).count(); const ax = (await axe(p)).join(',') || 'clean';
    const tp = await (await b.newContext()).newPage(); await signIn(tp, 'tech@plenum.demo', 'plenum-demo');
    const techMe = demo.people.find((x) => x.kind === 'staff' && /tech/i.test(x.group ?? '')) ?? demo.people.find((x) => x.kind === 'staff');
    await tp.goto(B + '/people?id=' + techMe.id); await tp.waitForTimeout(2200);
    const techTab = await tp.getByRole('tab', { name: 'System Access' }).or(tp.getByRole('button', { name: 'System Access', exact: true })).count(); await tp.close();
    console.log('1 System Access tab:', has > 0, '| own login listed:', shown > 0, '| tech sees tab:', techTab > 0, '| axe:', ax); }

  // 2 Milestone status
  { await put('/api/simple/projects/1', { id: 1, name: 'Roof retrofit', status: 'Active', woIds: [], wiki: '', milestones: [{ id: 1, text: 'Crane booked' }, { id: 2, text: 'Units set' }] });
    const bad = (await put('/api/simple/projects/1', { id: 1, name: 'Roof retrofit', status: 'Active', woIds: [], wiki: '', milestones: [{ id: 1, text: 'Crane booked', status: 'Sideways' }] })).status;
    await p.goto(B + '/projects?id=1'); await p.waitForTimeout(2500);
    { const mt = p.getByRole('tab', { name: /^Milestones/ }).or(p.getByRole('button', { name: /^Milestones/ })); if (await mt.count()) { await mt.first().click(); await p.waitForTimeout(800); } }
    await p.getByLabel('Status of Crane booked').selectOption('On hold'); await p.waitForTimeout(400);
    await p.getByLabel('Status of Units set').selectOption('Done'); await p.waitForTimeout(2500);
    const ms = (await boot()).projects.find((x) => x.id === 1).milestones;
    const ax = (await axe(p)).join(',') || 'clean';
    console.log('2 milestone status saved:', ms.map((m) => `${m.text}=${m.done ? 'Done' : m.status ?? 'Not started'}`).join(', '), '| bad status rejected:', bad, '| axe:', ax); }

  // 3 Worksheet from the quote
  { await p.goto(B + '/work-orders/view?id=' + q.id); await p.waitForTimeout(2500);
    const link = p.getByRole('link', { name: 'Worksheet' }).first(); const hasLink = await link.count();
    await p.goto(B + `/print?doc=worksheet&id=${q.id}`); await p.waitForTimeout(2500);
    const rows = await p.locator('table[aria-label="Units"] tbody tr').count();
    const txt = await p.locator('table[aria-label="Units"]').innerText();
    const ax = (await axe(p)).join(',') || 'clean';
    // a quote with no units falls back to the building's units
    const q2 = await (await post('/api/work-orders', { ...q, id: undefined, _v: undefined, equipmentIds: [], customerRequest: 'Survey' })).json();
    await p.goto(B + `/print?doc=worksheet&id=${q2.id}`); await p.waitForTimeout(2500);
    const rows2 = await p.locator('table[aria-label="Units"] tbody tr').count();
    console.log('3 worksheet link on quote:', hasLink > 0, '| rows:', rows, '| nameplate:', /SN-4410/.test(txt) && /R-410A/.test(txt) && /208 \/ 3ph/.test(txt), '| no units on quote -> building units:', rows2, '| axe:', ax); }

  // 4 Notify staff from a building note
  { await p.goto(B + '/buildings?id=1'); await p.waitForTimeout(2500);
    const files = p.getByRole('tab', { name: /files/i }).or(p.getByRole('button', { name: /^Site files/ })); if (await files.count()) { await files.first().click(); await p.waitForTimeout(1200); }
    await p.getByLabel('Note on this building').fill('Gate code changed to 4471');
    await p.getByRole('button', { name: 'Notify…' }).last().click(); await p.getByLabel('Find staff to notify').fill('Theo'); await p.getByRole('button', { name: 'Theo Tech' }).click();
    await p.getByRole('button', { name: 'Add note' }).click(); await p.waitForTimeout(2500);
    const out = await (await fetch(API + '/api/mail/mock', { headers: H(t) })).json();
    const m = out.find((x) => /noted on building #1/.test(x.subject ?? ''));
    const toTheo = !!m && JSON.stringify(m.to ?? m.recipients).includes('theo@mock.example'); const link = /\/buildings\?id=1/.test(m?.text ?? '');
    const bad = (await post('/api/record/building/1/notes', { text: 'x', notify: ['a'] })).status;
    const chipsCleared = await p.getByRole('button', { name: "Don't notify Theo Tech" }).count();
    console.log('4 note notify: mail to Theo', toTheo, '| link to the card', link, '| chips cleared', chipsCleared === 0, '| bad notify rejected', bad); }

  // 5 Email dialog: several WO files can be ticked
  { const src = fs.readFileSync(require.resolve('../src/components/email.tsx'), 'utf8');
    console.log('5 email dialog has per-file checkboxes:', /type="checkbox" checked=\{chosen\.has\(f\.id\)\}/.test(src)); }

  await b.close();
})();
