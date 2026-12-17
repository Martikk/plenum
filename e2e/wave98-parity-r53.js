// Release R53 (hotfix): saving Settings › Taxes & margin keeps every other company setting (it used to replace them);
// the server keeps any setting a save leaves out and clears one only on null; closing and reopening the books still
// works; axe.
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
  const stamp = Date.now(); const email = `owner+${stamp}@r53.example`; const pw = 'Keep-R53-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Keep Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const settings = async () => (await (await fetch(API + '/api/bootstrap', { headers: H(t) })).json()).settings;
  const putS = async (body) => fetch(API + '/api/settings', { method: 'PUT', headers: H(t), body: JSON.stringify(body) });
  const s0 = await settings();
  await putS({ ...s0, zones: ['North', 'South'], quoteValidDays: 45, payroll: { periodDays: 14 }, qbo: { dateFormat: 'yyyy-MM-dd', taxCode: 'GST', termsDays: 15, items: {} }, autoEmail: { visitReminder: true } });
  const seeded = await settings();
  const sig = (s) => [JSON.stringify(s.zones), s.quoteValidDays, s.payroll?.periodDays, s.qbo?.termsDays, s.autoEmail?.visitReminder, s.company?.name === `Keep Co ${stamp}`].join(' ');

  // 1 UI: change the margin threshold and labour cost, save; everything else is still there
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  p.on('pageerror', (e) => console.log('PE', e.message));
  await signIn(p, email, pw);
  await p.goto(B + '/settings'); await p.waitForTimeout(2500);
  await p.getByLabel('GP% alert threshold').fill('33');
  await p.getByRole('button', { name: 'Save settings' }).click(); await p.waitForTimeout(2500);
  const ui = await settings();
  const ax = (await axe(p)).join(',') || 'clean';
  console.log('1 before:', sig(seeded), '| after UI save:', sig(ui), '| margin:', ui.marginThreshold, '| keys kept:', Object.keys(seeded).every((k) => k in ui), '| axe:', ax);

  // 2 API: a save with only some fields keeps the rest; null clears one
  const part = await putS({ pst: 0.07, gst: 0.05, marginThreshold: 0.3, labourCost: { Journeyman: 60, Apprentice: 35, Office: 40 } });
  const afterPart = await settings();
  const cleared = await putS({ ...afterPart, quoteValidDays: null });
  const afterNull = await settings();
  console.log('2 partial save:', part.status, sig(afterPart), '| margin:', afterPart.marginThreshold, '| null clears:', cleared.status, 'quoteValidDays' in afterNull, '| zones kept:', JSON.stringify(afterNull.zones));

  // 3 close the books, then Reopen (sends null) — the lock goes away, other settings stay
  p.on('dialog', (d) => d.accept());
  await p.goto(B + '/settings'); await p.waitForTimeout(2500);
  const sec = p.getByRole('region', { name: 'Closed accounting period' });
  const yday = ymd(new Date(Date.now() - 864e5));
  await sec.getByLabel('Close through').fill(yday); await sec.getByRole('button', { name: 'Close books' }).click(); await p.waitForTimeout(2000);
  const closed = (await settings()).booksClosedThrough;
  await sec.getByRole('button', { name: 'Reopen' }).click(); await p.waitForTimeout(2000);
  const reopened = await settings();
  console.log('3 closed:', closed === yday, '| reopened:', !reopened.booksClosedThrough, '| zones kept:', JSON.stringify(reopened.zones), '| payroll kept:', reopened.payroll?.periodDays);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
