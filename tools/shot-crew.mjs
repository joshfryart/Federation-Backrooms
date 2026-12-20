// Crew lineup screenshots (viewer-crew.html) in headless Chromium: node tools/shot-crew.mjs [outdir]   (CI uploads them as the crew-shots artifact)
import http from 'node:http'; import { readFile, mkdir } from 'node:fs/promises'; import { join, extname, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), OUT = process.argv[2] || join(ROOT, 'shots');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm', '.bin': 'application/octet-stream', '.css': 'text/css' };
const srv = http.createServer(async (req, res) => { try { const p = join(ROOT, decodeURIComponent(req.url.split('?')[0])); if (!p.startsWith(ROOT)) throw 0; const b = await readFile(p); res.writeHead(200, { 'content-type': MIME[extname(p)] || 'application/octet-stream' }); res.end(b); } catch (e) { res.writeHead(404); res.end(); } });
await new Promise(ok => srv.listen(0, ok)); const port = srv.address().port; await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : { channel: 'chromium' }), args: ['--use-gl=swiftshader', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const SHOTS = [['lineup-waist', 'frame=waist&n=4', 1600, 900], ['lineup-face', 'frame=face&n=2', 1400, 900], ['lineup-full', 'frame=full&n=4', 1600, 900], ['lineup-waist-seed3', 'frame=waist&n=4&seed=3', 1600, 900], ['face-nomorph', 'frame=face&n=2&morph=0', 1400, 900], ['face-noink', 'frame=face&n=2&ink=0', 1400, 900], ['face-classic', 'frame=face&n=2&look=0', 1400, 900], ['face-dbg', 'frame=face&n=2&dbg=1&post=0', 1400, 900]];
let bad = 0;
for (const [name, qs, w, h] of SHOTS) for (let attempt = 0; attempt < 2; attempt++) {   // one retry when SwiftShader loses the WebGL context (a blank shot)
  const p = await browser.newPage({ viewport: { width: w, height: h } }); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text().slice(0, 300)); });
  try { await p.goto(`http://localhost:${port}/viewer-crew.html?${qs}`); await p.waitForFunction(() => window.__ready, null, { timeout: 180000 }); await p.screenshot({ path: join(OUT, name + '.png') }); console.log('shot', name, errs.length ? 'errors: ' + errs.join('; ') : ''); }
  catch (e) { bad++; console.log('FAIL', name, String(e.message).split('\n')[0], errs.join('; ')); }
  await p.close();
  if (!errs.some(e => /CONTEXT_LOST/.test(e))) break;
}
await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
