// Uso: node render.mjs [fps] [saida.mp4]   |   node render.mjs preview  (salva alguns PNGs)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const mode = process.argv[2] || '30';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto('file://' + path.join(dir, 'loop.html') + '?render');
const T = await page.evaluate(() => window.LOOP_T);

const grab = (t) => page.evaluate((t) => {
  window.renderFrame(t);
  return document.getElementById('c').toDataURL('image/png').split(',')[1];
}, t);

if (mode === 'preview') {
  const fs = await import('node:fs');
  for (const t of [0, 1.7, 4.65, 7.6, 9.8]) {
    fs.writeFileSync(path.join(dir, `preview_${t}.png`), Buffer.from(await grab(t), 'base64'));
  }
} else {
  const fps = Number(mode);
  const out = process.argv[3] || path.join(dir, 'live_loop.mp4');
  const ff = spawn('ffmpeg', ['-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-pix_fmt', 'yuv420p', '-tune', 'film',
    '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const n = Math.round(T * fps);
  for (let i = 0; i < n; i++) {
    const buf = Buffer.from(await grab(i / fps), 'base64');
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 60 === 0) console.error(`quadro ${i}/${n}`);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
}
await browser.close();
