import { inflateRawSync } from 'node:zlib'

/**
 * قراية ملفّ Excel (.xlsx) بلا مكتبة (29/11/2026، «اعطيني باج نهبطوا فيها الكونتيتي»): الملفّ zip فيه XML. نقراو الورقة
 * الأولى سطر سطر، كلّ خانة نصّ — والباقي (الأرقام والرموز) يعمل فيه lib/metres.ts نفس الخدمة اللي يعملها في اللصق.
 * حدود: الملفّ مفتوح بحجم محدود (ما يتفتحش ملفّ «قنبلة»)، وعدد السطور محدود.
 */

const MAX_ENTRY = 20 * 1024 * 1024
const EOCD = 0x06054b50
const CENTRAL = 0x02014b50
const LOCAL = 0x04034b50

/** ملفّات الـzip اللي نحتاجوها برك، مفتوحة */
function unzip(buf: Buffer, wanted: (name: string) => boolean): Map<string, Buffer> {
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (buf.readUInt32LE(i) === EOCD) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('xlsx: not a zip file')
  const count = buf.readUInt16LE(eocd + 10)
  let p = buf.readUInt32LE(eocd + 16)
  const out = new Map<string, Buffer>()
  for (let n = 0; n < count; n++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== CENTRAL) throw new Error('xlsx: bad central directory')
    const method = buf.readUInt16LE(p + 10)
    const size = buf.readUInt32LE(p + 20)
    const nameLen = buf.readUInt16LE(p + 28)
    const extraLen = buf.readUInt16LE(p + 30)
    const commentLen = buf.readUInt16LE(p + 32)
    const local = buf.readUInt32LE(p + 42)
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen)
    p += 46 + nameLen + extraLen + commentLen
    if (!wanted(name)) continue
    if (local + 30 > buf.length || buf.readUInt32LE(local) !== LOCAL) throw new Error('xlsx: bad local header')
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28)
    const data = buf.subarray(start, start + size)
    if (method === 0) out.set(name, data)
    else if (method === 8) out.set(name, inflateRawSync(data, { maxOutputLength: MAX_ENTRY }))
    else throw new Error('xlsx: unsupported compression')
  }
  return out
}

/**
 * Excel يتقبل في الوثائق (30/11/2026، «صلّح تهبيط الـ3D والإكسال»): أرشيف سليم فيه xl/workbook.xml، بلا ماكرو —
 * لا vbaProject.bin، لا activeX، ولا نوع «macroEnabled» في [Content_Types].xml (xlsm مسمّى xlsx).
 */
export function isPlainXlsx(buf: Buffer): boolean {
  try {
    const names: string[] = []
    const files = unzip(buf, (name) => {
      names.push(name)
      return name === '[Content_Types].xml'
    })
    if (!names.includes('xl/workbook.xml')) return false
    if (names.some((n) => /vbaProject\.bin$/i.test(n) || /(^|\/)activeX\//i.test(n))) return false
    const types = files.get('[Content_Types].xml')?.toString('utf8') ?? ''
    return types.length > 0 && !/macroEnabled/i.test(types)
  } catch {
    return false
  }
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decode = (s: string): string =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m
    }
    return ENTITIES[e.toLowerCase()] ?? m
  })

/** نصّ كلّ <t> داخل عنصر (النصوص المقسومة على «runs» تتلمّ) */
const texts = (xml: string): string => [...xml.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((m) => decode(m[1])).join('')

/** «AB12» ← 27 (من الصفر) */
function columnOf(ref: string): number {
  const letters = /^[A-Z]+/.exec(ref)?.[0] ?? 'A'
  let n = 0
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

/** أوراق الكتاب بالترتيب: كلّ ورقة سطور، وكلّ سطر خانات نصّ (الخانة الفارغة ''). */
export function xlsxSheets(buf: Buffer, maxRows = 400): string[][][] {
  const files = unzip(buf, (n) => n === 'xl/workbook.xml' || n === 'xl/_rels/workbook.xml.rels' || n === 'xl/sharedStrings.xml' || n.startsWith('xl/worksheets/sheet'))
  const workbook = files.get('xl/workbook.xml')?.toString('utf8') ?? ''
  const rels = files.get('xl/_rels/workbook.xml.rels')?.toString('utf8') ?? ''
  const targets = new Map<string, string>()
  for (const r of rels.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const id = /\bId="([^"]+)"/.exec(r[1])?.[1]
    const target = /\bTarget="([^"]+)"/.exec(r[1])?.[1]
    if (id && target) targets.set(id, target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`)
  }
  // ترتيب الكتاب، وإلّا ترتيب الملفّات
  const order = [...workbook.matchAll(/<sheet\b[^>]*\br:id="([^"]+)"/g)].map((m) => targets.get(m[1])).filter((x): x is string => !!x && files.has(x))
  const paths = order.length > 0 ? order : [...files.keys()].filter((n) => n.startsWith('xl/worksheets/sheet')).sort()
  const shared = [...(files.get('xl/sharedStrings.xml')?.toString('utf8') ?? '').matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]))
  return paths.map((path) => sheetRows((files.get(path) as Buffer).toString('utf8'), shared, maxRows))
}

function sheetRows(sheet: string, shared: readonly string[], maxRows: number): string[][] {
  const rows: string[][] = []
  for (const row of sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    if (rows.length >= maxRows) break
    const cells: string[] = []
    for (const c of row[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1]
      const body = c[2] ?? ''
      const ref = /\br="([A-Z]+\d+)"/.exec(attrs)?.[1]
      const at = ref ? columnOf(ref) : cells.length
      const type = /\bt="([^"]+)"/.exec(attrs)?.[1]
      const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1]
      let value = ''
      if (type === 's') value = v !== undefined ? (shared[Number(v)] ?? '') : ''
      else if (type === 'inlineStr') value = texts(body)
      else if (v !== undefined) value = decode(v)
      while (cells.length < at) cells.push('')
      cells[at] = value.trim()
    }
    rows.push(cells)
  }
  return rows
}
