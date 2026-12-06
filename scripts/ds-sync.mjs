#!/usr/bin/env node
/**
 * التصميم الجديد (06/12/2026، صاحب المشروع: «الصفحات اللي صمّمتها استعملها كيما هي، وزيد كان الحاجات الناقصة»).
 * المرجع: مستودع التصميم `allabina-desing` (صفحات HTML ثابتة). هذا السكريبت ينقل منه، كيما هو:
 *
 *   - ملفّات الـCSS ← styles/ds/<اسم>.css، بنفس القواعد والترتيب. التبديلات الوحيدة:
 *       · كلّ قاعدة محصورة في `:where(.ds)` (style.css) ولّا `:where(.ds-c-<اسم>)` (ملفّ صفحة)، باش ما تمسّش
 *         الصفحات اللي ما تبدّلتش والفضاءات. `:where()` ما يزيدش في الأولوية: ترتيب القواعد بيناتها يقعد كيف التصميم.
 *       · `:root` / `html` / `body` وحدهم ← جذر التصميم. `html.x` و`body.x` (أقفال التمرير) تقعد على html/body.
 *         الأقسام اللي يحطّها main.js على html (`js`، `anim-ready`…) تقعد قبل الجذر.
 *       · أسماء الـ@keyframes تولّي `ds-…` (باش ما تتلاقاش مع متاع الموقع).
 *       · «Readex Pro» و«IBM Plex Sans Arabic» ← متغيّرات next/font (الخطوط تتحمّل من موقعنا، لا من Google).
 *   - الصور والأيقونات ثلاثية الأبعاد اللي تستعملهم الصفحات ← public/ds/… (نفس الأسماء).
 *   - شريحة الأيقونات (svg.sprite في كلّ صفحة) ← components/ds/sprite.generated.ts.
 *
 * التشغيل: `node scripts/ds-sync.mjs [مسار_التصميم]` (الافتراضي: DS_DIR ولّا ../../allabina-desing من هنا).
 * المستودع هذاك يتقرا برك: ما نكتبو فيه شيء (عندو hooks تبعث وحدها لـGitHub).
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import postcss from 'postcss'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DS = path.resolve(process.argv[2] || process.env.DS_DIR || path.join(ROOT, '..', '..', 'allabina-desing'))
if (!fs.existsSync(path.join(DS, 'style.css'))) {
  console.error(`ما لقيتش التصميم في ${DS}`)
  process.exit(1)
}
let commit = 'unknown'
try {
  commit = execFileSync('git', ['-C', DS, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim()
} catch {}

/** الأقسام اللي يحطّها التصميم على <html> ولّا <body> (main.js وسكريبتات الصفحات) */
const ROOT_STATE = ['js', 'anim-ready', 'is-embed', 'sheet-on', 'ch-lock', 'ch-locked', 'gv-lock', 'md-lock', 'pk-lock', 'no-scroll', 'pv-dock-on']
/** قواعد في ملفّ صفحة تمسّ الرأس ولّا الأسفل (برّا جذر الصفحة) */
const CHROME = /\.(site-header|site-footer|mobile-menu|nav-[a-z-]+|to-top|mm-[a-z-]+|sheet[a-z-]*)\b/

const cssFiles = fs.readdirSync(DS).filter((f) => f.endsWith('.css')).sort()

// أسماء كلّ الـkeyframes في كلّ الملفّات
const frames = new Set()
for (const f of cssFiles) {
  for (const m of fs.readFileSync(path.join(DS, f), 'utf8').matchAll(/@keyframes\s+([\w-]+)/g)) frames.add(m[1])
}
const frameRe = frames.size ? new RegExp(`(^|[\\s,])(${[...frames].sort((a, b) => b.length - a.length).join('|')})(?=$|[\\s,;])`, 'g') : null

