// Parity release R13: payroll (Service) and labour-transaction exports; invoice caller, equipment and accounting code;
// "Updated" WO filter and money KPIs; equipment duplicate tags and extra organization categories; a logo per business
// unit on the letterhead and PDF; server PDFs for the building report and the maintenance report; axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
async function signin(b, email) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}
const layout = async (p, l) => { const g = p.getByRole('group', { name: 'Page layout' }); if (await g.count()) { await g.getByRole('button', { name: l }).click(); await p.waitForTimeout(600); } };
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

(async () => {
  const b = await chromium.launch();
  const tok = await login('manager@plenum.demo');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  const m = await signin(b, 'manager@plenum.demo');

  // 1 T-52 payroll (Service) and labour transactions next to the payroll CSV
  await m.goto(B + '/reports'); await m.waitForTimeout(3000);
  const pay = m.getByRole('region', { name: 'Payroll export' });
  await pay.getByRole('button', { name: 'This month' }).click().catch(() => {}); await m.waitForTimeout(400);
  const svcBtn = pay.getByRole('button', { name: 'Payroll (Service)' }); const ltBtn = pay.getByRole('button', { name: 'Labour transactions' });
  let head = '-';
  if (await ltBtn.isEnabled()) { const [dl] = await Promise.all([m.waitForEvent('download'), ltBtn.click()]); head = fs.readFileSync(await dl.path(), 'utf8').split('\n')[0].replace(/^﻿/, ''); }
  console.log('1 payroll buttons:', await svcBtn.count(), await ltBtn.count(), '| labour header:', head);

  // 2 T-53 invoice prints caller and equipment; accounting code is a search field
  const d = await boot();
  const inv = d.invoices.find((i) => { const w = d.workOrders.find((x) => x.id === i.woId); return w && w.equipmentIds.length; });
  await m.goto(B + `/print?doc=invoice&id=${inv.id}`); await m.waitForTimeout(1800);
  const eqLabel = await m.getByText('Equipment', { exact: true }).count();
  await m.goto(B + '/search?e=invoice'); await m.waitForTimeout(1500);
  const acct = await m.getByRole('option', { name: 'Accounting code' }).count() + await m.getByText('Accounting code').count();
  console.log('2 invoice equipment block:', eqLabel > 0, '| accounting code field:', acct > 0);

  // 3 T-54 money KPIs and the WO "Updated" field
  await m.goto(B + '/search?e=wo'); await m.waitForTimeout(1500);
  await m.getByRole('button', { name: /^All \d+ filters/ }).click(); await m.waitForTimeout(400);
  const upd = await m.getByText(/^Updated/).count();
  await m.goto(B + '/reports?tab=kpi'); await m.waitForTimeout(2500);
  const kpis = ['Complete WOs not invoiced ($)', 'Unsent quotes ($)', 'Sent quotes not approved ($)'].map((k) => k);
  const shown = []; for (const k of kpis) shown.push(await m.getByText(k, { exact: true }).count() > 0);
  console.log('3 Updated filter:', upd > 0, '| money KPIs:', shown.join(','));

  // 4 T-55 extra organization categories: saved, validated, listed under "Also"
  const org = d.orgs.find((o) => o.id === 5);
  const okPut = await fetch(API + '/api/records/org/5', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...org, categories: ['Vendor'] }) });
  const badPut = await fetch(API + '/api/records/org/5', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...org, categories: 'Vendor' }) });
  await m.goto(B + '/orgs?id=5'); await m.waitForTimeout(1800); await layout(m, 'Modern');
  const vendorChip = await m.getByText(/Vendor/).count();
  await fetch(API + '/api/records/org/5', { method: 'PUT', headers: H(tok), body: JSON.stringify(org) });
  console.log('4 categories saved / bad:', okPut.status, badPut.status, '| shown:', vendorChip > 0);

  // 5 T-56 a unit's logo on its letterhead; bad logos refused
  const unit = d.contracts.find((c) => c.businessUnit)?.businessUnit;
  const s0 = d.settings;
  const withLogo = { ...s0, unitProfiles: { ...(s0.unitProfiles ?? {}), [unit]: { ...((s0.unitProfiles ?? {})[unit] ?? {}), logo: PNG } } };
  const putLogo = await fetch(API + '/api/settings', { method: 'PUT', headers: H(tok), body: JSON.stringify(withLogo) });
  const badLogo = await fetch(API + '/api/settings', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...s0, company: { ...s0.company, logo: 'data:image/gif;base64,AAAA' } }) });
  const unitInv = d.invoices.find((i) => { const w = d.workOrders.find((x) => x.id === i.woId); return d.contracts.find((c) => c.id === w?.contractId)?.businessUnit === unit; });
  const m2 = await signin(b, 'manager@plenum.demo');
  await m2.goto(B + `/print?doc=invoice&id=${unitInv.id}`); await m2.waitForTimeout(2000);
  const img = await m2.locator('img[alt$=" logo"]').count();
  const pdfLogo = await fetch(API + `/api/pdf/invoice/${unitInv.id}`, { headers: H(tok) });
  const pdfBuf = Buffer.from(await pdfLogo.arrayBuffer());
  await m2.goto(B + '/settings'); await m2.waitForTimeout(2000);
  const logoFields = await m2.getByLabel(/Logo file$/).count();
  const axeS = await axe(m2);
  await fetch(API + '/api/settings', { method: 'PUT', headers: H(tok), body: JSON.stringify(s0) });
  console.log('5 unit logo saved / gif refused:', putLogo.status, badLogo.status, '| on letterhead:', img, '| PDF has image:', /\/Subtype \/Image/.test(pdfBuf.toString('latin1')), '| settings upload fields:', logoFields >= 2, '| axe:', axeS.join(',') || 'none');

  // 6 T-57 building report and maintenance report as server PDFs
  const bPdf = await fetch(API + '/api/pdf/building/101?from=2020-01-01', { headers: H(tok) });
  const bHead = Buffer.from(await bPdf.arrayBuffer()).subarray(0, 5).toString();
  const missing = (await fetch(API + '/api/pdf/building/9999', { headers: H(tok) })).status;
  const pm = d.workOrders.find((w) => w.kind === 'WO' && w.equipmentIds.length && !w.closed);
  const checks = { [pm.equipmentIds[0]]: { procedureId: 1, name: 'Quarterly PM', items: [{ text: 'Check filters', done: true }, { text: 'Supply air temp', done: true, unit: '°C', min: 10, max: 15, value: 12 }] } };
  const putPm = await fetch(API + `/api/work-orders/${pm.id}`, { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...pm, unitChecks: checks }) });
  const rPdf = await fetch(API + `/api/pdf/report/${pm.id}`, { headers: H(tok) });
  await m.goto(B + `/print?doc=wo&id=${pm.id}`); await m.waitForTimeout(1800);
  const pmTable = await m.getByRole('region', { name: /Quarterly PM$/ }).locator('tbody tr').count();
  const after = (await boot()).workOrders.find((w) => w.id === pm.id);
  const { unitChecks, ...rest } = after; await fetch(API + `/api/work-orders/${pm.id}`, { method: 'PUT', headers: H(tok), body: JSON.stringify(pm.unitChecks ? { ...rest, unitChecks: pm.unitChecks } : rest) });
  const rName = /filename="([^"]+)"/.exec(rPdf.headers.get('content-disposition') ?? '')?.[1] ?? '';
  await m.goto(B + '/print?doc=building&id=101'); await m.waitForTimeout(2000);
  const [dl] = await Promise.all([m.waitForEvent('download'), m.getByRole('button', { name: 'Download PDF' }).click()]);
  const tech = await login('tech@plenum.demo');
  const techPdf = (await fetch(API + '/api/pdf/building/101', { headers: H(tech) })).status;
  console.log('6 building PDF:', bPdf.status, bPdf.headers.get('content-type'), bHead, '| missing:', missing, '| PM saved:', putPm.status, '| PM report file:', rName.replace(/ \d+\.pdf$/, ''), '| PM rows printed:', pmTable, '| download:', dl.suggestedFilename().replace(/\d+/g, 'n'), '| tech:', techPdf, '| axe:', (await axe(m)).join(',') || 'none');

  await b.close();
})();
