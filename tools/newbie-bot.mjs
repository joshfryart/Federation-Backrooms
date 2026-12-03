#!/usr/bin/env node
// Newbie bot daemon: one real game in headless Chromium, driven over HTTP by an agent that sees ONLY what a human sees (screenshot + visible text).
//   node tools/newbie-bot.mjs --port 9101 --out results/newbie/<id> [--seed N] [--ship i] [--role billet] [--mission m] [--pace first|standard|crunch] [--w 800 --h 450]
// GET  /state                       -> { shot, text, phase }            (screenshot path + visible text; no internals)
// POST /act {hold:[codes],ms,look:[dx,dy],click:'left'|'right'|[x,y],press:[codes],wait:ms,note:"why"} -> same as /state, after the action
// GET  /end                         -> final metrics JSON (also written to <out>/final.json) and shuts down
// Every call is logged to <out>/log.jsonl together with hidden metrics (phase, deck, hp, duty counts, coach step) for the report.
import { createServer } from 'node:http'; import { mkdirSync, appendFileSync, writeFileSync } from 'node:fs'; import { join, resolve } from 'node:path';
import { startServer } from './bot-lib.mjs'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');   // own launch: navigator.webdriver must be false (the game switches the coach + briefing off for automation)
const A = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, r) => x.startsWith('--') ? [...a, [x.slice(2), r[i + 1]]] : a, []));
const out = resolve(A.out || 'results/newbie/run'), port = +(A.port || 9101), W = +(A.w || 1024), H = +(A.h || 576); mkdirSync(out, { recursive: true });
const { server: gs, port: gport } = await startServer(0), browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-blink-features=AutomationControlled'] });
const page = await browser.newPage({ viewport: { width: W, height: H } }); page.setDefaultTimeout(120000);
const errs = []; page.on('pageerror', e => errs.push(e.message.slice(0, 200)));
const q = new URLSearchParams({ pace: A.pace || 'first' }); if (A.role) { q.set('role', A.role); q.set('billet', A.role); } if (A.mission) q.set('mission', A.mission);
await page.addInitScript((s) => { if (s) { let a = s >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; } }, A.seed ? +A.seed : 0);
await page.goto(`http://localhost:${gport}/index.html?${q}`);
await page.waitForFunction(() => !document.getElementById('begin').disabled, null, { timeout: 240000 });
if (A.ship != null) await page.evaluate((s) => { Object.defineProperty(__game.G, 'forceShip', { get: () => s, configurable: true }); }, +A.ship);
let manual = false;
const adv = async (sec) => { if (!manual) { await page.waitForTimeout(Math.min(sec * 1000, 15000)); return; } await page.evaluate((sec) => { const g = __game; window.__t = window.__t || 0; const dt = sec > 10 ? 1 / 12 : 1 / 30; for (let i = 0, k = Math.round(sec / dt); i < k; i++) { window.__t += dt; g.advance(dt, window.__t); g.G.menus?.frame?.(dt); g.G.pad?.tick?.(dt); g.G.jobgame?.tick?.(dt); } }, sec); };   // game seconds: the software GL here draws ~1 fps, so once the shift starts the world runs on the test clock (30 steps per game second) and is drawn only for the screenshot
async function goManual() { if (manual) return; const ph = await page.evaluate(() => __game.G.phase); if (ph === 'play') { await page.evaluate(() => { __game.G.manual = true; window.__t = 0; }); manual = true; } }
let n = 0; const t0 = Date.now(), held = new Set();
const meta = () => page.evaluate(() => { const g = window.__game, G = g?.G, D = G?.duty; return { phase: G?.phase, deck: G?.deck, hp: Math.round(G?.hp ?? -1), coach: G?.coach?.step, duty: D && { t: Math.round(D.t), debt: Math.round(D.debt), score: D.score, stats: D.stats, due: D.loops.filter(l => l.state === 'due').length, tasksDone: D.tasks.filter(t => t.state === 'done').length, tasks: D.tasks.length }, pos: g && [Math.round(g.P.x), Math.round(g.P.z)], yaw: g && +g.P.yaw.toFixed(2) }; }).catch(() => ({}));
const text = () => page.evaluate(() => document.body.innerText.replace(/\n{2,}/g, '\n').slice(0, 1800)).catch(() => '');
async function snap(label) { if (manual) await page.evaluate(() => { __game.renderOnce(); }).catch(() => { }); const f = join(out, `s${String(++n).padStart(4, '0')}.png`); await page.screenshot({ path: f }); return f; }
async function state(extra = {}) { const shot = await snap(), t = await text(), m = await meta(); appendFileSync(join(out, 'log.jsonl'), JSON.stringify({ n, wall: Math.round((Date.now() - t0) / 1000), ...extra, meta: m, text: t.slice(0, 400), shot }) + '\n'); return { shot, phase: m.phase === 'play' ? 'playing' : m.phase };   /* text is logged only: hidden DOM text would leak what a human can't see */ }
async function act(a) {
  if (a.click) {   // click a visible button/element by its text, or a left/right mouse button in the world, or [x,y]
    if (typeof a.click === 'string' && !['left', 'right'].includes(a.click)) {   // a visible button by its label: DOM click first (works when a sticky plate / overlap would block a pointer click), then a real click, then Enter on the briefing
      const hit = await page.evaluate((re) => { const rx = new RegExp(re, 'i'); const el = [...document.querySelectorAll('button,.btn,[role=button],a,.act,.o,[data-do]')].find(e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 4 && r.height > 4 && cs.visibility !== 'hidden' && cs.display !== 'none' && !e.disabled && rx.test(e.innerText || e.textContent || ''); }); if (el) { el.click(); return true; } return false; }, a.click).catch(() => false);
      if (!hit) await page.getByText(new RegExp(a.click, 'i')).first().click({ timeout: 4000 }).catch(() => { });
      if (/begin watch/i.test(a.click)) { await page.waitForTimeout(500); if (await page.evaluate(() => __game.G.phase) === 'briefing') await page.keyboard.press('Enter'); }
    }
    else if (Array.isArray(a.click)) await page.mouse.click(a.click[0], a.click[1]);
    else await page.mouse.click(W / 2, H / 2, { button: a.click });
  }
  if (a.scroll) await page.evaluate((d) => { const el = [...document.querySelectorAll('.card,.bdc,#bd-panel .pb,.screen')].find(e => e.scrollHeight > e.clientHeight + 4 && e.getBoundingClientRect().width > 50); if (el) el.scrollTop += d; }, +a.scroll || 300);
  for (const k of a.press || []) await page.keyboard.press(k);
  if (a.look) await page.evaluate(([dx, dy]) => { for (let i = 0; i < 6; i++) window.dispatchEvent(new MouseEvent('mousemove', { movementX: dx / 6, movementY: dy / 6 })); }, a.look);
  if (a.hold?.length) { for (const k of a.hold) { await page.keyboard.down(k); held.add(k); } await adv(Math.min(+a.ms || 1000, 8000) / 1000); for (const k of a.hold) { await page.keyboard.up(k); held.delete(k); } }
  if (a.wait) await adv(Math.min(+a.wait, 300000) / 1000);
  await goManual();
}
const srv = createServer(async (req, res) => {
  const send = (o) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  try {
    if (req.url === '/end') { const m = await meta(), fin = { ...m, wallSec: Math.round((Date.now() - t0) / 1000), actions: n, errs: errs.slice(0, 5) }; writeFileSync(join(out, 'final.json'), JSON.stringify(fin)); send(fin); setTimeout(async () => { await browser.close(); gs.close(); srv.close(); process.exit(0); }, 200); return; }
    if (req.method === 'POST') { let b = ''; for await (const c of req) b += c; const a = JSON.parse(b || '{}'); await act(a); return send(await state({ act: a })); }
    send(await state());
  } catch (e) { send({ error: String(e.message).slice(0, 200) }); }
}).listen(port, () => console.log(`ready http://127.0.0.1:${port} out=${out}`));