/** يقصّ المحدِّد على المستوى الأعلى (المسافة و>، + و~) — بلا ما يقصّ داخل () ولّا [] */
function compounds(sel) {
  const out = []
  let cur = ''
  let depth = 0
  for (let i = 0; i < sel.length; i++) {
    const c = sel[i]
    if (c === '(' || c === '[') depth++
    if (c === ')' || c === ']') depth--
    if (depth === 0 && /[\s>+~]/.test(c)) {
      if (cur) out.push(cur)
      cur = ''
      // المركِّب نفسه يتحفظ كقطعة
      let comb = c
      while (i + 1 < sel.length && /[\s>+~]/.test(sel[i + 1])) comb += sel[++i]
      out.push(comb.trim() || ' ')
      continue
    }
    cur += c
  }
  if (cur) out.push(cur)
  return out
}

const stateRe = new RegExp(`^(html|body|:root)?((\\.(${ROOT_STATE.join('|')}))*)$`)
function isRootish(compound) {
  const m = compound.match(stateRe)
  return !!m && (m[1] || m[2])
}

/** يحصر محدِّداً واحداً في الجذر `scope` */
function scopeSelector(sel, scope, chromeScope) {
  sel = sel.trim()
  const parts = compounds(sel)
  // القطع الأولى «الجذرية» (html، body، :root، ولّا أقسام الحالة)
  let k = 0
  const lead = []
  while (k < parts.length) {
    const p = parts[k]
    if (p === ' ' || p === '>') {
      k++
      continue
    }
    if (isRootish(p)) {
      lead.push(p)
      k++
      continue
    }
    break
  }
  const rest = parts.slice(k).join('').replace(/^\s*>\s*/, '')
  const useScope = chromeScope && CHROME.test(sel) ? chromeScope : scope
  // قطع الحالة تقعد (html.ch-lock، .anim-ready…)؛ html/body/:root وحدهم يولّيو الجذر
  const kept = lead.filter((p) => !/^(html|body|:root)$/.test(p))
  if (!rest) {
    // القاعدة كلّها على html/body: قفل تمرير (html.ch-lock، body.no-scroll) ← تقعد كيما هي؛
    // html/body/:root وحدهم في الآخر (`.is-embed body`) ← الجذر
    const last = lead[lead.length - 1] || ''
    if (/^(html|body|:root)$/.test(last) || !lead.length) return [...kept, useScope].join(' ')
    return lead.join(' ')
  }
  if (rest === '*' || rest.startsWith('*::') || rest.startsWith('*:')) {
    // `*` يشمل الجذر نفسه
    return [...kept, `${useScope}${rest.slice(1)}, ${[...kept, useScope].join(' ')} ${rest}`].join(' ')
  }
  return [...kept, useScope, rest].join(' ')
}

