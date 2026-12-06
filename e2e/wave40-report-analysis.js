// AI analysis of a report period: a second API instance with a key pointed at a local mock of the Claude API
// (the main test API has no key), the browser's /api/ai calls routed to it. Checks: button on Reports once the
// company turns the assistant on; what is sent (the period's totals vs the previous period, not raw records);
// the answer shown with its caveat; a new period hides it; techs and customers refused; bad periods refused;
// the request is counted against the daily limit; axe.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000'; const API2 = 'http://localhost:4001';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
// The API checkout: API_DIR in CI (web/ sits inside it), else the sibling folder next to this repo.
const API_DIR = process.env.API_DIR || require('path').resolve(__dirname, '../../plenum-api');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  // mock Claude API
  const seen = [];
  const mock = http.createServer((req, res) => {
    let raw = ''; req.on('data', (c) => (raw += c)); req.on('end', () => {
      seen.push(JSON.parse(raw));
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: 'end_turn', stop_details: null, usage: { input_tokens: 10, output_tokens: 5 },
        content: [{ type: 'text', text: 'What changed\n- Revenue is up on the previous period.\nWhat stands out\n- Two callbacks at one site.\nWorth looking at\n- Suggestion: review the low-margin jobs.' }] }));
    });
  });
  await new Promise((r) => mock.listen(4599, r));
  const api2 = spawn('node', ['dist/server.js'], { cwd: API_DIR, env: { ...process.env, PORT: '4001', ANTHROPIC_BASE_URL: 'http://127.0.0.1:4599', ANTHROPIC_API_KEY: 'test-key',
    DATABASE_URL: process.env.PGURL || 'postgres://plenum_app:plenum_app@localhost:5432/plenum_app', DEMO_PASSWORD: 'plenum-demo', PLATFORM_ADMINS: 'owner@platform.example', SIGNUP_LIMIT: '1000' }, stdio: 'ignore' });
  for (let i = 0; i < 40; i++) { try { await fetch(API2 + '/api/ai/status'); break; } catch { /* starting */ } await sleep(500); }

  const tok = await login('manager@plenum.demo');
  const settings = (await (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json()).settings;
  await fetch(API + '/api/settings', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...settings, aiEnabled: true }) });

  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(API + '/api/ai/**', async (route) => {
    const r = route.request();
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PUT,DELETE' } });
    const res = await fetch(API2 + new URL(r.url()).pathname, { method: r.method(), headers: r.headers(), body: r.method() === 'GET' ? undefined : r.postData() });
    route.fulfill({ status: res.status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: await res.text() });
  });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message));
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', 'manager@plenum.demo'); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);

  // 1 button on Reports
  await p.goto(B + '/reports'); await p.waitForTimeout(3000);
  const sec = p.getByRole('region', { name: 'Analysis of this period' });
  console.log('1 panel:', await sec.count(), '| button:', await sec.getByRole('button', { name: 'Analyze with AI' }).count());
  const before = (await (await fetch(API2 + '/api/ai/status', { headers: H(tok) })).json()).used;

  // 2 run it: answer shown with the caveat
  await sec.getByRole('button', { name: 'Analyze with AI' }).click(); await p.waitForTimeout(2500);
  console.log('2 answer:', (await sec.getByText('Suggestion: review the low-margin jobs.').count()) > 0, '| caveat:', await sec.getByText(/check before acting on it/).count(), '| button now:', await sec.getByRole('button', { name: 'Analyze again' }).count());

  // 3 what was sent: totals against the previous period, the analysis task; untrusted-data framing kept
  const body = seen[seen.length - 1]; const msg = body.messages[0].content;
  console.log('3 sent:', /Report \d{4}-\d\d-\d\d to \d{4}-\d\d-\d\d \(90 days\)/.test(msg), /This period: work orders \d+/.test(msg), /Previous 90 days: work orders \d+/.test(msg), /Technicians: /.test(msg), /What stands out/.test(msg), '| effort:', body.output_config.effort, '| fallbacks:', body.fallbacks);
  console.log('4 counted:', (await (await fetch(API2 + '/api/ai/status', { headers: H(tok) })).json()).used - before);
  console.log('5 axe:', (await axe(p)).join(',') || 'clean');

  // 6 another period hides the old answer
  await p.getByRole('button', { name: '30 days', exact: true }).click(); await p.waitForTimeout(2500);
  console.log('6 new period:', await sec.getByText('Suggestion: review the low-margin jobs.').count(), '| button:', await sec.getByRole('button', { name: 'Analyze with AI' }).count());

  // 7 refused for techs and customers, and for bad periods
  const post = async (t, b2) => (await fetch(API2 + '/api/ai/report', { method: 'POST', headers: H(t), body: JSON.stringify(b2) })).status;
  const to = new Date().toISOString().slice(0, 10);
  console.log('7 tech:', await post(await login('tech@plenum.demo'), { from: '2026-01-01', to }), '| customer:', await post(await login('customer@plenum.demo'), { from: '2026-01-01', to }),
    '| bad dates:', await post(tok, { from: to, to: '2026-01-01' }), '| empty period:', await post(tok, { from: '2001-01-01', to: '2001-01-31' }));

  // 8 turned off → hidden again
  await fetch(API + '/api/settings', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...settings, aiEnabled: false }) });
  console.log('8 off:', await post(tok, { from: '2026-01-01', to }));

  await b.close(); api2.kill(); mock.close();
})();
