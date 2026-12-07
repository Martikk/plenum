// Parity release R7 (email and documents): composer with Cc/Bcc, saved messages and attachments (work order files and
// uploads; over 8 MB refused with the size shown); email an organization from its page (T-23). Quotes, invoices and
// reports go out with the PDF attached, made on the server, and a copy lands in the work order's files with the send
// date; "Download PDF" (T-24). Unpaid-invoice reminders past terms, once per interval, with per-customer opt-outs (T-25).
// Mail goes to @mock.example addresses, which the API (MAIL_MOCK=1) keeps instead of sending; axe.
const { chromium } = require('playwright');
const fs = require('fs');
const { execFileSync } = require('child_process');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const PGURL = process.env.PGURL ?? 'postgres://plenum_app:plenum_app@localhost:5432/plenum_app';
const psql = (sql) => execFileSync('psql', [PGURL, '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-c', `SET app.bypass = 'on'; ${sql}`], { encoding: 'utf8' }).trim();
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const day = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Vancouver' });

(async () => {
  const b = await chromium.launch();
  const tok = await login('manager@plenum.demo');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  const outbox = async () => (await fetch(API + '/api/mail/mock', { headers: H(tok) })).json();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', 'manager@plenum.demo'); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);

  { const st = await boot(); const { emailPresets, ...rest } = st.settings; void emailPresets;   // start clean (re-runs)
    await fetch(API + '/api/settings', { method: 'PUT', headers: H(tok), body: JSON.stringify(rest) }); }

  // 1 a saved message in Settings
  await p.goto(B + '/settings'); await p.waitForTimeout(2500);
  const pre = p.getByRole('region', { name: 'Saved email messages' }).or(p.locator('section[aria-labelledby="presets-h"]'));
  await pre.getByRole('button', { name: 'Add a saved message' }).click();
  await pre.getByLabel('Preset 1: name').fill('Access needed');
  await pre.getByLabel('Preset 1: subject').fill('Access for {site} ({wo})');
  await pre.getByLabel('Preset 1: message').fill('Hello {contact},\n\nOur technician needs access to the mechanical room at {site}.\n\n{company}');
  await pre.getByRole('button', { name: 'Save messages' }).click(); await p.waitForTimeout(1500);
  console.log('1 preset saved:', JSON.stringify((await boot()).settings.emailPresets?.map((x) => x.name)), '| axe:', (await axe(p)).join(',') || 'clean');

  // 2 email invoice 31002 from its work order: Cc, Bcc, the preset, an uploaded file, the PDF
  await p.goto(B + '/work-orders/view?id=43018'); await p.waitForTimeout(2500);
  await p.getByRole('button', { name: 'Email', exact: true }).first().click();
  const dlg = p.getByRole('dialog', { name: 'Send email' });
  await dlg.getByLabel('Type').selectOption('invoice'); await dlg.getByLabel('Invoice', { exact: true }).selectOption('31002').catch(() => {});
  await dlg.getByLabel('Other addresses').fill('ap@mock.example');
  await dlg.getByLabel('Cc', { exact: true }).fill('pm@mock.example'); await dlg.getByLabel('Bcc', { exact: true }).fill('files@mock.example');
  await dlg.getByLabel('Saved message').selectOption({ label: 'Access needed' });
  const filled = await dlg.getByLabel('Subject').inputValue();
  await dlg.getByLabel('Subject').fill('Invoice #31002 – please see attached');
  await dlg.getByLabel('Attach files from this device').setInputFiles({ name: 'site-photo.png', mimeType: 'image/png', buffer: Buffer.from('89504e470d0a1a0a', 'hex') });
  const pdfBox = await dlg.getByLabel('Attach invoice #31002 as PDF').isChecked();
  console.log('2 composer:', filled, '| PDF ticked:', pdfBox, '| axe:', (await axe(p)).join(',') || 'clean');
  await dlg.getByRole('button', { name: /^(Send|Record \(not sent\))$/ }).click(); await p.waitForTimeout(3000);
  const m = (await outbox())[0];
  console.log('3 sent:', m.to.join(','), m.cc.join(','), m.bcc.join(','), '|', m.attachments.map((a) => `${a.name} ${a.mime} ${/%PDF-|PNG/.exec(a.head)?.[0]}`).join(' + '), '| portal link:', /\/portal/.test(m.text));

  // 4 the copy in the work order's files, with the send date; the email log lists the attachments
  const files = await (await fetch(API + '/api/work-orders/43018/files', { headers: H(tok) })).json();
  const copy = files.find((f) => f.name === `Progress invoice 31002 - sent ${day()}.pdf`);
  const log = (await (await fetch(API + '/api/mail/log', { headers: H(tok) })).json())[0];
  const history = (await boot()).workOrders.find((x) => x.id === 43018).history.filter((h) => /^Emailed — Invoice #31002 – please see attached .*PDF copy saved in Files/.test(h.text)).length;
  await p.goto(B + '/work-orders/view?id=43018'); await p.waitForTimeout(2500);
  console.log('4 copy kept:', !!copy, copy?.mime, '| log:', log.bcc?.join(','), log.attachments.map((a) => a.name).join(', '), '| history note:', history > 0);

  // 5 over the limit: the composer says so and won't send; the server refuses with the size
  await p.getByRole('button', { name: 'Email', exact: true }).first().click();
  const big = Buffer.alloc(9 * 1024 * 1024, 1);
  await dlg.getByLabel('Attach files from this device').setInputFiles({ name: 'drawings.pdf', mimeType: 'application/pdf', buffer: big });
  await p.waitForTimeout(800);
  const alert = await dlg.getByRole('alert').innerText(); const disabled = await dlg.getByRole('button', { name: /^(Send|Record \(not sent\))$/ }).isDisabled();
  await dlg.getByRole('button', { name: 'Cancel' }).click();
  const srv = await fetch(API + '/api/mail/send', { method: 'POST', headers: H(tok), body: JSON.stringify({ kind: 'note', woId: 43018, to: ['ap@mock.example'], subject: 'Big', body: 'x', attachments: [{ name: 'drawings.pdf', mime: 'application/pdf', data: big.toString('base64') }] }) });
  const otherWo = (await boot()).workOrders.find((w) => w.id !== 43018 && w.kind === 'WO');
  const foreign = await fetch(API + '/api/mail/send', { method: 'POST', headers: H(tok), body: JSON.stringify({ kind: 'note', woId: otherWo.id, to: ['ap@mock.example'], subject: 'x', body: 'x', attachments: [{ fileId: copy.id }] }) });
  console.log('5 limit:', alert, '| send disabled:', disabled, '| server:', srv.status, (await srv.json()).error, '| other job\'s file:', foreign.status);

  // 6 email an organization from its page, with the account statement as PDF
  const w = (await boot()).workOrders.find((x) => x.id === 43018);
  await p.goto(B + `/orgs?id=${w.orgId}`); await p.waitForTimeout(2500);
  await p.getByRole('button', { name: 'Email', exact: true }).click();
  await dlg.getByLabel('Other addresses').fill('ap@mock.example');
  const stmt = await dlg.getByLabel('Attach the account statement as PDF').isChecked();
  await dlg.getByRole('button', { name: /^(Send|Record \(not sent\))$/ }).click(); await p.waitForTimeout(3000);
  const om = (await outbox())[0]; const ol = (await (await fetch(API + '/api/mail/log', { headers: H(tok) })).json())[0];
  console.log('6 org email:', stmt, om.attachments.map((a) => a.name.replace(/\d{4}-\d{2}-\d{2}/, 'DATE')).join(','), '| logged as:', ol.kind, ol.entity_id === w.orgId, '| no portal link:', !/\/portal/.test(om.text));

  // 7 Download PDF on the printed invoice
  await p.goto(B + '/print?doc=invoice&id=31002'); await p.waitForTimeout(2500);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Download PDF' }).click()]);
  const pdf = fs.readFileSync(await dl.path());
  const techPdf = await fetch(API + '/api/pdf/invoice/31002', { headers: H(await login('tech@plenum.demo')) });
  console.log('7 download:', dl.suggestedFilename(), pdf.subarray(0, 5).toString(), pdf.length > 1500, '| tech:', techPdf.status);

  // 8 unpaid-invoice reminders: past terms → in the preview; the customer opts out → not
  const org = (await boot()).orgs.find((o) => o.id === w.orgId);
  await fetch(API + `/api/records/org/${org.id}`, { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...org, email: 'ap@mock.example' }) });
  psql(`UPDATE entities SET data = jsonb_set(data, '{date}', '"2026-09-01"') WHERE kind = 'invoice' AND id = 31002`);
  await p.goto(B + '/settings'); await p.waitForTimeout(2500);
  await p.getByRole('checkbox', { name: /^Unpaid-invoice reminders/ }).check(); await p.waitForTimeout(1200);
  await p.getByLabel('Remind again every (days)').fill('10'); await p.waitForTimeout(1200);
  const preview = async () => (await (await fetch(API + '/api/mail/auto/preview', { headers: H(tok) })).json()).messages.filter((x) => x.kind === 'auto-invoice');
  const before = await preview();
  await p.goto(B + `/orgs?id=${org.id}`); await p.waitForTimeout(2000);
  await p.getByRole('button', { name: 'Edit', exact: true }).first().click();
  await p.getByLabel('No unpaid-invoice reminders').check(); await p.getByRole('button', { name: 'Save' }).last().click(); await p.waitForTimeout(2000);
  const after = await preview(); const flag = (await boot()).orgs.find((o) => o.id === org.id).noInvoiceReminder;
  const settings = (await boot()).settings.autoEmail;
  const badDays = await fetch(API + '/api/settings', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...(await boot()).settings, autoEmail: { ...settings, invoiceReminderDays: 1 } }) });
  console.log('8 reminders:', before.map((x) => x.subject).join(' | '), before[0]?.to.join(','), '| every:', settings.invoiceReminderDays, '| opted out:', flag, after.length, '| bad interval:', badDays.status);

  // restore
  psql(`UPDATE entities SET data = jsonb_set(data, '{date}', '"2026-11-27"') WHERE kind = 'invoice' AND id = 31002`);
  await fetch(API + `/api/records/org/${org.id}`, { method: 'PUT', headers: H(tok), body: JSON.stringify(org) });
  const st = (await boot()).settings; const { emailPresets, ...rest } = st; void emailPresets;
  await fetch(API + '/api/settings', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...rest, autoEmail: { ...st.autoEmail, invoiceReminder: false } }) });
  await b.close();
})();
