// M-692: History & notes search covers notes and files on every record — organizations, buildings, units, contracts,
// projects, invoices and work-order files — with Entity Type, Entity ID, File Name, Access and Updated By / Date filters.
// Customers can't use it; links open the record; axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const PDF = Buffer.from('%PDF-1.4\n% test\n').toString('base64');

(async () => {
  const tok = await login('manager@plenum.demo'); const ctok = await login('customer@plenum.demo'); const ttok = await login('tech@plenum.demo');
  const post = (u, body, t = tok) => fetch(API + u, { method: 'POST', headers: H(t), body: JSON.stringify(body) });
  // setup: notes on three kinds of record, files on a unit and a work order; a WO note resolved later
  await post('/api/record/building/106/notes', { text: 'Gate code changed by strata, ask concierge' });
  await post('/api/record/contract/1002/notes', { text: 'Renewal discussed with strata council' });
  await post('/api/record/org/2/notes', { text: 'Strata council prefers email before site visits' });
  await post('/api/record/equipment/501/files', { name: 'boiler-manual.pdf', mime: 'application/pdf', data: PDF });
  await post('/api/work-orders/43012/files', { name: 'strata-letter.pdf', mime: 'application/pdf', data: PDF, public: true });
  const api = await (await fetch(API + '/api/history-search?q=strata', { headers: H(tok) })).json();
  const byFile = await (await fetch(API + '/api/history-search?file=manual', { headers: H(tok) })).json();
  const cust = await fetch(API + '/api/history-search', { headers: H(ctok) });
  const tech = await (await fetch(API + '/api/history-search?q=strata', { headers: H(ttok) })).json();
  console.log('1 api strata notes:', api.notes.map((n) => `${n.kind}:${n.entityId}`).sort().join(','), '| files:', api.files.map((f) => f.name).join(','), '| file filter:', byFile.files.map((f) => f.name).join(','), byFile.notes.length,
    '| customer:', cust.status, '| full-access tech notes:', tech.notes.length);

  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message));
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', 'manager@plenum.demo'); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  const go = async (u) => { await p.goto(B + u); await p.waitForTimeout(2500); };
  const count = async () => (await p.locator('span:has-text("result")').first().innerText()).trim();
  const col = async (label) => { const hs = (await p.locator('thead th').allInnerTexts()).map((x) => x.trim()); const i = hs.findIndex((x) => x.startsWith(label)); return p.locator(`tbody tr td:nth-child(${i + 1})`).allInnerTexts(); };

  // 2 text across records
  await go('/search?e=history&f.text=strata');
  const ents = [...new Set(await col('Entity'))].sort();
  console.log('2 text "strata":', await count(), '| entities:', ents.join(','));
  // 3 entity type + id; the link opens the record
  await go('/search?e=history&f.entity=Building&f.entityId=106');
  const bTexts = await col('Text');
  await p.locator('tbody tr').first().getByRole('link', { name: '106' }).click(); await p.waitForTimeout(1500);
  console.log('3 building 106:', bTexts.join(' | '), '| link:', new URL(p.url()).pathname + new URL(p.url()).search);
  // 4 file name; access
  await go('/search?e=history&f.file=manual');
  const fRows = await col('Text'); const fEnt = await col('Entity');
  await go('/search?e=history&f.kind=File&f.access=Public');
  const pub = await col('Text');
  console.log('4 file "manual":', fRows.join(','), fEnt.join(','), '| public files:', pub.includes('strata-letter.pdf'), !pub.includes('boiler-manual.pdf'));
  // 5 updated by / date: resolve a pending WO note, then find it
  const boot = await (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  const w = boot.workOrders.find((x) => x.id === 43012);
  const hid = Math.max(0, ...w.history.map((x) => x.id)) + 1; const now = new Date().toISOString();
  await fetch(API + '/api/work-orders/43012', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...w, history: [...w.history, { id: hid, at: now, by: 'Morgan Hale', kind: 'Note', text: 'Waiting on strata approval for shutdown', flag: 'Pending', resolvedAt: now, resolvedBy: 'Morgan Hale' }] }) });
  await go(`/search?e=history&f.updatedBy=morgan&f.updatedAt.from=${now.slice(0, 10)}`);
  const upd = await col('Text'); const updCol = await col('Updated');
  console.log('5 updated by Morgan today:', upd.join(' | '), '| column:', /^\d{4}-\d{2}-\d{2} Morgan Hale$/.test(updCol[0] ?? ''));
  // 6 customer filter reaches record notes; classic Find screen; axe
  await go('/search?e=history&f.org=2&f.entity=Organization');
  const orgRows = await col('Text');
  const ax = await axe(p);
  console.log('6 customer The Larchway org notes:', orgRows.join(' | '), '| axe:', ax.join(',') || 'none');
  await b.close();
})();
