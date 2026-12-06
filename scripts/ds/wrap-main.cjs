// أداة نقل main.js متاع التصميم (06/12/2026) — الخطوة 2: تقسيم الصفحة/الورقة/«كيفاش يعمل»، وتحويل المسارات *.html لمسارات الموقع.
// node scripts/ds/wrap-main.cjs <out.js> <lib/ds/runtime.ts> <commit>. نفس التنبيه: runtime.ts فيه تبديلات باليد بعد التوليد.
const fs = require('fs')
const [, , src, dst, commit] = process.argv
let s = fs.readFileSync(src, 'utf8')

function rep(a, b) {
  const n = s.split(a).length - 1
  if (n !== 1) throw new Error(`expected once (${n}): ${a.slice(0, 80)}`)
  s = s.replace(a, b)
}

// ---- part 1: page + chrome (one run per page) ----
const p1start = s.indexOf('(() => {')
const sheetStart = s.indexOf('/* ---------- the sheet')
const hwStart = s.indexOf('/* ---------- homepage «كيفاش يعمل البرنامج؟»')
let part1 = s.slice(p1start, sheetStart)
let sheet = s.slice(sheetStart, hwStart)
let hw = s.slice(hwStart)

// part 1: unwrap the IIFE
part1 = part1.replace(/^\(\(\) => \{\n/, '').replace(/\}\)\(\);\s*$/, '')
// scroll restoration: Next and BackArrow already open every page at the top
part1 = part1.replace(
  /  \/\* ---------- always open at the top[\s\S]*?window\.addEventListener\('pageshow'[^\n]*\n/,
  '  /* «always open at the top»: Next (and BackArrow) already do it on every page change */\n',
)
// header parts only where the design header is on the page
part1 = part1.replace("const header = $('.site-header');", "const header = $('.site-header');\n  if (!header) return cleanup;")
part1 = part1.replace("toTop.classList.toggle('is-visible', sy > 700);", "if (toTop) toTop.classList.toggle('is-visible', sy > 700);")
part1 = part1.replace(
  "toTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }), L());",
  "if (toTop) toTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }), L());",
)
// menu labels from the button (Arabic or French)
part1 = part1.replace(
  "toggle.setAttribute('aria-label', open ? 'سكّر القائمة' : 'حلّ القائمة');",
  "toggle.setAttribute('aria-label', open ? toggle.dataset.closeLabel : toggle.dataset.openLabel);",
)
part1 = part1.replace("label.textContent = 'تنسخ';", "label.textContent = btn.dataset.done || 'تنسخ';")
// «load» has passed already after a page change in the app
part1 = part1.replace("window.addEventListener('load', () => T.timeout(preloadNext, 600), L());", 'onLoad(() => T.timeout(preloadNext, 600));')
part1 = part1.replace("window.addEventListener('load', fitAll, L());", 'onLoad(fitAll);')
part1 = part1.replace('document.fonts.ready.then(build);', 'document.fonts.ready.then(() => alive && build());')
part1 = part1.replace('document.fonts.ready.then(fitAll);', 'document.fonts.ready.then(() => alive && fitAll());')
// leaving the page: close what is open (the header stays on screen between pages)
part1 = part1.replace(
  "  menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); }, L());",
  "  menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); }, L());\n  closers.push(() => { if (menu.classList.contains('is-open')) setMenu(false); setDD(false); });",
)

// ---- the sheet: installed once ----
sheet = sheet.replace(/^\/\* ---------- the sheet[\s\S]*?\*\/\n\(\(\) => \{\n/, '')
sheet = sheet.replace(/\}\)\(\);\s*$/, '')
const sheetHead = s.slice(sheetStart, s.indexOf('(() => {', sheetStart))
// the paths of this site instead of the design's *.html
rep_in_sheet(
  "const SIDE = /(?:^|\\/)(partenaires|partenaire|choix|realisations|publicite|brique-par-brique|presentation|etapes)\\.html$/;",
  'const SIDE = /^\\/(?:ar|fr)\\/(?:partenaires(?:\\/[^/]+)?|choix(?:\\/[^/]+)?|realisations(?:\\/[^/]+)?|publicite|brique-par-brique|presentation|etapes)\\/?$/;',
)
rep_in_sheet(
  "const FLOW = /(?:^|\\/)(simulateur|devis|commencer|choix|brique-par-brique)\\.html$/;",
  'const FLOW = /^\\/(?:ar|fr)\\/(?:simulateur|commencer|choix|brique-par-brique)(?:\\/|$)/;',
)
rep_in_sheet(
  "const TOP = /(?:^|\\/)(index|commencer|simulateur|devis)\\.html$/; // inside the sheet, these leave it",
  'const TOP = /^\\/(?:ar|fr)(?:\\/(?:commencer|simulateur)(?:\\/.*)?)?\\/?$/; // inside the sheet, these leave it',
)
rep_in_sheet(
  "const embedded = params.get('embed') === '1' && window.parent !== window;",
  "const embedded = window.parent !== window && (params.get('embed') === '1' || root.classList.contains('is-embed'));",
)
rep_in_sheet(
  "const cleanTitle = (t) => (t || '').replace(/\\s*—\\s*اللّبنة للبناء والإعمار\\s*$/, '').trim();",
  "const cleanTitle = (t) => (t || '').replace(/\\s*—\\s*[^—]+$/, '').trim();",
)
// texts of the sheet in the page's language
for (const [ar, key] of [
  ['aria-label="رجوع"', 'aria-label="${W.back}"'],
  ['<span>افتحها وحدها</span>', '<span>${W.full}</span>'],
  ['aria-label="سكّر" data-sheet-x', 'aria-label="${W.close}" data-sheet-x'],
  ['خدمتك محفوظة وراء الورقة: سكّرها وكمّل من وين وقفت.', '${W.keep}'],
  ['<small>نحلّو الصفحة…</small>', '<small>${W.loading}</small>'],
]) rep_in_sheet(ar, key)
rep_in_sheet("(frame ? 'تتفرّج بلا ما تخرج' : '')", "(frame ? W.peek : '')")
rep_in_sheet("f.title = 'صفحة داخل الورقة';", 'f.title = W.frame;')
// the sheet goes inside the design root so its styles apply
rep_in_sheet('document.body.appendChild(el);', "(document.querySelector('.ds-sheet-host') || document.body).appendChild(el);")
// Next's own history state stays under ours
rep_in_sheet("history.pushState({ albSheet: 1 }, '');", "history.pushState({ ...(history.state || {}), albSheet: 1 }, '');")
rep_in_sheet("if (history.state && history.state.albSheet) history.replaceState(null, '');", "if (history.state && history.state.albSheet) { const { albSheet, ...rest } = history.state; history.replaceState(rest, ''); }")
// open before Next's <Link> takes the click (capture), and stop it there
rep_in_sheet(
  "    if (inSheet) api.push({ url: url.href }); else api.open({ url: url.href }, a);\n  }, L());",
  "    e.stopPropagation();\n    if (inSheet) api.push({ url: url.href }); else api.open({ url: url.href }, a);\n  }, L(true));",
)

function rep_in_sheet(a, b) {
  const n = sheet.split(a).length - 1
  if (n !== 1) throw new Error(`sheet: expected once (${n}): ${a.slice(0, 90)}`)
  sheet = sheet.replace(a, b)
}

// ---- «كيفاش يعمل البرنامج؟» ----
hw = hw.replace(/^\/\* ---------- homepage[\s\S]*?\*\/\n\(\(\) => \{\n/, '')
hw = hw.replace(/\}\)\(\);\s*$/, '')
hw = hw.replace("  if (!hw) return;\n", '  if (hw) {\n')
hw = hw.replace("  if (!('IntersectionObserver' in window)) { show(0); return; }", "  if (!('IntersectionObserver' in window)) { show(0); } else {")
hw = hw.replace('document.fonts?.ready.then(place);', 'document.fonts?.ready.then(() => alive && place());')
hw = hw.trimEnd() + '\n  }\n  }\n'
const hwHead = s.slice(hwStart, s.indexOf('(() => {', hwStart))

const indent = (t) => t.replace(/^(?=.)/gm, '  ')

const file = `// @ts-nocheck — منقول من التصميم كيما هو (JavaScript)، الأنواع ما تزيد شيء هنا
/* eslint-disable */
/**
 * حركات التصميم الجديد (06/12/2026): main.js من مستودع التصميم allabina-desing@${commit}، سطر بسطر.
 * التبديلات الوحيدة، باش يخدم في موقع يبدّل الصفحات بلا ما يعاود يحمّلها (Next):
 *   - كلّ مستمع، مؤقّت، إطار ومراقب يتسجّل في «الدورة» (L()، T.…)، والدورة تتسكّر كي تتبدّل الصفحة؛
 *   - «load» ما يرجعش بعد أوّل صفحة: onLoad يخدم توّا كي تكون الصفحة محمّلة؛
 *   - أسماء الحركات في الـCSS ولّات ds-… (scripts/ds-sync.mjs)؛
 *   - «الورقة»: مسارات الموقع (/ar/partenaires…) عوض *.html، والكلام بلغة الصفحة؛
 *   - القائمة والورقة يتسكّرو كي تتبدّل الصفحة.
 * ما تبدّلش الحركات هنا: بدّلها في التصميم وعاود انقلها.
 */

const FR = () => typeof document !== 'undefined' && document.documentElement.lang === 'fr'
const words = () =>
  FR()
    ? { back: 'Retour', full: 'Ouvrir seule', close: 'Fermer', keep: 'Votre travail est gardé derrière : fermez et reprenez où vous étiez.', loading: 'Chargement…', peek: 'Un coup d’œil sans quitter', frame: 'Page dans le volet' }
    : { back: 'رجوع', full: 'افتحها وحدها', close: 'سكّر', keep: 'خدمتك محفوظة وراء الورقة: سكّرها وكمّل من وين وقفت.', loading: 'نحلّو الصفحة…', peek: 'تتفرّج بلا ما تخرج', frame: 'صفحة داخل الورقة' }

/** دورة واحدة: كلّ ما يتسجّل فيها يتنحّى مع بعضو */
function makeRun() {
  const ac = new AbortController()
  const signal = ac.signal
  const state = { alive: true }
  const L = (o) => ({ ...(o && typeof o === 'object' ? o : o === true ? { capture: true } : {}), signal })
  const timeouts = new Set()
  const intervals = new Set()
  const observers = []
  const T = {
    timeout: (fn, ms) => {
      const id = setTimeout(() => {
        timeouts.delete(id)
        if (state.alive) fn()
      }, ms)
      timeouts.add(id)
      return id
    },
    interval: (fn, ms) => {
      const id = setInterval(() => state.alive && fn(), ms)
      intervals.add(id)
      return id
    },
    raf: (fn) => (state.alive ? requestAnimationFrame((t) => state.alive && fn(t)) : 0),
    io: (cb, o) => {
      const x = new IntersectionObserver(cb, o)
      observers.push(x)
      return x
    },
    ro: (cb) => {
      const x = new ResizeObserver(cb)
      observers.push(x)
      return x
    },
  }
  const onLoad = (fn) => (document.readyState === 'complete' ? T.timeout(fn, 0) : window.addEventListener('load', fn, L()))
  const stop = () => {
    state.alive = false
    ac.abort()
    timeouts.forEach(clearTimeout)
    intervals.forEach(clearInterval)
    observers.forEach((o) => o.disconnect())
  }
  return { L, T, onLoad, state, stop }
}

/**
 * الصفحة الحالية: الرأس، القائمة، الأقسام، الأسفل. تخدم بعد كلّ تبديل صفحة، وترجع اللي يسكّرها.
 */
export function runDesign() {
  const { L, T, onLoad, state, stop } = makeRun()
  const closers = []
  const cleanup = () => {
    closers.forEach((fn) => {
      try { fn() } catch {}
    })
    stop()
  }
  Object.defineProperty(cleanup, 'alive', { get: () => state.alive })
${indent(part1).replace(/\balive && /g, 'state.alive && ')}
${indent(hwHead.trimEnd())}
  {
${indent(indent(hw)).replace(/\balive && /g, 'state.alive && ')}
  }
  return cleanup
}

/**
 * «الورقة» (${sheetHead.trim().split('\n')[0].replace(/^\/\* -+ /, '').replace(/ -+.*$/, '')}): تتركّب مرّة وحدة للموقع.
${sheetHead.replace(/^\/\*[^\n]*\n/, '').replace(/^\s*/gm, ' * ').replace(/ \* -+ \*\/\s*$/, '').trimEnd()}
 */
let sheetInstalled = false
export function installSheet() {
  if (sheetInstalled || typeof window === 'undefined') return
  sheetInstalled = true
  const { L, T } = makeRun()
  const W = words()
${indent(sheet)}
}
`
fs.writeFileSync(dst, file)
console.log('ok', file.length)
