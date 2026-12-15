#!/usr/bin/env node
// Photographs reel.html thirty times a second with Playwright and stitches
// the frames and the sound effects into an MP4 with ffmpeg.
//
//   python3 tools/therapist-reel/sfx.py OUT/sfx.wav
//   node tools/therapist-reel/render.mjs OUT
//
// OUT/theraglee-therapist-reel.mp4 is the video; OUT/cover.png is the frame
// to use as the TikTok cover.
import { createRequire } from 'node:module';
// Playwright is preinstalled on the render machine; require() finds it where ESM import would not.
const { chromium } = createRequire(import.meta.url)('playwright');
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(process.argv[2] || 'reel-out');
const frames = resolve(out, 'frames');
mkdirSync(frames, { recursive: true });
const FPS = 30;

// The QR code, drawn by Python's qrcode as an SVG path.
const qr = execFileSync('python3', ['-I', '-c', `
import qrcode, qrcode.image.svg, io
img = qrcode.make("https://theraglee.com/for-therapists", image_factory=qrcode.image.svg.SvgPathImage, border=0, box_size=10)
b = io.BytesIO(); img.save(b); print(b.getvalue().decode())
`]).toString();

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(resolve(here, 'reel.html')).href);
await page.evaluate(() => document.fonts.ready);
await page.evaluate(svg => { document.getElementById('qr').innerHTML = svg; }, qr);
await page.waitForTimeout(500);

const duration = await page.evaluate(() => window.DURATION);
const total = Math.round(duration * FPS);
console.log(`rendering ${total} frames at ${FPS} fps`);
for (let i = 0; i < total; i++) {
  const t = i / FPS;
  await page.evaluate(t => window.seek(t), t);
  const file = resolve(frames, `f${String(i).padStart(4, '0')}.png`);
  if (!existsSync(file)) writeFileSync(file, await page.screenshot({ type: 'png' }));
  if (i % 150 === 0) console.log(`  ${i}/${total}`);
}
await browser.close();

// The cover: the "$0 until your first match" frame, fully drawn.
copyFileSync(resolve(frames, `f${String(Math.round(6.5 * FPS)).padStart(4, '0')}.png`), resolve(out, 'cover.png'));

const mp4 = resolve(out, 'theraglee-therapist-reel.mp4');
const sfx = resolve(out, 'sfx.wav');
const args = ['-y', '-framerate', String(FPS), '-i', resolve(frames, 'f%04d.png')];
if (existsSync(sfx)) args.push('-i', sfx);
args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS));
if (existsSync(sfx)) args.push('-c:a', 'aac', '-b:a', '160k', '-shortest');
args.push('-movflags', '+faststart', mp4);
execFileSync('ffmpeg', args, { stdio: 'inherit' });
console.log('wrote', mp4);
