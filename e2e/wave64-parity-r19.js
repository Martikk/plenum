// Parity release R19 (P3 search registers, invoice detail, history, shortcuts): role search by business unit, service,
// description, address and an overlapping date range; time-entry search by ID, work vs quote prep, quote vs WO, contract
// ID(s), service and estimate type; invoice status "Sent or Paid" and "PO Required" (Advanced and Classic) and a
// Cancelled chip; contract labour / material invoice detail printed separately; WO history type filter; Ctrl+Alt+I.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const day = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

(async () => {
  const tok = await login('manager@plenum.demo');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  const put = (path, body) => fetch(API + path, { method: 'PUT', headers: H(tok), body: JSON.stringify(body) });

  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const m = await ctx.newPage(); m.on('pageerror', (e) => console.log('PE', e.message)); m.on('dialog', (d) => d.accept());
  await m.goto(B + '/login'); await m.waitForTimeout(1200); await m.fill('input[type=email]', 'manager@plenum.demo'); await m.fill('input[type=password]', 'plenum-demo'); await m.click('button:has-text("Sign in")'); await m.waitForTimeout(2500);
  const count = async (u) => { await m.goto(B + u); await m.waitForTimeout(2200); const t = (await m.locator('span:has-text("result"), :text("Search Results")').first().innerText()).trim(); return Number((t.match(/of (\d+)\)/) ?? t.match(/^(\d+) result/) ?? [0, -1])[1]); };

  let d = await boot();
  const K = (id) => d.contracts.find((k) => k.id === id);

  // 1 role search: business unit, service, description, address; a 3-day booking matches a date range inside it (overlap)
  { const w = d.workOrders.find((x) => x.kind === 'WO' && !x.closed && !x.voided && x.roles.some((r) => r.personId && r.start) && K(x.contractId)?.businessUnit);
    const r = w.roles.find((x) => x.personId && x.start); const k = K(w.contractId); const bl = d.buildings.find((x) => x.id === w.buildingId);
    const s0 = '2031-03-10';
    await put('/api/work-orders/' + w.id, { ...w, roles: w.roles.map((x) => (x.id === r.id ? { ...x, start: s0 + 'T08:00', end: day(s0, 2) + 'T16:00' } : x)) });
    const mid = day(s0, 1);
    const overlap = await count(`/search?e=role&f.woIds=${w.id}&f.range.from=${mid}&f.range.to=${mid}`);
    const startOnly = await count(`/search?e=role&f.woIds=${w.id}&f.start.from=${mid}&f.start.to=${mid}`);
    const after = await count(`/search?e=role&f.woIds=${w.id}&f.range.from=${day(s0, 3)}&f.range.to=${day(s0, 9)}`);
    const bu = await count(`/search?e=role&f.woIds=${w.id}&f.unit=${encodeURIComponent(k.businessUnit)}`);
    const svc = await count(`/search?e=role&f.woIds=${w.id}&f.service=${encodeURIComponent(k.serviceType)}`);
    const word = (w.customerRequest || w.name).split(/\s+/).find((x) => /^[A-Za-z]{4,}$/.test(x)) ?? w.name;
    const desc = await count(`/search?e=role&f.woIds=${w.id}&f.desc=${encodeURIComponent(word)}`);
    const addr = await count(`/search?e=role&f.woIds=${w.id}&f.addr=${encodeURIComponent(bl.city)}`);
    const none = await count(`/search?e=role&f.woIds=${w.id}&f.addr=zzzz-nowhere`);
    console.log('1 roles: overlap', overlap >= 1, '| start-only misses mid day', startOnly === 0, '| after range', after, '| BU', bu > 0, '| service', svc > 0, '| description', desc > 0, '| address', addr > 0, '| no match', none,
      '| axe:', (await axe(m)).join(',') || 'clean');
    await put('/api/work-orders/' + w.id, { ...(await boot()).workOrders.find((x) => x.id === w.id), roles: w.roles }); }

  // 2 time-entry search: ID, work vs quote prep, quote vs WO, contract ID(s), service, estimate type
  d = await boot();
  { const actual = d.workOrders.flatMap((w) => w.time.map((t) => ({ w, t })));
    const est = d.workOrders.flatMap((w) => w.quotedTime.map((t) => ({ w, t })));
    const x = actual.find((a) => a.w.kind === 'WO'); const k = K(x.w.contractId);
    const prepN = actual.filter((a) => a.w.kind === 'QO').length; const workN = actual.filter((a) => a.w.kind === 'WO').length;
    const kindQ = actual.filter((a) => a.w.kind === 'QO').length + est.filter((a) => a.w.kind === 'QO').length;
    const firm = [...actual, ...est].filter((a) => a.w.estimate === 'Firm Price').length;
    const r = {
      id: await count(`/search?e=time&f.ids=${x.t.id}&f.woIds=${x.w.id}`),
      work: (await count('/search?e=time&f.prep=work')) === workN, prep: (await count('/search?e=time&f.prep=prep')) === prepN,
      quote: (await count('/search?e=time&f.kind=QO')) === kindQ,
      contract: (await count(`/search?e=time&f.contractIds=${k.id}`)) === [...actual, ...est].filter((a) => a.w.contractId === k.id).length,
      service: (await count(`/search?e=time&f.service=${encodeURIComponent(k.serviceType)}`)) === [...actual, ...est].filter((a) => K(a.w.contractId)?.serviceType === k.serviceType).length,
      firm: (await count('/search?e=time&f.estimate=Firm%20Price')) === firm,
    };
    console.log('2 time:', JSON.stringify(r), '| axe:', (await axe(m)).join(',') || 'clean'); }

  // 3 invoice status composites: Sent or Paid = Sent + Paid; PO Required = open invoices on a PO-required contract whose WO has no PO
  d = await boot();
  { const sp = d.invoices.filter((i) => i.status === 'Sent' || i.status === 'Paid').length;
    const inv = d.invoices.find((i) => i.status === 'Draft' || i.status === 'Review Reqd');
    const w = d.workOrders.find((x) => x.id === inv.woId); const k = K(w.contractId);
    await put('/api/contracts/' + k.id, { ...k, poRequired: true }); await put('/api/work-orders/' + w.id, { ...w, po: '' });
    d = await boot();
    const poReq = d.invoices.filter((i) => { const ww = d.workOrders.find((x) => x.id === i.woId); return K(ww?.contractId)?.poRequired && !(ww?.po ?? '').trim() && !['Sent', 'Paid', 'Cancelled'].includes(i.status); }).length;
    const advSp = await count('/search?e=invoice&f.status=Sent%20or%20Paid');
    const advPo = await count('/search?e=invoice&f.status=PO%20Required');
    // Classic register: the Status select offers both composites
    await m.goto(B + '/invoices'); await m.waitForTimeout(2200);
    await m.getByRole('button', { name: /^Classic/ }).click().catch(() => {}); await m.waitForTimeout(1200);
    const sel = m.locator('select#cs-Status').first();
    const opts = await sel.locator('option').allInnerTexts();
    await sel.selectOption('Sent or Paid').catch(() => {}); await m.waitForTimeout(800);
    const classicN = Number(((await m.locator('#classic-results [role=status]').first().innerText().catch(() => '')).match(/^(\d+) found/) ?? [0, -1])[1]);
    await m.getByRole('button', { name: 'Modern', exact: true }).click().catch(() => {}); await m.waitForTimeout(1200);
    const cancelChip = await m.getByRole('button', { name: /^Cancelled/ }).count();
    console.log('3 invoice status: Sent or Paid', advSp === sp, '| PO Required', advPo === poReq && poReq >= 1, '| Classic options', opts.includes('Sent or Paid') && opts.includes('PO Required'), '| Classic count', classicN === sp,
      '| Cancelled chip', cancelChip > 0, '| axe:', (await axe(m)).join(',') || 'clean');
    d = await boot(); await put('/api/contracts/' + k.id, { ...K(k.id), poRequired: k.poRequired }); await put('/api/work-orders/' + w.id, { ...d.workOrders.find((x) => x.id === w.id), po: w.po }); }

  // 4 contract invoice detail: labour and materials print separately
  d = await boot();
  { const inv = d.invoices.find((i) => { const w = d.workOrders.find((x) => x.id === i.woId); return w && !w.invoiceOnly && w.time.length && w.materials.length && i.status !== 'Cancelled'; });
    const w = d.workOrders.find((x) => x.id === inv.woId); const k = K(w.contractId);
    const view = async () => { await m.goto(B + `/print?doc=invoice&id=${inv.id}`); await m.waitForTimeout(2200); const t = await m.locator('body').innerText(); return [/Detail · labour/.test(t), /Detail · materials/.test(t)]; };
    await put('/api/contracts/' + k.id, { ...k, invoiceDetail: true, invoiceNoLabourDetail: true });
    const a = await view();
    d = await boot(); await put('/api/contracts/' + k.id, { ...K(k.id), invoiceDetail: true, invoiceNoLabourDetail: undefined, invoiceNoMaterialDetail: true });
    const c = await view();
    // contract card offers the two sub-options while Invoice Detail is on
    await m.goto(B + `/contracts/view?id=${k.id}`); await m.waitForTimeout(2200);
    const subs = await m.getByText(/^(Labour detail|Material detail|Invoice Labour Detail|Invoice Material Detail)$/).count();
    console.log('4 invoice detail: no-labour → [labour, materials]', JSON.stringify(a), '| no-material', JSON.stringify(c), '| options on contract', subs >= 2, '| axe:', (await axe(m)).join(',') || 'clean');
    d = await boot(); await put('/api/contracts/' + k.id, { ...K(k.id), invoiceDetail: k.invoiceDetail, invoiceNoLabourDetail: undefined, invoiceNoMaterialDetail: undefined }); }

  // 5 WO history: filter by type; Ctrl+Alt+I opens History and focuses the note box
  d = await boot();
  { const w = d.workOrders.filter((x) => x.kind === 'WO' && new Set(x.history.map((h) => h.kind)).size >= 2).sort((a, z) => z.history.length - a.history.length)[0];
    const kind = [...new Set(w.history.map((h) => h.kind))].find((k) => k !== 'Note') ?? w.history[0].kind;
    await m.goto(B + '/work-orders/view?id=' + w.id); await m.waitForTimeout(2500);
    await m.getByRole('button', { name: 'Modern', exact: true }).click().catch(() => {}); await m.waitForTimeout(600);
    await m.keyboard.press('Control+Alt+KeyI'); await m.waitForTimeout(800);
    const focused = await m.evaluate(() => document.activeElement?.hasAttribute('data-note-input') ?? false);
    const f = m.locator('select[aria-label="Filter history by type"]');
    await f.selectOption(kind); await m.waitForTimeout(400);
    const shown = await m.locator('ol li').count(); const want = w.history.filter((h) => h.kind === kind).length;
    console.log('5 history: Ctrl+Alt+I focuses note', focused, '| type filter', shown === want, '| axe:', (await axe(m)).join(',') || 'clean'); }

  // 6 shortcuts help lists the Ctrl+Alt keys
  await m.goto(B + '/'); await m.waitForTimeout(1500); await m.locator('body').click(); await m.keyboard.press('Shift+Slash'); await m.waitForTimeout(500);
  const help = await m.locator('[role=dialog][aria-label="Keyboard shortcuts"]').innerText().catch(() => '');
  console.log('6 shortcuts help:', /Ctrl Alt I/.test(help), /Ctrl Alt L/.test(help), /Ctrl Alt C/.test(help));

  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
