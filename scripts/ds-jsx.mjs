#!/usr/bin/env node
/**
 * أداة نقل (06/12/2026): تحوّل قطعة من صفحة HTML في التصميم (allabina-desing) لـJSX بنفس الوسوم والأقسام — باش
 * الصفحة تتنقل كيما هي، بلا ما تتعاود تتكتب باليد. اللي يخرج مسودّة: بعدها تتربط بالمعطيات والروابط واللغتين.
 *
 *   node scripts/ds-jsx.mjs <ملف.html> [من_نصّ] [لين_نصّ] > out.tsx
 *
 * «من_نصّ» و«لين_نصّ»: قطع من الـHTML (مثلاً '<section class="hero"' و'<footer'). بلاهم: كامل <main>.
 */
import fs from 'node:fs'

const [, , file, fromText, toText] = process.argv
let html = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
let a = fromText ? html.indexOf(fromText) : html.indexOf('<main')
let b = toText ? html.indexOf(toText, a + 1) : html.indexOf('</main>') + '</main>'.length
if (a < 0 || b < 0) {
  console.error('ما لقيتش القطعة')
  process.exit(1)
}
html = html.slice(a, b)

const ATTR = {
  class: 'className',
  for: 'htmlFor',
  tabindex: 'tabIndex',
  srcset: 'srcSet',
  imagesrcset: 'imageSrcSet',
  imagesizes: 'imageSizes',
  fetchpriority: 'fetchPriority',
  crossorigin: 'crossOrigin',
  autocomplete: 'autoComplete',
  inputmode: 'inputMode',
  maxlength: 'maxLength',
  minlength: 'minLength',
  readonly: 'readOnly',
  novalidate: 'noValidate',
  enterkeyhint: 'enterKeyHint',
  autoplay: 'autoPlay',
  playsinline: 'playsInline',
  allowfullscreen: 'allowFullScreen',
  referrerpolicy: 'referrerPolicy',
  datetime: 'dateTime',
  colspan: 'colSpan',
  rowspan: 'rowSpan',
  spellcheck: 'spellCheck',
  autofocus: 'autoFocus',
  hreflang: 'hrefLang',
  contenteditable: 'contentEditable',
  'xlink:href': 'xlinkHref',
  'xml:space': 'xmlSpace',
  'xmlns:xlink': 'xmlnsXlink',
  'accept-charset': 'acceptCharset',
  'http-equiv': 'httpEquiv',
  checked: 'defaultChecked',
}
const SVG_DASH = /^(stroke|fill|stop|font|text|dominant|clip|color|flood|lighting|marker|mask|paint|pointer|shape|vector|word|letter|alignment|baseline|glyph|image|writing|transform)-/
const VOID = new Set(['img', 'br', 'input', 'source', 'hr', 'meta', 'link', 'wbr', 'col', 'area', 'track', 'embed', 'param'])

const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase())
const asset = (u) => u.replace(/(^|[\s,])((?:images|icons)\/)/g, '$1/ds/$2')

function styleToJsx(css) {
  const parts = css
    .split(';')
    .map((d) => d.trim())
    .filter(Boolean)
    .map((d) => {
      const i = d.indexOf(':')
      const k = d.slice(0, i).trim()
      const val = d.slice(i + 1).trim().replace(/'/g, "\\'")
      const key = k.startsWith('--') ? `'${k}'` : camel(k.replace(/^-webkit-/, 'webkit-'))
      return `${key}: '${val}'`
    })
  return `{v({ ${parts.join(', ')} })}`
}

function convertTag(tag) {
  // <name attrs...> ou </name>
  const m = tag.match(/^<([a-zA-Z][\w:-]*)([\s\S]*?)(\/?)>$/)
  if (!m) return tag
  const [, name, rawAttrs, selfClose] = m
  const attrs = []
  const re = /([^\s=/]+)(?:\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+)))?/g
  let x
  while ((x = re.exec(rawAttrs))) {
    let key = x[1]
    const hasVal = x[2] !== undefined
    let val = x[3] ?? x[4] ?? x[5] ?? ''
    if (key === 'style' && hasVal) {
      attrs.push(`style=${styleToJsx(val)}`)
      continue
    }
    if (ATTR[key]) key = ATTR[key]
    else if (SVG_DASH.test(key)) key = camel(key)
    if (key === 'value' && (name === 'input' || name === 'textarea')) key = 'defaultValue'
    if (name === 'option' && key === 'selected') {
      attrs.push('data-selected')
      continue
    }
    if (/^(src|href|srcSet|imageSrcSet|poster)$/.test(key) || key.startsWith('data-')) val = asset(val)
    if (!hasVal) {
      attrs.push(key)
      continue
    }
    attrs.push(`${key}="${val.replace(/"/g, '&quot;')}"`)
  }
  const close = VOID.has(name.toLowerCase()) || selfClose ? ' />' : '>'
  return `<${name}${attrs.length ? ' ' + attrs.join(' ') : ''}${close}`
}

let out = ''
let i = 0
while (i < html.length) {
  if (html.startsWith('<!--', i)) {
    const e = html.indexOf('-->', i)
    const c = html.slice(i + 4, e).trim().replace(/\*\//g, '* /')
    out += c ? `{/* ${c} */}` : ''
    i = e + 3
    continue
  }
  if (html[i] === '<') {
    // fin du tag (en respectant les guillemets)
    let j = i + 1
    let q = null
    for (; j < html.length; j++) {
      const c = html[j]
      if (q) {
        if (c === q) q = null
      } else if (c === '"' || c === "'") q = c
      else if (c === '>') break
    }
    const tag = html.slice(i, j + 1)
    out += tag.startsWith('</') ? tag : convertTag(tag)
    i = j + 1
    continue
  }
  const n = html.indexOf('<', i)
  const text = html.slice(i, n < 0 ? html.length : n)
  out += text.replace(/[{}]/g, (c) => `{'${c}'}`)
  i = n < 0 ? html.length : n
}
// <use href="#…"> صحيح؛ الروابط *.html تتبدّل باليد (مسارات الموقع)
process.stdout.write(out)
