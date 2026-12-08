// يركّب فيديو واحداً من لقطات capture.mjs ونصّ scripts.mjs:
//   node demo-videos/render.mjs <subject> [--preview t1,t2,…]
// 1080×1920، 30 صورة في الثانية، H.264 + AAC، موسيقى Gemini (حساب الأسعد) تخفت في الآخر.
// --preview يكتب صوراً ثابتة في تلك الثواني بلا فيديو (للمراجعة السريعة).
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { spawn } from 'node:child_process'
import { SCRIPTS } from './scripts.mjs'

const TOOLS = process.env.VIDEO_TOOLS
const FFMPEG = process.env.FFMPEG
if (!TOOLS || !FFMPEG) throw new Error('VIDEO_TOOLS and FFMPEG must be set')
const { chromium } = createRequire(join(TOOLS, 'package.json'))('playwright-core')

const key = process.argv[2]
const script = SCRIPTS[key]
if (!script) throw new Error(`subject? ${Object.keys(SCRIPTS).join(' | ')}`)
const previewArg = process.argv.indexOf('--preview')
const previewAt = previewArg > 0 ? process.argv[previewArg + 1].split(',').map(Number) : null

const root = resolve('demo-videos')
const shotsDir = join(root, 'shots', key)
const manifest = JSON.parse(readFileSync(join(shotsDir, 'manifest.json'), 'utf8'))
const image = (name) => {
  if (name.startsWith('model:')) return pathToFileURL(resolve('content', 'modeles', name.slice(6))).href
  for (const p of [join(root, 'assets', 'images', `${name}.webp`), resolve('content', 'publicite', `${name}.webp`)]) if (existsSync(p)) return pathToFileURL(p).href
  throw new Error(`image? ${name}`)
}
const config = {
  base: pathToFileURL(shotsDir).href,
  shots: manifest.shots,
  scenes: script.scenes.map((s) => (s.type === 'hook' ? { ...s, image: image(s.image) } : s)),
  benefits: script.benefits,
  outro: script.outro,
}
for (const s of config.scenes) if (s.type === 'phone' && !manifest.shots[s.shot]) throw new Error(`shot missing: ${s.shot}`)

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] })
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 })
await page.addInitScript((c) => { window.__CONFIG = c }, config)
// الخطوط من Google Fonts: مرّات تطوّل أكثر من 30 ثانية (07/12/2026)
await page.goto(pathToFileURL(join(root, 'stage.html')).href, { timeout: 180000 })
await page.waitForFunction(() => window.__ready)
await page.evaluate(() => window.__ready)
const duration = await page.evaluate(() => window.__DURATION)

const outDir = join(root, 'out')
mkdirSync(outDir, { recursive: true })

if (previewAt) {
  for (const t of previewAt) {
    await page.evaluate((t) => window.renderAt(t), t)
    await page.screenshot({ path: join(outDir, `${key}-t${t}.jpg`), type: 'jpeg', quality: 80 })
  }
  await browser.close()
  console.log(`preview → ${outDir} (duration ${duration.toFixed(1)} s)`)
  process.exit(0)
}

const FPS = 30
const frames = Math.round(duration * FPS)
const music = join(root, 'assets', 'music', script.music.file)
const out = join(outDir, `${key}.mp4`)
const fadeOut = Math.max(0, duration - 2.2)
const ff = spawn(FFMPEG, [
  '-y', '-hide_banner', '-loglevel', 'error',
  '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
  '-ss', String(script.music.from), '-i', music,
  '-filter_complex', `[0:v]scale=in_range=pc:out_range=tv,format=yuv420p[v];[1:a]atrim=0:${duration.toFixed(2)},afade=t=in:st=0:d=0.6,afade=t=out:st=${fadeOut.toFixed(2)}:d=2.2,volume=0.9[a]`,
  '-map', '[v]', '-map', '[a]',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-r', String(FPS),
  '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out,
], { stdio: ['pipe', 'inherit', 'inherit'] })

const started = Date.now()
for (let i = 0; i < frames; i++) {
  await page.evaluate((t) => window.renderAt(t), i / FPS)
  const buf = await page.screenshot({ type: 'jpeg', quality: 92 })
  if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r))
  if (i % 150 === 0) console.log(`${key}: ${i}/${frames} (${Math.round((Date.now() - started) / 1000)} s)`)
}
ff.stdin.end()
await new Promise((r, j) => ff.on('close', (code) => (code === 0 ? r() : j(new Error(`ffmpeg ${code}`)))))
await browser.close()
console.log(`→ ${out} · ${duration.toFixed(1)} s · ${Math.round((Date.now() - started) / 1000)} s to render`)
