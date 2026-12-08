// M-471: invoice searches filter by C/O Org and Parent Org (Advanced and Classic), next to Accounting code; axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });

(async () => {
  const tok = await login('manager@plenum.demo');
  const d = await (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  const inv = d.invoices[0]; const w = d.workOrders.find((x) => x.id === inv.woId);
  const co = d.orgs.find((o) => o.id !== w.orgId && o.status !== 'Inactive');
  const put = await fetch(API + '/api/work-orders/' + w.id, { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...w, coOrgId: co.id }) });
  const withParent = d.invoices.filter((i) => d.orgs.find((o) => o.id === d.workOrders.find((x) => x.id === i.woId)?.orgId)?.parentId);
  const parentId = d.orgs.find((o) => o.id === d.workOrders.find((x) => x.id === withParent[0].woId).orgId).parentId;

  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message));
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', 'manager@plenum.demo'); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  const ids = async () => { const hs = (await p.locator('thead th').allInnerTexts()).map((x) => x.trim()); const i = hs.findIndex((x) => x.startsWith('Invoice #')); return (await p.locator(`tbody tr td:nth-child(${i + 1})`).allInnerTexts()).map((x) => x.trim()).filter((x) => /^\d+$/.test(x)).sort().join(','); };

  // 1 Advanced search
  await p.goto(B + `/search?e=invoice&f.coOrg=${co.id}`); await p.waitForTimeout(2500);
  const coIds = await ids(); const coCol = await p.locator('thead th', { hasText: /^C\/O/ }).count();
  await p.goto(B + `/search?e=invoice&f.parentOrg=${parentId}`); await p.waitForTimeout(2500);
  const parIds = await ids();
  console.log('1 advanced C/O:', coIds === String(inv.id), '| column:', coCol, '| parent org:', parIds === withParent.map((i) => i.id).sort().join(','), '| axe:', (await axe(p)).join(',') || 'none');

  // 2 Classic invoices
  await p.goto(B + '/invoices'); await p.waitForTimeout(1800);
  const g = p.getByRole('group', { name: 'Page layout' }); if (await g.count()) { await g.getByRole('button', { name: 'Classic (GPP)' }).click(); await p.waitForTimeout(800); }
  const coSel = p.locator('#cs-C\\/O\\ Org');
  const hasCo = await coSel.count();
  if (hasCo) { await coSel.fill(co.name).catch(async () => coSel.selectOption({ label: co.name })); await p.waitForTimeout(600); }
  const rows = await p.locator('tbody tr').count();
  console.log('2 classic C/O filter:', hasCo, '| rows:', rows, '| axe:', (await axe(p)).join(',') || 'none');
  await g.getByRole('button', { name: 'Modern' }).click().catch(() => {});

  await fetch(API + '/api/work-orders/' + w.id, { method: 'PUT', headers: H(tok), body: JSON.stringify(w) });
  console.log('0 saved:', put.status);
  await b.close();
})();
