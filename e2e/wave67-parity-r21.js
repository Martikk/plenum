// Parity release R21: part-day time off (form, server checks, schedule label and booking rules in the API unit tests);
// task due time + email reminder (form, server keeps the remindedAt stamp to itself); low-margin alert setting and the
// server-owned marginAlertAt stamp; History search columns; axe. Runs in a fresh company so the demo data is untouched.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const signIn = async (p, email, pw) => { await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', pw); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); };
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

(async () => {
  const stamp = Date.now(); const email = `owner+${stamp}@r21.example`; const pw = 'Part-Day-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Part Day Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  const put = (path, body) => fetch(API + path, { method: 'PUT', headers: H(t), body: JSON.stringify(body) });
  const post = (path, body) => fetch(API + path, { method: 'POST', headers: H(t), body: JSON.stringify(body) });
  await put('/api/records/staff/2', { id: 2, name: 'Theo Tech', group: 'Journeyman', skills: [] });
  const today = ymd(new Date());
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await signIn(p, email, pw);

  // 1 part-day time off: server checks, the Time off form, the schedule label
  { const bad = (await put('/api/simple/timeoff/90', { id: 90, personId: 2, start: today, end: today, kind: 'Other', startTime: '13:00', endTime: '12:00' })).status;
    const badTime = (await put('/api/simple/timeoff/91', { id: 91, personId: 2, start: today, end: today, kind: 'Other', startTime: '1pm' })).status;
    await p.goto(B + '/dispatch'); await p.waitForTimeout(2500);
    await p.getByRole('button', { name: /^Time off/ }).first().click(); await p.waitForTimeout(500);
    const panel = p.locator('section').filter({ has: p.getByRole('heading', { name: 'Time off & holidays' }) });
    await panel.getByLabel('Who').selectOption({ label: 'Theo Tech' }); await panel.getByLabel('Type').selectOption('Other');
    await panel.getByLabel('Off from (time, first day)').fill('13:00'); await panel.getByLabel('Note').fill('Dentist');
    await panel.getByRole('button', { name: 'Add (approved)' }).click(); await p.waitForTimeout(2500);
    const saved = (await boot()).timeOff.find((x) => x.note === 'Dentist');
    const listed = await panel.getByText(/13:00/).count();
    const ax = (await axe(p)).join(',') || 'clean';
    await p.reload(); await p.waitForTimeout(2500);
    const label = await p.getByText(/Off · Other 13:00–24:00 · Dentist/).count();
    console.log('1 time off: same-day back before off refused', bad, '| bad time refused', badTime, '| saved', saved && `${saved.startTime ?? '-'}/${saved.endTime ?? '-'}`, '| listed', listed > 0, '| day view label', label, '| axe:', ax); }

  // 2 task with a due time and an email reminder; the server keeps remindedAt to itself
  { await p.goto(B + '/'); await p.waitForTimeout(2500);
    const box = p.locator('section').filter({ has: p.getByRole('heading', { name: 'My tasks & reminders' }) });
    await box.getByPlaceholder('Add a reminder…').fill('Call the strata manager'); await box.getByLabel('Due date').fill('tm');
    await box.getByLabel('Due time').fill('09:30'); await box.getByLabel('Email reminder').check();
    await box.getByRole('button', { name: 'Add' }).click(); await p.waitForTimeout(2500);
    const task = (await boot()).tasks.find((x) => x.text === 'Call the strata manager');
    const shown = await box.getByText(/09:30/).count(); const mail = await box.getByText(/^email$/).count();
    const forged = await (await put('/api/simple/tasks/' + task.id, { ...task, remindedAt: new Date().toISOString() })).json();
    const noDate = (await put('/api/simple/tasks/' + (task.id + 1), { id: task.id + 1, text: 'x', assigneeId: 1, done: false, remind: true, createdBy: 'x', createdAt: new Date().toISOString() })).status;
    console.log('2 task: saved', task && `${task.dueTime} remind ${task.remind}`, '| shown', shown > 0, mail, '| forged remindedAt kept', !!forged.remindedAt, '| reminder without a date refused', noDate); }

  // 3 low-margin alert setting; marginAlertAt is the server's
  { await p.goto(B + '/settings'); await p.waitForTimeout(2500);
    const sec = p.locator('section').filter({ has: p.getByRole('heading', { name: 'Automatic emails' }) });
    const has = await sec.getByText('Low margin alert').count();
    let to = 0;
    if (has) { await sec.getByLabel(/Low margin alert/).check(); await p.waitForTimeout(1500); to = await sec.getByLabel('Send the margin alert to').count(); await sec.getByLabel(/Low margin alert/).uncheck(); await p.waitForTimeout(1500); }
    const wo = await (await post('/api/work-orders', { kind: 'WO', name: 'R21 margin', orgId: 0, buildingId: 0, contractId: 0, roles: [], history: [], time: [], materials: [], quotedMaterials: [], quotedTime: [], equipmentIds: [],
      urgency: 'Medium', billType: 'Billable', estimate: 'Firm Price', customerRequest: 'x', workPerformed: '', createdAt: new Date().toISOString(), marginAlertAt: '2026-01-01T00:00:00Z' })).json();
    console.log('3 margin alert: setting', has, '| recipients field', to, '| forged marginAlertAt kept', !!wo.marginAlertAt); }

  // 4 History & notes search columns
  { await p.goto(B + '/search?e=history'); await p.waitForTimeout(2500);
    const heads = (await p.locator('section#classic-results table thead th').allInnerTexts()).map((x) => x.replace(/[↑↓]/g, '').trim());
    console.log('4 history columns:', ['File', 'Access', 'Alert', 'Pending'].map((h) => `${h} ${heads.includes(h)}`).join(' | ')); }

  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
