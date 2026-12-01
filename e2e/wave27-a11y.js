// WCAG 2.1 AA audit (axe-core) of the main pages for each role, light and dark theme, plus 1.4.10 reflow at 320 px.
// Prints violations by rule; expected output is "no violations" and "reflow ok".
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000';
const os = require('os'); const path = require('path');
const PAGES = {
  'manager@plenum.demo': ['/', '/dispatch', '/map', '/work-orders', '/work-orders/view?id=43018', '/work-orders/view?id=42990', '/quotes', '/quotes/new', '/invoices', '/purchasing', '/exports', '/contracts', '/projects', '/projects?id=1', '/issues', '/issues?id=1', '/orgs', '/people', '/buildings', '/equipment', '/equipment?id=506', '/maintenance', '/procedures', '/pricebook', '/search', '/knowledge', '/reports', '/settings', '/admin', '/help', '/people?id=40'],
  'tech@plenum.demo': ['/my', '/work-orders/view?id=43018', '/issues?new=1&wo=43018'],
  'customer@plenum.demo': ['/portal'],
};
(async () => {
  const b = await chromium.launch(); const all = {};
  for (const theme of ['light', 'dark']) for (const [email, pages] of Object.entries(PAGES)) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: theme });
    await ctx.route('https://tile.openstreetmap.org/**', (r) => r.fulfill({ status: 204, body: '' }));
    const p = await ctx.newPage();
    await p.goto(B + '/login'); await p.waitForTimeout(1000); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
    for (const path of pages) {
      await p.goto(B + path); await p.waitForTimeout(1500);
      await p.addScriptTag({ content: AXE });
      const r = await p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.map((n) => n.target.join(' ') + ' :: ' + (n.failureSummary || '').split('\n').slice(1, 2).join('')) })));
      for (const v of r) { const k = v.id; all[k] ??= { impact: v.impact, help: v.help, pages: {} }; all[k].pages[`${theme} ${path}`] = v.nodes.slice(0, 4); }
    }
    await ctx.close();
  }
  fs.writeFileSync(path.join(process.env.SHOTS || os.tmpdir(), 'a11y.json'), JSON.stringify(all, null, 1));
  for (const [k, v] of Object.entries(all)) console.log(`${k} (${v.impact}) — ${v.help}: ${Object.keys(v.pages).length} page(s), ${Object.values(v.pages).reduce((t, n) => t + n.length, 0)} node(s)`);
  if (!Object.keys(all).length) console.log('no violations');
  // Reflow: no sideways scrolling at 320 CSS px.
  const REFLOW = { 'tech@plenum.demo': ['/my', '/work-orders/view?id=43018', '/issues', '/help'], 'manager@plenum.demo': ['/', '/dispatch', '/projects?id=1', '/map', '/exports', '/settings', '/work-orders', '/invoices'], 'customer@plenum.demo': ['/portal'] };
  const bad = [];
  for (const [email, pages] of Object.entries(REFLOW)) {
    const ctx = await b.newContext({ viewport: { width: 320, height: 640 } });
    await ctx.route('https://tile.openstreetmap.org/**', (r) => r.fulfill({ status: 204, body: '' }));
    const p = await ctx.newPage();
    await p.goto(B + '/login'); await p.waitForTimeout(1000); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
    for (const pg of pages) { await p.goto(B + pg); await p.waitForTimeout(1200); const w = await p.evaluate(() => document.documentElement.scrollWidth); if (w > 321) bad.push(`${pg} (${w}px)`); }
    await ctx.close();
  }
  console.log(bad.length ? 'reflow overflow: ' + bad.join(', ') : 'reflow ok');
  await b.close();
})();
