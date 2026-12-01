// Customer signature (draw, save, server copy, print, portal, tamper refused), import of open work orders and the
// price book (templates, checklist, skipped rows), automatic emails (settings, validation, preview).
const { chromium } = require('playwright');
const fs = require('fs'); const os = require('os'); const path = require('path');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
async function signin(b, email, mobile) {
  const ctx = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true } : { viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
(async () => {
  const b = await chromium.launch();
  const tok = await login('manager@plenum.demo');
  // 1 signature on the tech's phone (WO 43018, tech is Responding)
  const t = await signin(b, 'tech@plenum.demo', true);
  await t.goto(B + '/work-orders/view?id=43018'); await t.waitForTimeout(2500);
  const sec = t.getByRole('region', { name: 'Customer signature' });
  await sec.getByRole('button', { name: 'Get signature' }).click();
  const c = sec.getByLabel('Sign here with a finger or the mouse'); const bx = await c.boundingBox();
  await t.mouse.move(bx.x + 20, bx.y + 60); await t.mouse.down();
  for (let i = 1; i <= 12; i++) await t.mouse.move(bx.x + 20 + i * 22, bx.y + 60 + Math.sin(i) * 25);
  await t.mouse.up();
  await sec.getByLabel('Name of person signing').fill('Erin Walsh');
  await sec.getByRole('button', { name: 'Save signature' }).click(); await t.waitForTimeout(2500);
  const w = await (await fetch(API + '/api/work-orders/43018', { headers: H(tok) })).json();
  console.log('1 saved:', w.signature?.name, '| png:', /^data:image\/png;base64,/.test(w.signature?.image || ''), '| size ok:', (w.signature?.image || '').length < 120000, '| shown:', await t.getByRole('img', { name: 'Signature of Erin Walsh' }).count());
  // 2 tampering: an SVG/script instead of a PNG is refused
  const bad = await fetch(API + '/api/work-orders/43018', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...w, signature: { ...w.signature, image: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' } }) });
  console.log('2 non-PNG signature:', bad.status, (await bad.json()).error);
  // 3 printed field report carries it
  const m = await signin(b, 'manager@plenum.demo');
  await m.goto(B + '/print?doc=wo&id=43018'); await m.waitForTimeout(1500);
  console.log('3 print:', await m.getByRole('img', { name: 'Signature of Erin Walsh' }).count(), '| caption:', await m.getByText(/Customer signature — Erin Walsh/).count());
  // 4 import: checklist, template, open work orders with a skipped row, then the price book
  await m.goto(B + '/import'); await m.waitForTimeout(1500);
  console.log('4 checklist:', (await m.locator('#mig-h + ol li .font-medium').allInnerTexts()).join(' / '));
  await m.getByRole('button', { name: /Open work orders/ }).first().click();
  const [tpl] = await Promise.all([m.waitForEvent('download'), m.getByRole('button', { name: 'Template CSV' }).click()]);
  console.log('5 template:', tpl.suggestedFilename(), '| header:', fs.readFileSync(await tpl.path(), 'utf8').replace(/^﻿/, '').split('\r\n')[0]);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'imp-'));
  const f = path.join(dir, 'gpp-open-wos.csv');
  fs.writeFileSync(f, 'WO ID,Building,Contract,Customer Request,Priority,Date Created,PO #,Primary Tech,Scheduled\n71001,The Larchway [101],1002,No heat in suite 1204,Urgent,11/28/2026,PO-9,Marco Bellini,2030-12-04 09:00\n71002,Harbour View Tower,,Drain backing up,low,2026-11-30,,,\n71003,Nowhere Plaza,,x,,2026-11-30,,,\n');
  await m.locator('input[type=file]').setInputFiles(f); await m.waitForTimeout(800);
  console.log('6 preview:', (await m.getByText(/ready \(/).innerText()), '|', (await m.getByText(/row\(s\) skipped/).innerText()));
  const [sk] = await Promise.all([m.waitForEvent('download'), m.getByRole('button', { name: 'Download skipped rows' }).click()]);
  console.log('7 skipped csv:', fs.readFileSync(await sk.path(), 'utf8').replace(/^﻿/, '').split('\r\n')[1]);
  await m.getByRole('button', { name: /^Import 2$/ }).click(); await m.waitForTimeout(2500);
  const boot = await (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  const a = boot.workOrders.find((x) => x.id === 71001), c2 = boot.workOrders.find((x) => x.id === 71002);
  console.log('8 imported:', a && `${a.urgency} ${a.po} tech=${a.roles[0].personId} ${a.roles[0].status}`, '|', c2 && `${c2.urgency} ${c2.roles[0].status} contract=${c2.contractId}`, '| history:', a?.history[0].text);
  const rec = await fetch(API + '/api/records/wo/71001', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...a, closed: true }) });
  console.log('9 records endpoint refuses work orders:', rec.status);
  const f2 = path.join(dir, 'gpp-price-book.csv');
  fs.writeFileSync(f2, 'Part ID,Description,Part #,Unit Cost,Vendor,Type\n8101,Thermostat,TH-1,"$1,240.50",Emco,Equipment\n');
  await m.getByRole('button', { name: /Price book/ }).first().click();
  await m.locator('input[type=file]').setInputFiles(f2); await m.waitForTimeout(800);
  await m.getByRole('button', { name: /^Import 1$/ }).click(); await m.waitForTimeout(2000);
  const pb = (await (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json()).priceBook.find((x) => x.id === 8101);
  console.log('10 price:', pb && `${pb.name} ${pb.unitCost} ${pb.type}`);
  // 11 automatic emails: settings, validation, preview
  await m.goto(B + '/settings'); await m.waitForTimeout(2000);
  const ae = m.getByRole('region', { name: 'Automatic emails' });
  await ae.getByLabel(/Quote follow-up/).check(); await m.waitForTimeout(800);
  await ae.getByLabel(/Weekly summary/).check(); await m.waitForTimeout(800);
  await ae.getByPlaceholder(/owner@/).fill('owner@example.com, not-an-email');
  console.log('11 bad address shown:', await ae.getByText('Not an email address: not-an-email').count());
  await ae.getByPlaceholder(/owner@/).fill('owner@example.com'); await ae.getByPlaceholder(/owner@/).blur(); await m.waitForTimeout(1500);
  const st = (await (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json()).settings.autoEmail;
  console.log('12 saved:', JSON.stringify(st));
  const badSet = await fetch(API + '/api/settings', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...(await (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json()).settings, autoEmail: { weeklyTo: ['x'] } }) });
  console.log('13 bad settings:', badSet.status);
  await ae.getByRole('button', { name: 'Show what would be sent now' }).click(); await m.waitForTimeout(1500);
  console.log('14 preview shown:', (await ae.getByText(/Nothing is due right now|would be sent once email is set up/).count()) > 0);
  // 15 portal shows the signature on the report once the job is complete
  // the demo customer is Fraser Commons: sign and complete one of its jobs (#43024)
  const w2 = await (await fetch(API + '/api/work-orders/43024', { headers: H(tok) })).json();
  const done = await fetch(API + '/api/work-orders/43024', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...w2, signature: w.signature, workPerformed: w2.workPerformed || 'Chiller head pressure fixed.', roles: w2.roles.map((r) => (['Primary Tech', 'Secondary Tech', 'Team Leader'].includes(r.type) ? { ...r, status: 'Complete' } : r)) }) });
  if (!done.ok) console.log('PUT 43024', done.status, await done.text());
  const cu = await signin(b, 'customer@plenum.demo');
  await cu.goto(B + '/portal'); await cu.waitForTimeout(2000);
  await cu.getByRole('button', { name: /Service reports/ }).click().catch(() => {}); await cu.waitForTimeout(500);
  console.log('15 portal signature:', await cu.getByRole('img', { name: 'Signature of Erin Walsh' }).count());
  await b.close();
})();
