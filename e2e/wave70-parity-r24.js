// Parity release R24 (M-292/M-311): notes, files and change history on a person card (office only); the History & notes
// search finds them; merging duplicates carries them to the kept record; removing a contact's personal information
// deletes them; techs can't read them; axe.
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
  // 1 techs can't read notes on a person (demo, read only)
  { const tech = await login('tech@plenum.demo');
    const r = await fetch(API + '/api/record/person/1/attachments', { headers: H(tech) });
    const h = await fetch(API + '/api/history-search', { headers: H(tech) }); const hs = await h.json();
    console.log('1 tech: person notes', r.status, '| history has no person rows', !hs.notes.some((n) => n.kind === 'person') && !hs.files.some((f) => f.ownerKind === 'person')); }

  const stamp = Date.now(); const email = `owner+${stamp}@r24.example`; const pw = 'People-R24-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `People Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const put = (path, body) => fetch(API + path, { method: 'PUT', headers: H(t), body: JSON.stringify(body) });
  const post = (path, body) => fetch(API + path, { method: 'POST', headers: H(t), body: JSON.stringify(body) });
  await put('/api/records/org/1', { id: 1, name: 'Harbour Strata', categories: ['Customer'] });
  const s1 = (await put('/api/records/contact/500', { id: 500, name: 'Pat Manager', orgId: 1, email: 'pat@harbour.example' })).status;
  const s2 = (await put('/api/records/contact/501', { id: 501, name: 'Pat Manager (dup)', orgId: 1 })).status;
  const n1 = (await post('/api/record/person/500/notes', { text: 'Prefers calls after 10am' })).status;
  const n2 = (await post('/api/record/person/501/notes', { text: 'Signed the access form' })).status;
  const f1 = (await post('/api/record/person/501/files', { name: 'access-form.pdf', mime: 'application/pdf', data: Buffer.from('%PDF-1.4 test').toString('base64') })).status;
  console.log('2 contacts', s1, s2, '| notes', n1, n2, '| file', f1);

  // 3 the card shows them (classic tab and modern section), the History & notes search finds them
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  p.on('pageerror', (e) => console.log('PE', e.message)); if (process.env.DBG) p.on('console', (m) => m.type() === 'error' && console.log('CE', m.text().slice(0, 1500)));
  await signIn(p, email, pw);
  await p.goto(B + '/people?id=501'); await p.waitForTimeout(2500); await layout(p, 'Classic');
  if (process.env.DBG) { await p.screenshot({ path: process.env.DBG }); console.log((await p.getByRole('tab').allInnerTexts()).join('|')); }
  await p.getByRole('tab', { name: /History & Files/ }).first().click(); await p.waitForTimeout(1200);
  const sec = p.getByRole('region', { name: 'Person files & notes' });
  const classic = [await sec.getByText('Signed the access form').count(), await sec.getByRole('button', { name: 'access-form.pdf', exact: true }).count()];
  const ax1 = (await axe(p)).join(',') || 'clean';
  await layout(p, 'Modern'); await p.waitForTimeout(1200);
  const modern = await p.getByRole('region', { name: 'Person files & notes' }).getByText('Signed the access form').count();
  await p.goto(B + '/search?e=history&f.entity=Person'); await p.waitForTimeout(2500);
  const hist = [await p.getByRole('cell', { name: 'Prefers calls after 10am' }).count(), await p.getByRole('cell', { name: 'access-form.pdf' }).count()];
  console.log('3 card: classic', JSON.stringify(classic), '| modern', modern, '| history search', JSON.stringify(hist), '| axe:', ax1);

  // 4 merge the duplicate: its note and file move to the kept person
  const mg = await (await post('/api/merge', { kind: 'person', keepId: 500, dropId: 501 })).json();
  const kept = await (await fetch(API + '/api/record/person/500/attachments', { headers: H(t) })).json();
  console.log('4 merge', mg.ok, '| kept has', kept.notes.length, 'notes,', kept.files.length, 'file');

  // 5 privacy: the export lists them; removing personal information deletes them
  const ex = await (await fetch(API + '/api/privacy/person/500', { headers: H(t) })).json();
  const an = await (await post('/api/privacy/person/500/anonymize', {})).json();
  const after = await (await fetch(API + '/api/record/person/500/attachments', { headers: H(t) })).json();
  console.log('5 export notes', ex.cardNotes?.length, 'files', ex.cardFiles?.length, '| anonymize removed', an.removedNotes, an.removedFiles, '| left', after.notes.length, after.files.length);

  // 6 M-043: typed date shortcuts on the office Time off form; To follows From
  { const plus3 = await p.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 3); return d.toLocaleDateString('en-CA'); });
    await p.goto(B + '/dispatch'); await p.waitForTimeout(2500);
    await p.getByRole('button', { name: /^Time off/ }).first().click(); await p.waitForTimeout(500);
    const panel = p.locator('section').filter({ has: p.getByRole('heading', { name: 'Time off & holidays' }) });
    await panel.getByLabel('From', { exact: true }).fill('+3'); await panel.getByLabel('Note').fill('Shortcut test'); await p.waitForTimeout(300);
    const to = await panel.getByLabel('To (inclusive)', { exact: true }).inputValue();
    const ax = (await axe(p)).join(',') || 'clean';
    await panel.getByRole('button', { name: 'Add (approved)' }).click(); await p.waitForTimeout(2500);
    const saved = (await (await fetch(API + '/api/bootstrap', { headers: H(t) })).json()).timeOff.find((x) => x.note === 'Shortcut test');
    console.log('6 time off shortcuts: To follows From', to === plus3, '| saved +3 days', saved?.start === plus3 && saved?.end === plus3, '| axe:', ax); }

  // 8 M-567: time entries get a server Created stamp (client value ignored, kept on later saves); search filter and column
  { const d0 = await (await fetch(API + '/api/bootstrap', { headers: H(await login('manager@plenum.demo')) })).json(); const wt = d0.workOrders.find((w) => w.kind === 'WO' && w.time.length);
    const me = (await (await fetch(API + '/api/bootstrap', { headers: H(t) })).json()).people.find((x) => x.kind === 'staff');
    await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St' });
    const te = (id) => ({ id, personId: me.id, date: new Date().toISOString().slice(0, 10), hours: 2, type: wt.time[0].type, createdAt: '2000-01-01T00:00:00Z' });
    const wo = await (await post('/api/work-orders', { ...wt, id: undefined, _v: undefined, orgId: 1, buildingId: 1, contractId: 0, roles: [], history: [], time: [te(1)], materials: [], quotedMaterials: [], quotedTime: [], watchers: [], customerRequest: 'Boiler check', createdAt: new Date().toISOString() })).json();
    const first = wo.time?.[0]?.createdAt;
    const again = await (await put(`/api/work-orders/${wo.id}`, { ...wo, time: [{ ...wo.time[0], createdAt: '1999-01-01T00:00:00Z' }, te(2)] })).json();
    const kept = again.time?.find((x) => x.id === 1)?.createdAt === first; const second = again.time?.find((x) => x.id === 2)?.createdAt;
    const n = await (async () => { await p.goto(B + `/search?e=time&f.created.from=${new Date().toISOString().slice(0, 10)}`); await p.waitForTimeout(2500); const tx = (await p.locator('span:has-text("result"), :text("Search Results")').first().innerText()).trim(); return Number((tx.match(/of (\d+)\)/) ?? tx.match(/^(\d+) result/) ?? [0, -1])[1]); })();
    const old = await (async () => { await p.goto(B + '/search?e=time&f.created.to=2001-01-01'); await p.waitForTimeout(2500); const tx = (await p.locator('span:has-text("result"), :text("Search Results")').first().innerText()).trim(); return Number((tx.match(/of (\d+)\)/) ?? tx.match(/^(\d+) result/) ?? [0, -1])[1]); })();
    console.log('8 time created: stamped today', first?.slice(0, 10) === new Date().toISOString().slice(0, 10), '| kept on save', kept, '| new entry stamped', second?.slice(0, 10) === new Date().toISOString().slice(0, 10), '| search today', n, '| before 2001', old); }

  // 7 M-428/M-430: pick quotes / invoices on the contract card for the statement (demo, read only)
  { const mt = await login('manager@plenum.demo');
    const d = await (await fetch(API + '/api/bootstrap', { headers: H(mt) })).json();
    const qc = d.contracts.find((c) => d.workOrders.filter((w) => w.kind === 'QO' && w.contractId === c.id).length >= 1);
    const ic = d.contracts.find((c) => d.invoices.filter((i) => i.status === 'Sent' && d.workOrders.some((w) => w.id === i.woId && w.contractId === c.id)).length >= 1);
    const m = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    await signIn(m, 'manager@plenum.demo', 'plenum-demo');
    await m.goto(B + `/contracts/view?id=${qc.id}`); await m.waitForTimeout(2500); await layout(m, 'Classic');
    await m.getByRole('tab', { name: /^Quotes/ }).first().click(); await m.waitForTimeout(500);
    const qid = d.workOrders.filter((w) => w.kind === 'QO' && w.contractId === qc.id).sort((a, b) => a.id - b.id)[0].id;
    await m.getByLabel(`Select quote ${qid}`).check();
    const qlink = m.getByRole('group', { name: 'Quote statement' }).getByRole('link');
    const qtxt = (await qlink.innerText()).trim(); const qhref = await qlink.getAttribute('href');
    const ax = (await axe(m)).join(',') || 'clean';
    await m.goto(B + qhref); await m.waitForTimeout(2500);
    const qrows = await m.locator('table tbody tr').count();
    await m.goto(B + `/contracts/view?id=${ic.id}`); await m.waitForTimeout(2500); await layout(m, 'Classic');
    await m.getByRole('tab', { name: /^Invoices/ }).first().click(); await m.waitForTimeout(500);
    const cinv = d.invoices.filter((i) => d.workOrders.some((w) => w.id === i.woId && w.contractId === ic.id));
    const sent = cinv.find((i) => i.status === 'Sent'); const other = cinv.find((i) => i.status !== 'Sent');
    await m.getByLabel(`Select invoice ${sent.id}`).check();
    void other; const lockInv = d.invoices.find((i) => i.status !== 'Sent' && d.workOrders.some((w) => w.id === i.woId && w.contractId));
    const ihref0 = await m.getByRole('group', { name: 'Invoice statement' }).getByRole('link').getAttribute('href');
    await m.goto(B + `/contracts/view?id=${d.workOrders.find((w) => w.id === lockInv.woId).contractId}`); await m.waitForTimeout(2500);
    await m.getByRole('tab', { name: /^Invoices/ }).first().click(); await m.waitForTimeout(500);
    const otherOff = await m.getByLabel(`Select invoice ${lockInv.id}`).isDisabled();
    const ihref = ihref0; await m.goto(B + ihref); await m.waitForTimeout(2500);
    const irows = await m.getByRole('cell', { name: new RegExp(`#?${sent.id}`) }).count();
    console.log('7 statement picks: quote link', qtxt, '| href has ids', qhref.includes(`ids=${qid}`), '| quote rows', qrows, '| invoice href', ihref.includes(`ids=${sent.id}`), '| non-sent locked', otherOff, '| invoice on statement', irows > 0, '| axe:', ax); }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