function transformCss(source, file) {
  const base = file.replace(/\.css$/, '')
  const shared = base === 'style'
  const scope = shared ? ':where(.ds)' : `:where(.ds-c-${base})`
  const chromeScope = shared ? null : `:where(body:has(.ds-c-${base}) .ds)`
  const root = postcss.parse(source)
  root.walkRules((rule) => {
    if (rule.parent && rule.parent.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return
    rule.selectors = rule.selectors.map((s) => scopeSelector(s, scope, chromeScope))
    // `body { overflow-x: hidden }` على الجذر: `clip` يقصّ نفس الشيء بلا ما يولّي الجذر حاوية تمرير (sticky يقعد يخدم)
    if (rule.selectors.includes(scope)) {
      rule.walkDecls('overflow-x', (d) => {
        if (d.value === 'hidden') d.value = 'clip'
      })
    }
  })
  root.walkAtRules(/keyframes$/, (at) => {
    if (frames.has(at.params.trim())) at.params = `ds-${at.params.trim()}`
  })
  root.walkDecls((d) => {
    if (frameRe && /^(animation|animation-name)$/.test(d.prop)) d.value = d.value.replace(frameRe, (_, pre, name) => `${pre}ds-${name}`)
    if (/font/.test(d.prop) || d.prop.startsWith('--font')) {
      d.value = d.value.replace(/"Readex Pro"|'Readex Pro'/g, 'var(--font-readex)').replace(/"IBM Plex Sans Arabic"|'IBM Plex Sans Arabic'/g, 'var(--font-plex)')
    }
  })
  return root.toString()
}

const outCss = path.join(ROOT, 'styles', 'ds')
fs.mkdirSync(outCss, { recursive: true })
for (const f of cssFiles) {
  const css = transformCss(fs.readFileSync(path.join(DS, f), 'utf8'), f)
  const head = `/* منقول كيما هو من التصميم allabina-desing@${commit} (${f}) بـscripts/ds-sync.mjs — ما تبدّلش هنا: بدّل في التصميم وعاود السكريبت */\n`
  fs.writeFileSync(path.join(outCss, f), head + css)
}

// ---------- الصور والأيقونات اللي تستعملهم الصفحات ----------
const textFiles = fs.readdirSync(DS).filter((f) => /\.(html|css|js)$/.test(f))
const refs = new Set()
for (const f of textFiles) {
  const s = fs.readFileSync(path.join(DS, f), 'utf8')
  for (const m of s.matchAll(/(?:^|["'(\s,])((?:images|icons)\/[\w./-]+\.(?:webp|avif|png|jpe?g|svg|gif))/g)) refs.add(m[1])
}
let copied = 0
let bytes = 0
for (const r of [...refs].sort()) {
  const src = path.join(DS, r)
  if (!fs.existsSync(src)) continue
  const dst = path.join(ROOT, 'public', 'ds', r)
  fs.mkdirSync(path.dirname(dst), { recursive: true })
  fs.copyFileSync(src, dst)
  copied++
  bytes += fs.statSync(src).size
}

// ---------- شريحة الأيقونات: صفحة الاستقبال، وكلّ رمز ناقص من الصفحات الأخرى ----------
const pages = fs.readdirSync(DS).filter((f) => f.endsWith('.html'))
let inner = ''
// من أوّل <svg class="sprite"> لين الغلق متاعو (فيها svg داخلها ساعات)
{
  const s = fs.readFileSync(path.join(DS, 'index.html'), 'utf8')
  const a = s.indexOf('<svg class="sprite"')
  const open = s.indexOf('>', a) + 1
  // نلقاو الغلق المتوازن
  let depth = 1
  let i = open
  const re = /<svg\b|<\/svg>/g
  re.lastIndex = open
  let m
  while ((m = re.exec(s))) {
    depth += m[0] === '</svg>' ? -1 : 1
    if (depth === 0) {
      i = m.index
      break
    }
  }
  inner = s.slice(open, i)
}
const have = new Set([...inner.matchAll(/<symbol id="([^"]+)"/g)].map((m) => m[1]))
const extra = []
for (const p of pages) {
  const s = fs.readFileSync(path.join(DS, p), 'utf8')
  for (const m of s.matchAll(/<symbol id="([^"]+)"[\s\S]*?<\/symbol>/g)) {
    if (!have.has(m[1])) {
      have.add(m[1])
      extra.push(m[0])
    }
  }
}
const sprite = (inner + extra.join('\n'))
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/\n\s+/g, '\n')
  .trim()
const spriteFile = path.join(ROOT, 'components', 'ds', 'sprite.generated.ts')
fs.mkdirSync(path.dirname(spriteFile), { recursive: true })
fs.writeFileSync(
  spriteFile,
  `// منقول كيما هو من التصميم allabina-desing@${commit} بـscripts/ds-sync.mjs — ما تبدّلش هنا\n` +
    `/** ما في داخل <svg class="sprite"> (الرموز i-… والـpattern/gradient اللي تستعملهم الصفحات) */\n` +
    `export const DS_SPRITE = ${JSON.stringify(sprite)}\n` +
    `export const DS_COMMIT = ${JSON.stringify(commit)}\n`,
)

console.log(`التصميم ${commit}: ${cssFiles.length} ملفّ CSS ← styles/ds، ${copied} صورة/أيقونة (${(bytes / 1048576).toFixed(1)} MB) ← public/ds، ${have.size} رمز في الشريحة`)
