import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GLB_MIME, XLSX_MIME, acceptOf, checkUpload, fileTypeLabel, opensInBrowser, sniffMime } from '@/lib/files'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { xlsxFromRows } from '@/lib/xlsx-write'
import { isPlainXlsx } from '@/lib/xlsx-rows'

/**
 * سيف، 30/11/2026: «صلّح تهبيط الـ3D والإكسال» (المشكل 6 من ديمو دوبلكس 70/70: البلان GLB والكونتيتي xlsx
 * يترفضو). وثائق المطلب والمشروع تقبل Excel بلا ماكرو و3D (GLB)، يتعرفو من بايتاتهم، ويتهبّطو للتحميل.
 */

const read = (f: string) => readFileSync(f, 'utf8')

/** GLB صغير: «glTF»، الإصدار 2، والطول */
const glb = (version = 2) => new Uint8Array([0x67, 0x6c, 0x54, 0x46, version, 0, 0, 0, 20, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])

/** أرشيف ZIP بسيط (بلا ضغط) بالملفّات المعطاة — يكفي لفهرس الأرشيف */
function zip(entries: Record<string, string>): Buffer {
  const locals: Buffer[] = []
  const centrals: Buffer[] = []
  let offset = 0
  for (const [name, text] of Object.entries(entries)) {
    const n = Buffer.from(name, 'utf8')
    const data = Buffer.from(text, 'utf8')
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(n.length, 26)
    locals.push(local, n, data)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(data.length, 24)
    central.writeUInt16LE(n.length, 28)
    central.writeUInt32LE(offset, 42)
    centrals.push(central, n)
    offset += 30 + n.length + data.length
  }
  const dir = Buffer.concat(centrals)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(Object.keys(entries).length, 8)
  end.writeUInt16LE(Object.keys(entries).length, 10)
  end.writeUInt32LE(dir.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, dir, end])
}

const TYPES = '<Types><Override ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/></Types>'
const MACRO_TYPES = '<Types><Override ContentType="application/vnd.ms-excel.sheet.macroEnabled.main+xml"/></Types>'

describe('3D (GLB)', () => {
  it('يتعرف من «glTF» والإصدار 2، موش من الاسم', () => {
    expect(sniffMime(glb())).toBe(GLB_MIME)
    expect(sniffMime(glb(1))).toBeNull()
    expect(checkUpload('citizen', 20, glb())).toEqual({ ok: true, mime: GLB_MIME, extension: 'glb' })
    expect(checkUpload('project', 20, glb())).toMatchObject({ ok: true, extension: 'glb' })
  })

  it('في الصور والإعلانات والمواد يقعد مرفوض', () => {
    for (const kind of ['photo', 'document', 'site', 'ad', 'candidature'] as const) expect(checkUpload(kind, 20, glb()), kind).toEqual({ ok: false, error: 'file_type' })
  })
})

describe('Excel (xlsx)', () => {
  const book = xlsxFromRows([['1.1', 'Fouille', 'm3', 12]], { sheet: 'Metre' })

  it('ملفّ Excel حقيقي يتقبل في المطلب والمشروع', () => {
    expect(sniffMime(book)).toBe(XLSX_MIME)
    expect(isPlainXlsx(book)).toBe(true)
    expect(checkUpload('citizen', book.length, book)).toEqual({ ok: true, mime: XLSX_MIME, extension: 'xlsx' })
    expect(checkUpload('project', book.length, book)).toMatchObject({ ok: true, extension: 'xlsx' })
    expect(checkUpload('photo', book.length, book)).toEqual({ ok: false, error: 'file_type' })
  })

  it('أرشيف موش Excel (Word، zip عادي) يترفض', () => {
    expect(sniffMime(zip({ '[Content_Types].xml': TYPES, 'word/document.xml': '<w/>' }))).toBeNull()
    expect(sniffMime(zip({ 'readme.txt': 'hi' }))).toBeNull()
  })

  it('بالماكرو يترفض: vbaProject.bin، ولّا نوع «macroEnabled» مخبّي في xlsx', () => {
    const withVba = zip({ '[Content_Types].xml': TYPES, 'xl/workbook.xml': '<workbook/>', 'xl/vbaProject.bin': 'x' })
    expect(sniffMime(withVba)).toBeNull()
    expect(isPlainXlsx(withVba)).toBe(false)
    const disguised = zip({ '[Content_Types].xml': MACRO_TYPES, 'xl/workbook.xml': '<workbook/>' })
    expect(sniffMime(disguised)).toBe(XLSX_MIME)
    expect(isPlainXlsx(disguised)).toBe(false)
    expect(isPlainXlsx(zip({ '[Content_Types].xml': TYPES, 'xl/workbook.xml': '<workbook/>' }))).toBe(true)
    expect(isPlainXlsx(Buffer.from('PK\u0003\u0004 broken'))).toBe(false)
  })

  it('التخزين يفتح فهرس الأرشيف قبل ما يخزّن، والفحص على الملفّ الكامل', () => {
    const storage = read('lib/storage.ts')
    expect(storage).toContain('const checked = checkUpload(kind, bytes.length, bytes)')
    expect(storage).toContain("if (checked.mime === XLSX_MIME && !isPlainXlsx(Buffer.from(bytes))) return { ok: false, error: 'file_type' }")
  })
})

