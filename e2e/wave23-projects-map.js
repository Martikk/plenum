// Projects (roll-up, milestones, wiki, linked WOs), dispatch zones, building map position, assignments map, permissions.
const { chromium } = require('playwright');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
let tiles = 0;
async function signin(b, email) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  // Never hit the public tile server from tests: count the requests and answer them locally.
  await ctx.route('https://tile.openstreetmap.org/**', (r) => { tiles++; r.fulfill({ status: 204, body: '' }); });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const txt = async (l) => (await l.innerText()).replace(/\s+/g, ' ').trim();
(async () => {
  const b = await chromium.launch();
  const m = await signin(b, 'manager@plenum.demo');
  // 1 projects list
  await m.goto(B + '/projects'); await m.waitForTimeout(2000);
  console.log('1 open projects:', (await m.locator('tbody tr').allInnerTexts()).map((r) => r.split('\t').slice(0, 5).join(' | ')).join(' // '));
  // 2 project view: roll-up, milestones
  await m.getByRole('link', { name: 'Lynn Creek gym RTU replacement' }).click(); await m.waitForTimeout(1500);
  console.log('2 roll-up:', (await m.locator('.bg-sunken .label').allInnerTexts()).join(' / '), '| late milestones:', await m.locator('li svg.lucide-triangle-alert, li svg.lucide-alert-triangle').count());
  // 3 link a work order, add + tick a milestone, edit the wiki
  await m.getByLabel('Work order to link').selectOption(await m.getByLabel('Work order to link').locator('option', { hasText: '#43012' }).getAttribute('value'));
  await m.getByRole('button', { name: 'Link', exact: true }).click(); await m.waitForTimeout(500);
  await m.getByLabel('New milestone').fill('Final invoice'); await m.getByLabel('Milestone date').fill('2030-01-15'); await m.getByRole('button', { name: 'Add', exact: true }).click();
  await m.getByRole('checkbox', { name: 'Controls tie-in to BAS' }).check();
  await m.getByRole('button', { name: 'Edit page' }).click(); await m.getByLabel('Wiki page').fill('Scope: RTU-3 swap.\nCrane booked for PD day.'); await m.getByRole('button', { name: 'Save page' }).click();
  await m.waitForTimeout(2500);
  const tok = await login('manager@plenum.demo');
  const srv = await (await fetch(API + '/api/bootstrap', { headers: { authorization: 'Bearer ' + tok } })).json();
  const p1 = srv.projects.find((p) => p.id === 1);
  console.log('3 saved on server: wos', p1.woIds.join(','), '| milestones', p1.milestones.map((x) => `${x.text}${x.done ? ' ✓' : ''}`).join('; '), '| wiki', JSON.stringify(p1.wiki));
  // 4 new project
  await m.goto(B + '/projects?new=1'); await m.waitForTimeout(1200);
  await m.getByLabel('Name').fill('Harbour View boiler room refit'); await m.getByLabel('Status').selectOption('Active'); await m.getByLabel('Due').fill('2030-03-31'); await m.getByLabel('Budget ($, cost)').fill('45000');
  await m.getByRole('button', { name: 'Save' }).click(); await m.waitForTimeout(1500);
  console.log('4 new project url:', new URL(m.url()).search, '| heading:', await txt(m.locator('h1').first()));
  // 5 work order shows its project
  await m.goto(B + '/work-orders/view?id=43018'); await m.waitForTimeout(2000);
  console.log('5 WO project link:', await txt(m.getByRole('link', { name: /^Project:/ }).first()), '| zone in address:', await m.getByText('(North Shore)').count() > 0);
  // 6 buildings: zone filter, set a position by pasting a map link
  await m.goto(B + '/buildings'); await m.waitForTimeout(1500);
  await m.getByLabel('Zone', { exact: true }).selectOption('North Shore'); await m.waitForTimeout(300);
  console.log('6 North Shore buildings:', (await m.locator('.card .font-semibold').allInnerTexts()).filter((t) => !/Equipment|What's new/.test(t)).join(', '));
  await m.getByLabel('Zone', { exact: true }).selectOption('');
  await m.getByRole('button', { name: 'Set zone and position for Cedarpoint – Building B' }).click();
  const ed = m.locator('#b104');
  await ed.getByPlaceholder(/latitude|Google Maps/).fill('not a place');
  console.log('7 bad position message:', await ed.getByText("Can't read a position").count());
  await ed.getByPlaceholder(/Google Maps/).fill('https://www.google.com/maps/place/2310+Kingsway/@49.2394,-123.0578,17z/data=!3d49.23941!4d-123.05779');
  console.log('8 parsed:', await txt(ed.locator('.num').first()));
  await ed.getByRole('button', { name: 'Save' }).click(); await m.waitForTimeout(2000);
  const b104 = (await (await fetch(API + '/api/bootstrap', { headers: { authorization: 'Bearer ' + tok } })).json()).buildings.find((x) => x.id === 104);
  console.log('9 server building 104:', b104.zone, b104.lat, b104.lng);
  // 10 dispatch backlog by zone
  const d = await signin(b, 'dispatch@plenum.demo');
  await d.goto(B + '/dispatch'); await d.waitForTimeout(2500);
  const all = await txt(d.getByText(/^\d+ roles$/));
  const per = [];
  for (const z of ['Vancouver', 'North Shore', 'Richmond']) { await d.getByLabel('Backlog zone').selectOption(z); await d.waitForTimeout(300); per.push(`${z} ${await txt(d.getByText(/^\d+ roles$/))}`); }
  console.log('10 backlog all:', all, '|', per.join(', '));
  // 11 assignments map: today's routes
  tiles = 0;
  await d.goto(B + '/map'); await d.waitForTimeout(2500);
  const routes = await d.locator('aside section[aria-label^="Route for"]').count();
  console.log('11 routes today:', routes, '| first:', routes ? (await txt(d.locator('aside section[aria-label^="Route for"]').first())).replace(/\d{1,2}:\d{2} [ap]\.?m\.?/gi, 'T').slice(0, 90) : '-', '| pins:', await d.locator('button[aria-label*=" stop "]').count(), '| tiles requested:', tiles > 0);
  await d.locator('button[aria-label*=" stop "]').first().click(); await d.waitForTimeout(300);
  console.log('12 popup directions link:', await d.getByRole('link', { name: 'Directions' }).count());
  // 13 open work by zone, then zone filter
  await d.getByRole('button', { name: 'Open work orders' }).click(); await d.waitForTimeout(800);
  console.log('13 open by zone:', (await txt(d.locator('aside section').first())).replace('Open work by zone ', ''));
  await d.getByLabel('Zone', { exact: true }).selectOption('Richmond'); await d.waitForTimeout(500);
  console.log('14 Richmond pins:', await d.locator('button[aria-label$=" open"]').count());
  tiles = 0; await d.getByLabel('Street map').uncheck(); await d.getByRole('button', { name: 'Zoom in' }).click(); await d.waitForTimeout(500);
  console.log('15 tiles after street map off:', tiles);
  // 16 tech: read-only projects, server refuses edits
  const t = await signin(b, 'tech@plenum.demo');
  await t.goto(B + '/projects?id=1'); await t.waitForTimeout(2000);
  console.log('16 tech sees project:', await t.getByRole('heading', { name: /Lynn Creek/ }).count(), '| edit controls:', await t.getByRole('button', { name: /Edit|Link|Add/ }).count());
  const tt = await login('tech@plenum.demo');
  const r = await fetch(API + '/api/simple/projects/1', { method: 'PUT', headers: { authorization: 'Bearer ' + tt, 'content-type': 'application/json' }, body: JSON.stringify({ ...p1, name: 'hacked' }) });
  const bad = await fetch(API + '/api/simple/projects/1', { method: 'PUT', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, body: JSON.stringify({ ...p1, status: 'Lost' }) });
  console.log('17 tech PUT:', r.status, '| manager bad status:', bad.status, (await bad.json()).error);
  await b.close();
})();
