// Parity release R17 (P3 projects, invoices, Classic Home): project description, parent project and sub-projects,
// created date, milestone assignee, Copy To New, Classic project search by description / parent / due / created;
// invoice Copy To New; Classic Home grid filters, CSV, held-role columns; Technicians WIP $ and filter; axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const layout = async (p, l) => { const g = p.getByRole('group', { name: 'Page layout' }); const btn = (await g.count()) ? g.getByRole('button', { name: l }) : p.getByRole('button', { name: l === 'Classic' ? 'Classic (GPP)' : l, exact: true }); if (await btn.count()) { await btn.first().click(); await p.waitForTimeout(600); } };
const today = () => new Date().toISOString().slice(0, 10);

(async () => {
  const tok = await login('manager@plenum.demo');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  const put = (path, body) => fetch(API + path, { method: 'PUT', headers: H(tok), body: JSON.stringify(body) });
  const del = (path) => fetch(API + path, { method: 'DELETE', headers: H(tok) });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const m = await ctx.newPage(); m.on('pageerror', (e) => console.log('PE', e.message)); m.on('dialog', (d) => d.accept());
  await m.goto(B + '/login'); await m.waitForTimeout(1200); await m.fill('input[type=email]', 'manager@plenum.demo'); await m.fill('input[type=password]', 'plenum-demo'); await m.click('button:has-text("Sign in")'); await m.waitForTimeout(2500);

  // reset: project 2 has no parent / description; project 1 milestone 3 unassigned; earlier copies removed
  { const d = await boot();
    for (const p of d.projects.filter((x) => x.name.startsWith('Copy of '))) await del('/api/simple/projects/' + p.id);
    const p2 = d.projects.find((x) => x.id === 2); delete p2.parentId; delete p2.description; await put('/api/simple/projects/2', p2);
    const p1 = d.projects.find((x) => x.id === 1); await put('/api/simple/projects/1', { ...p1, milestones: p1.milestones.map((x) => { const { ownerId, ...r } = x; void ownerId; return r; }) }); }

  // 1 description + parent project in the edit form; API validation; sub-projects list on the parent
  await m.goto(B + '/projects?id=2'); await m.waitForTimeout(2500); await layout(m, 'Modern');
  await m.getByRole('button', { name: 'Edit' }).first().click(); await m.waitForTimeout(500);
  await m.getByLabel('Description').fill('Boiler and DHW upgrades across the strata, phased R17');
  await m.getByLabel('Parent project').selectOption('1');
  await m.getByRole('button', { name: 'Save' }).first().click(); await m.waitForTimeout(2000);
  const p2 = (await boot()).projects.find((x) => x.id === 2);
  const selfParent = (await put('/api/simple/projects/2', { ...p2, parentId: 2 })).status;
  const longDesc = (await put('/api/simple/projects/2', { ...p2, description: 'x'.repeat(2001) })).status;
  await m.goto(B + '/projects?id=1'); await m.waitForTimeout(2500);
  const subs = m.getByRole('region', { name: 'Sub-projects' });
  console.log('1 project: parent', p2.parentId, '| description saved:', p2.description === 'Boiler and DHW upgrades across the strata, phased R17', '| created set:', !!p2.createdAt,
    '| self parent:', selfParent, '| long description:', longDesc, '| sub-projects on parent:', await subs.getByRole('link', { name: p2.name }).count(), '| axe:', (await axe(m)).join(',') || 'clean');

  // 2 milestone assignee
  await m.getByLabel('Assigned to Controls tie-in to BAS').selectOption({ label: 'Morgan Hale' }); await m.waitForTimeout(2000);
  const ms = (await boot()).projects.find((x) => x.id === 1).milestones.find((x) => x.id === 3);
  console.log('2 milestone owner:', ms.ownerId);

  // 3 Copy To New (Classic card): new Planning project, milestones not done, no work orders
  await layout(m, 'Classic');
  await m.getByRole('button', { name: 'Copy To New' }).click(); await m.waitForTimeout(2500);
  const cp = (await boot()).projects.find((x) => x.name === 'Copy of Lynn Creek gym RTU replacement');
  console.log('3 copy:', !!cp, cp && cp.status, cp && cp.woIds.length, cp && cp.milestones.length, cp && cp.milestones.some((x) => x.done), '| url is copy:', cp ? m.url().endsWith('id=' + cp.id) : false);

  // 4 Classic project search: description, parent, due date and created date ranges; columns
  await m.goto(B + '/projects'); await m.waitForTimeout(2500); await layout(m, 'Classic');
  const n = async () => Number(((await m.getByRole('status').filter({ hasText: 'found' }).first().innerText()).match(/(\d+) found/) ?? [0, -1])[1]);
  const all = await n();
  await m.getByLabel('Project Desc:').fill('phased R17'); const byDesc = await n(); await m.getByLabel('Project Desc:').fill('');
  await m.getByLabel('Parent Project:').selectOption({ label: 'Lynn Creek gym RTU replacement' }); const byParent = await n(); await m.getByLabel('Parent Project:').selectOption('');
  await m.getByLabel('Due Date from').fill('2000-01-01'); await m.getByLabel('Due Date to').fill('2000-12-31'); const dueNone = await n(); await m.getByLabel('Due Date from').fill(''); await m.getByLabel('Due Date to').fill('');
  await m.getByLabel('Created Date from').fill(today()); const createdToday = await n(); await m.getByLabel('Created Date from').fill('');
  console.log('4 project search: all > 2', all > 2, '| desc', byDesc, '| parent', byParent, '| due in 2000', dueNone, '| created today >= 1', createdToday >= 1,
    '| columns:', await m.getByRole('columnheader', { name: 'Description' }).count(), await m.getByRole('columnheader', { name: 'Parent' }).count(), await m.getByRole('columnheader', { name: 'Created' }).count(), '| axe:', (await axe(m)).join(',') || 'clean');
  if (cp) await del('/api/simple/projects/' + cp.id);

  // 5 invoice Copy To New: a new Draft on the same work order with the same lines (then cancelled to keep the data tidy)
  { const d = await boot(); const src = d.invoices.find((i) => !i.credit && i.lines.length > 1 && i.status !== 'Cancelled') ?? d.invoices.find((i) => !i.credit);
    const before = new Set(d.invoices.map((i) => i.id));
    await m.goto(B + '/invoices?open=' + src.id); await m.waitForTimeout(2500); await layout(m, 'Modern');
    await m.getByRole('button', { name: 'Copy To New' }).first().click(); await m.waitForTimeout(3000);
    const d2 = await boot(); const nw = d2.invoices.find((i) => !before.has(i.id));
    console.log('5 invoice copy:', !!nw, nw && nw.status, nw && nw.woId === src.woId, nw && nw.lines.length === src.lines.length, '| opened:', nw ? m.url().includes('open=' + nw.id) : false);
    if (nw) await put('/api/invoices/' + nw.id, { ...nw, status: 'Cancelled' }); }

  // 6 Classic Home: filters, CSV, held columns, technicians WIP $ and filter
  await m.goto(B + '/'); await m.waitForTimeout(2500); await layout(m, 'Classic');
  await m.getByRole('tab', { name: /^Unassigned Orders/ }).click(); await m.waitForTimeout(500);
  const un = m.getByRole('region', { name: 'Unassigned Orders' });
  const unTitle = async () => Number(((await un.getByRole('heading').innerText()).match(/\((\d+)\)/) ?? [0, -1])[1]);
  const unAll = await unTitle(); await m.getByLabel('Filter Unassigned Orders').fill('zzzz-nothing'); const unNone = await unTitle(); const noMatch = await un.getByText('Nothing matches the filter.').count();
  await m.getByLabel('Filter Unassigned Orders').fill('');
  const [dl] = await Promise.all([m.waitForEvent('download', { timeout: 5000 }).catch(() => null), m.getByRole('button', { name: 'Unassigned Orders CSV' }).click()]);
  await m.getByLabel('Filter notices').fill('zzzz-nothing'); const notices = await m.getByText('No notices match the filter.').count(); await m.getByLabel('Filter notices').fill('');
  await m.getByRole('tab', { name: /^Roles On Hold/ }).click(); await m.waitForTimeout(500);
  const holdCols = await m.getByRole('region', { name: 'Roles On Hold' }).getByRole('columnheader', { name: 'Sched End' }).count();
  await m.getByRole('tab', { name: /^Technicians/ }).click(); await m.waitForTimeout(800);
  const techRows = async () => m.locator('section[aria-labelledby="ts-h"] tbody tr').count();
  const tAll = await techRows(); await m.getByLabel('Filter technicians').fill('zzzz'); const tNone = await techRows(); await m.getByLabel('Filter technicians').fill('');
  console.log('6 home: unassigned > 0', unAll > 0, '| filtered', unNone, noMatch, '| csv:', dl ? dl.suggestedFilename().startsWith('plenum-unassigned-orders') : false, '| notices filter:', notices,
    '| on hold Sched End:', holdCols > 0 || (await m.getByText('No roles on hold.').count()) > 0, '| techs', tAll > 0, tNone, '| WIP $ column:', await m.getByRole('columnheader', { name: 'WIP $' }).count(), '| axe:', (await axe(m)).join(',') || 'clean');

  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