describe('السلّة القديمة، التحميل، والنماذج', () => {
  it('السلّة الموجودة تاخذ الأنواع الناقصة برك، وتقعد كيما هي', () => {
    const storage = read('lib/storage.ts')
    expect(storage).toContain('if (error) await widenBucket(id, rule)')
    expect(storage).toContain('rule.accept.filter((m) => !allowed.includes(m))')
    expect(storage).toContain('public: bucket.public,')
    expect(storage).toContain('allowedMimeTypes: open ? undefined : [...allowed, ...missing],')
  })

  it('Excel و3D يتهبّطو (attachment)؛ الصورة والـPDF يتحلّو', () => {
    expect(opensInBrowser('application/pdf')).toBe(true)
    expect(opensInBrowser('image/png')).toBe(true)
    expect(opensInBrowser(XLSX_MIME)).toBe(false)
    expect(opensInBrowser(GLB_MIME)).toBe(false)
    const route = read('app/api/files/[kind]/[id]/route.ts')
    expect(route).toContain("'Content-Disposition': `${opensInBrowser(mime) ? 'inline' : 'attachment'}; filename=\"${name}\"`,")
    expect(route).toContain("'X-Content-Type-Options': 'nosniff',")
  })

  it('الكلمة حذا الوثيقة: PDF، IMG، Excel، 3D', () => {
    expect([fileTypeLabel('application/pdf'), fileTypeLabel('image/jpeg'), fileTypeLabel(XLSX_MIME), fileTypeLabel(GLB_MIME)]).toEqual(['PDF', 'IMG', 'Excel', '3D'])
    for (const f of ['components/DocumentLink.tsx', 'components/gestion.tsx', 'app/[locale]/admin/demandes/[id]/page.tsx', 'app/[locale]/citoyen/(espace)/demandes/[id]/page.tsx', 'app/[locale]/admin/missions/[ref]/page.tsx', 'app/[locale]/fournisseur/(portal)/missions/[ref]/page.tsx']) {
      expect(read(f), f).toContain('fileTypeLabel(')
      expect(read(f), f).not.toContain("=== 'application/pdf' ? 'PDF' : 'IMG'")
    }
  })

  it('خانات الرفع تقبل .xlsx و.glb (ويندوز ما يعرفش نوع glb)', () => {
    expect(acceptOf('citizen').split(',')).toEqual(expect.arrayContaining(['application/pdf', XLSX_MIME, '.xlsx', GLB_MIME, '.glb']))
    expect(acceptOf('photo')).not.toContain('.glb')
    expect(read('app/[locale]/citoyen/(espace)/demandes/nouvelle/page.tsx').split("accept={acceptOf('citizen')}").length - 1).toBe(2)
    expect(read('app/[locale]/citoyen/(espace)/demandes/[id]/page.tsx')).toContain("accept={acceptOf('citizen')}")
    expect(read('app/[locale]/admin/demandes/[id]/page.tsx')).toContain("accept={acceptOf('citizen')}")
    expect(read('components/gestion.tsx')).toContain("accept={acceptOf('project')}")
    expect(read('app/[locale]/fournisseur/(portal)/missions/[ref]/page.tsx')).toContain("accept={acceptOf('project')}")
  })

  it('الكلام يقول الأنواع الجديدة، بالعربي وبالفرنسي', () => {
    expect(ar.err.file_type).toContain('GLB')
    expect(fr.err.file_type).toContain('GLB')
    expect(ar.space.myDocumentsHint).toContain('xlsx')
    expect(fr.space.myDocumentsHint).toContain('xlsx')
  })
})
