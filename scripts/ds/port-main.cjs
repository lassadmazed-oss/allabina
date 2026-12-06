// أداة نقل main.js متاع التصميم (06/12/2026) — الخطوة 1: كلّ addEventListener ياخذ إشارة التشغيلة، والمؤقّتات تمرّ بـT.
// node scripts/ds/port-main.cjs <allabina-desing/main.js> <out.js> ثمّ scripts/ds/wrap-main.cjs.
// انتبه: lib/ds/runtime.ts تبدّل باليد بعد التوليد (أرقام «كيفاش يعمل البرنامج؟» من data-cost/left/done)؛ ما تكتبش فوقو بلا ما ترجّع التبديلات.
const fs = require('fs')
const [, , src, dst] = process.argv
let s = fs.readFileSync(src, 'utf8').split('\r\n').join('\n')
// 1) addEventListener → with the run's signal
let out = ''
let i = 0
let n = 0
const key = '.addEventListener('
for (;;) {
  const at = s.indexOf(key, i)
  if (at < 0) {
    out += s.slice(i)
    break
  }
  out += s.slice(i, at + key.length)
  let j = at + key.length
  let depth = 1
  const args = []
  let cur = ''
  let str = null
  for (; j < s.length; j++) {
    const c = s[j]
    if (str) {
      cur += c
      if (c === '\\') {
        cur += s[++j]
        continue
      }
      if (c === str) str = null
      continue
    }
    if (c === "'" || c === '"' || c === '`') {
      str = c
      cur += c
      continue
    }
    if ('([{'.includes(c)) depth++
    if (')]}'.includes(c)) {
      depth--
      if (depth === 0) break
    }
    if (c === ',' && depth === 1) {
      args.push(cur)
      cur = ''
      continue
    }
    cur += c
  }
  args.push(cur)
  if (args.length === 2) out += args.join(',') + ', L()'
  else if (args.length === 3) out += args[0] + ',' + args[1] + ', L(' + args[2].trim() + ')'
  else throw new Error('args ' + args.length + ' at ' + at)
  out += ')'
  i = j + 1
  n++
}
s = out
// 2) timers / frames / observers through the run
s = s
  .replace(/(?<![\w.])setTimeout\(/g, 'T.timeout(')
  .replace(/(?<![\w.])setInterval\(/g, 'T.interval(')
  .replace(/(?<![\w.])requestAnimationFrame\(/g, 'T.raf(')
  .replace(/new IntersectionObserver\(/g, 'T.io(')
  .replace(/new ResizeObserver\(/g, 'T.ro(')
// 3) keyframe names are ds-… in our CSS
s = s
  .replace(/animationName === '(\w+)'/g, "animationName === 'ds-$1'")
  .replace(/animationName !== '(\w+)'/g, "animationName !== 'ds-$1'")
  .replace(/animationName\.startsWith\('(\w+)'\)/g, "animationName.startsWith('ds-$1')")
fs.writeFileSync(dst, s)
console.log('listeners', n)
