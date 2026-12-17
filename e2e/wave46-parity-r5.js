// Parity release R5: QuickBooks export stamps what went in, so the next file only has what's new; an exported invoice's
// lines are frozen until prepared for re-export; "Not yet in QuickBooks" filter (T-15). Invoice date editable until sent,
// never into closed books (T-16). Payroll export: employee #, earning codes from Settings, pay-period presets, worker
// filter (T-17). Suppliers as organizations with a QuickBooks vendor name used by the bills export (T-18); axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); };
async function signin(b, email) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}
const download = async (p, click) => { const [d] = await Promise.all([p.waitForEvent('download'), click()]); return fs.readFileSync(await d.path(), 'utf8').replace(/^﻿/, ''); };

(async () => {
  const b = await chromium.launch();
  const tok = await login('manager@plenum.demo');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  const invOf = async (id) => (await boot()).invoices.find((i) => i.id === id);
  const m = await signin(b, 'manager@plenum.demo');

  // 1 invoice date: editable while under review; closed books refuse an earlier date inline and on the server
  const settings = (await boot()).settings;
  await fetch(API + '/api/settings', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...settings, booksClosedThrough: day(-5) }) });
  await m.goto(B + '/invoices?open=31010'); await m.waitForTimeout(2000);
  const date = m.getByLabel('Invoice date').first();
  await date.fill(day(-3)); await m.waitForTimeout(1500);
  await date.fill(day(-6)); await m.waitForTimeout(800);
  const inline = await m.getByRole('alert').filter({ hasText: /Books are closed through/ }).count();
  const srv = await fetch(API + '/api/invoices/31010', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...(await invOf(31010)), date: day(-6) }) });
  console.log('1 invoice date:', (await invOf(31010)).date === day(-3), '| inline closed-books error:', inline, '| server:', srv.status, '| axe:', (await axe(m)).join(',') || 'clean');
  await fetch(API + '/api/settings', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...(await boot()).settings, booksClosedThrough: null }) });

  // 2 approve 31010: it waits (M-712); once sent, "Not yet in QuickBooks" lists it and the sent 31002
  await fetch(API + '/api/invoices/31010', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...(await invOf(31010)), status: 'Approved' }) });
  await m.goto(B + '/invoices'); await m.waitForTimeout(2000);
  await m.getByLabel('Not yet in QuickBooks').check(); await m.waitForTimeout(600);
  const listed = async () => (await m.locator('main').innerText()).match(/\b310\d\d\b/g) ?? [];
  const approvedOnly = await listed();
  // M-712 (R52): an approved invoice waits until it's sent to the customer
  await fetch(API + '/api/invoices/31010', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...(await invOf(31010)), status: 'Sent' }) });
  await m.goto(B + '/invoices'); await m.waitForTimeout(2000);
  await m.getByLabel('Not yet in QuickBooks').check(); await m.waitForTimeout(600);
  const before = await listed();
  console.log('2 not in QBO:', before.includes('31010'), before.includes('31002'), '| draft hidden:', !before.includes('31012'), '| approved waited:', !approvedOnly.includes('31010'), '| sent:', (await invOf(31010)).status);

  // 3 export: the file has both, the server stamps them, the next export is empty
  { const qb = m.getByRole('button', { name: /^QuickBooks Online \(/ }); if (await qb.count()) { await qb.click(); await m.waitForTimeout(300); } }
  const exportBtn = m.getByRole('region', { name: 'QuickBooks Online export' }).getByRole('button', { name: /^Export \d+ invoice/ });
  const label = await exportBtn.innerText();
  const csv = await download(m, () => exportBtn.click()); await m.waitForTimeout(2500);
  const stamped = await invOf(31010);
  console.log('3 export:', label.trim(), '|', csv.split(/\r?\n/)[0].startsWith('*InvoiceNo'), /^31010,/m.test(csv), /^31002,/m.test(csv), '| stamped:', !!stamped.qboExportedAt, '| next:', (await exportBtn.innerText()).trim(), await exportBtn.isDisabled());

  // 4 frozen: a line change is refused; the stamp can't be forged or cleared by a save
  const frozen = await fetch(API + '/api/invoices/31010', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...stamped, status: 'Changes Reqd', lines: [...stamped.lines, { kind: 'Labour', description: 'extra', amount: 10 }] }) });
  const cleared = await fetch(API + '/api/invoices/31010', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...stamped, qboExportedAt: undefined }) });
  console.log('4 frozen:', frozen.status, (await frozen.json()).error, '| stamp kept:', cleared.status, !!(await invOf(31010)).qboExportedAt);

  // 5 prepare for re-export: the note says so, the filter and the next export include it again
  await m.goto(B + '/invoices?open=31010'); await m.waitForTimeout(2000);
  const note = m.getByRole('note', { name: 'QuickBooks' });
  const noteText = await note.innerText();
  await note.getByRole('button', { name: 'Prepare for re-export' }).click(); await m.waitForTimeout(2000);
  const dispatchTry = await fetch(API + '/api/invoices/31002/qbo-reexport', { method: 'POST', headers: H(await login('dispatch@plenum.demo')) });
  await m.goto(B + '/invoices'); await m.waitForTimeout(2000);
  { const qb = m.getByRole('button', { name: /^QuickBooks Online \(/ }); if (await qb.count()) { await qb.click(); await m.waitForTimeout(300); } }
  console.log('5 re-export:', /In QuickBooks since/.test(noteText), (await invOf(31010)).qboReexport === true, '| export now:', (await exportBtn.innerText()).trim(), '| dispatcher:', dispatchTry.status, '| axe:', (await axe(m)).join(',') || 'clean');

  // 6 payroll: employee # in Admin → Staff, an earning code in Settings, this pay period's CSV
  const tech = (await boot()).people.find((p) => p.id === 1);
  await m.goto(B + '/admin'); await m.waitForTimeout(2000);
  const staff = m.locator('section:has(h2:has-text("Staff"))');
  await staff.locator('tr', { hasText: tech.name }).getByRole('button', { name: 'Edit' }).click();
  await staff.getByLabel('Employee #').fill('E-1001'); await staff.getByRole('button', { name: 'Save' }).click(); await m.waitForTimeout(2000);
  const dup = await fetch(API + '/api/records/staff/2', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...(await boot()).people.find((p) => p.id === 2), employeeNo: 'E-1001' }) });
  await m.goto(B + '/settings'); await m.waitForTimeout(2000);
  const pay = m.getByRole('region', { name: 'Payroll' });
  await pay.getByLabel('Code: Regular').fill('REG-H'); await pay.getByRole('button', { name: 'Save payroll settings' }).click(); await m.waitForTimeout(1500);
  const badSettings = await fetch(API + '/api/settings', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...(await boot()).settings, payroll: { periodDays: 10 } }) });
  const w = (await boot()).workOrders.find((x) => x.id === 43018);
  await fetch(API + '/api/work-orders/43018', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...w, time: [...w.time, { id: 9461, personId: 1, date: day(0), hours: 7.5, type: 'Regular' }] }) });
  await m.goto(B + '/reports'); await m.waitForTimeout(2500);
  const pe = m.getByRole('region', { name: 'Payroll export' });
  await pe.getByRole('button', { name: 'This pay period' }).click();
  await pe.getByLabel('Employee').selectOption({ label: tech.name }); await m.waitForTimeout(500);
  const pcsv = await download(m, () => pe.getByRole('button', { name: 'Payroll CSV' }).click());
  const rows = pcsv.trim().split(/\r?\n/);
  console.log('6 payroll:', rows[0], '|', rows.some((r) => r.startsWith('9461,1,E-1001,') && r.includes(',7.5,1.00,REG-H,Regular,')), '| only this worker:', rows.slice(1).every((r) => r.split(',')[2] === 'E-1001'),
    '| dup emp #:', dup.status, '| bad period:', badSettings.status, '| axe:', (await axe(m)).join(',') || 'clean');

  // 7 supplier organization with a QuickBooks vendor name; the order form offers it; bills use the vendor name
  await m.goto(B + '/orgs'); await m.waitForTimeout(1800);
  await m.getByRole('button', { name: 'Add', exact: true }).click();
  await m.getByLabel('Name *').fill('Andrew Sheret'); await m.getByRole('combobox', { name: /^Category/ }).first().selectOption('Supplier');
  await m.getByRole('button', { name: 'Save', exact: true }).click(); await m.waitForTimeout(3000);
  await m.getByRole('button', { name: 'Edit' }).first().click();
  await m.getByLabel('QuickBooks vendor name').fill('Andrew Sheret Ltd. (Vancouver)'); await m.getByRole('button', { name: 'Save' }).last().click(); await m.waitForTimeout(2000);
  const org = (await boot()).orgs.find((o) => o.name === 'Andrew Sheret');
  await m.goto(B + '/purchasing'); await m.waitForTimeout(2000);
  // the order form suggests supplier orgs; typed text that matches links the line to the org
  const first = m.locator('tbody tr').first();
  await first.locator('input[type=checkbox]').check();
  const offered = await m.locator('#supplier-orgs option[value="Andrew Sheret"]').count();
  await m.getByRole('region', { name: 'Actions on selected lines' }).getByLabel('Supplier').fill('andrew sheret');
  await m.getByRole('button', { name: 'Mark ordered' }).click(); await m.waitForTimeout(2000);
  const linked = (await boot()).workOrders.flatMap((x) => x.materials).filter((x) => x.vendorOrgId === org?.id).map((x) => x.vendor);
  await m.getByRole('tab', { name: /Ready for QuickBooks/ }).click(); await m.waitForTimeout(800);
  const row = m.locator('tbody tr', { hasText: 'AS-30291' }).first();
  await row.locator('input[type=checkbox]').check();
  const bcsv = await download(m, () => m.getByRole('button', { name: 'Export bills (QuickBooks CSV)' }).click());
  console.log('7 supplier:', org?.category, org?.vendorCode, '| offered:', offered, '| linked:', linked.length > 0 && linked.every((v) => v === 'Andrew Sheret'), '| bill supplier:', bcsv.split(/\r?\n/).find((r) => r.startsWith('AS-30291'))?.split(',')[1], '| axe:', (await axe(m)).join(',') || 'clean');

  await b.close();
})();
