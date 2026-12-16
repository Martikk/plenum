// Parity release R43: GPP import keeps more for the migration — organizations with parent, short name, phone and
// email; contacts from First / Last name with salutation and organization (M-293); units with separate make /
// model / serial; work orders keep their GPP name (M-097) and location (M-104). Company notices export to CSV
// (M-012); axe.
const path = require('path'); const os = require('os');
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
const cell = async (table, rowText, header, keyHeader) => { const hs = (await table.locator('thead th').allInnerTexts()).map((x) => x.trim()); const rows = await table.locator('tbody tr').evaluateAll((trs) => trs.map((tr) => [...tr.querySelectorAll('td')].map((td) => td.innerText.trim())));
  const k = keyHeader ? hs.indexOf(keyHeader) : -1; const row = rows.find((cs) => (k >= 0 ? cs[k] === rowText : cs.includes(rowText))); if (!hs.includes(header)) return 'no column'; return row ? (row[hs.indexOf(header)] ?? '').trim() : 'no row'; };

(async () => {
  const stamp = Date.now(); const email = `owner+${stamp}@r43.example`; const pw = 'Import-R43-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Import Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const put = (pth, body) => fetch(API + pth, { method: 'PUT', headers: H(t), body: JSON.stringify(body) });
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  await put('/api/simple/notices/1', { id: 1, text: 'Office closed Friday', alert: false, by: 'Olive', createdAt: new Date().toISOString() });
  await put('/api/simple/notices/2', { id: 2, text: 'Gas leak protocol updated', alert: true, by: 'Olive', createdAt: new Date().toISOString() });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'imp43-'));

  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1600, height: 900 }, acceptDownloads: true }); const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PE', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('CE', m.text().slice(0, 400)));
  await signIn(p, email, pw);
  const imp = async (kind, name, csv) => { await p.goto(B + '/import'); await p.waitForTimeout(1500); await p.getByRole('button', { name: kind }).first().click(); await p.waitForTimeout(400);
    const f = path.join(dir, name); fs.writeFileSync(f, csv); await p.locator('input[type=file]').setInputFiles(f); await p.waitForTimeout(900);
    const ready = (await p.getByText(/ready \(/).innerText().catch(() => '0 ready')).trim(); const skipped = (await p.getByText(/row\(s\) skipped/).innerText().catch(() => 'none skipped')).trim();
    const btn = p.getByRole('button', { name: /^Import \d+$/ }); if (await btn.count() && await btn.isEnabled()) { await btn.click(); await p.waitForTimeout(2500); }
    return `${ready} / ${skipped}`; };

  // 1 organizations with a parent, then contacts by first / last name
  { const o = await imp(/Organizations/, 'orgs.csv', 'Org ID,Org Name,Category,Parent Org,Org Name Short,Phone,Email\n501,Harbour Group,Customer,,HG,604-555-0100,office@example.com\n502,Harbour East,Customer,Harbour Group [501],,,\n');
    const c = await imp(/^Contacts/, 'people.csv', 'Person ID,Salutation,First Name,Last Name,Email,Organization\n601,Ms.,Jane,Example,jane@example.com,Harbour East [502]\n602,,,,nobody@example.com,\n');
    const d = await boot(); const ho = d.orgs.find((x) => x.id === 501), he = d.orgs.find((x) => x.id === 502), pj = d.people.find((x) => x.id === 601);
    console.log('1 import: orgs', o, '| parent', he?.parentId, '| short/phone/email', ho?.shortName, ho?.phone, ho?.email, '| contacts', c, '| person', pj?.name, pj?.initials, pj?.salutation, 'org', pj?.orgId); }

  // 2 contact card shows the salutation in the edit form
  { await p.goto(B + '/people?id=601'); await p.waitForTimeout(2500); const e = p.getByRole('button', { name: /^Edit/ }).first(); if (await e.count()) { await e.click(); await p.waitForTimeout(600); }
    console.log('2 contact form: salutation', await p.getByLabel('Salutation').inputValue().catch(() => 'missing'), '| axe:', (await axe(p)).join(',') || 'clean'); }

  // 3 company notices → CSV (classic home)
  { await p.goto(B + '/'); await p.waitForTimeout(2500); await layout(p, 'Classic'); await p.waitForTimeout(1000);
    const g = p.getByRole('table', { name: 'Company notices' }).locator('xpath=ancestor::section[1]');
    const btn = (await g.count()) ? g.getByRole('button', { name: 'CSV' }) : p.getByRole('button', { name: 'CSV' }).first();
    const [dl] = await Promise.all([p.waitForEvent('download'), btn.first().click()]);
    const lines = fs.readFileSync(await dl.path(), 'utf8').replace(/^﻿/, '').trim().split(/\r?\n/);
    console.log('3 notices csv:', dl.suggestedFilename().replace(/\d{4}-\d{2}-\d{2}/, 'DATE'), '| header', lines[0], '| rows', lines.length - 1, '| first', lines[1].split(',').slice(0, 3).join(','), '| axe:', (await axe(p)).join(',') || 'clean');
    await layout(p, 'Modern'); }

  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
