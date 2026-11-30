import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { UPLOAD_FORM_MAX_BYTES } from '@/components/UploadLimit'
import { GLB_MIME, LARGE_MAX_BYTES, PENDING_PATH, SERVE_DIRECT_ABOVE, XLSX_MIME, declaredMime, isLargeKind, mimeOfPendingPath } from '@/lib/files'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * سيف، 30/11/2026: «كمّل الملفّات الكبار». وثائق المطلب والمشروع فوق 4 ميغا (بلان 3D، ميتري Excel، PDF مسكاني) تطلع
 * من المتصفّح مباشرة للتخزين حتّى 50 ميغا، والخادم يفحصها من بايتاتها قبل ما تتسجّل؛ والتحميل فوق 4 ميغا برابط موقّع
 * قصير بعد فحص الجلسة.
 */

const read = (f: string) => readFileSync(f, 'utf8')
const LARGE = read('lib/large-files.ts')
const between = (src: string, from: string, to: string) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)))
const UUID = '0b5a8c3e-1f2d-4e6a-9b7c-123456789abc'

describe('الحدود', () => {
  it('حتّى 50 ميغا للمطلب والمشروع برك؛ فوق 4 ميغا الطريق المباشر', () => {
    expect(LARGE_MAX_BYTES).toBe(50 * 1024 * 1024)
    expect(SERVE_DIRECT_ABOVE).toBe(UPLOAD_FORM_MAX_BYTES)
    expect(isLargeKind('citizen')).toBe(true)
    expect(isLargeKind('project')).toBe(true)
    for (const k of ['photo', 'site', 'ad', 'candidature', 'document']) expect(isLargeKind(k), k).toBe(false)
  })

  it('النوع المعلن من الامتداد ولّا من المتصفّح، في الأنواع المسموحة برك', () => {
    expect(declaredMime('citizen', 'Duplex.GLB', '')).toBe(GLB_MIME)
    expect(declaredMime('project', 'quantitatif.xlsx', '')).toBe(XLSX_MIME)
    expect(declaredMime('project', 'plan.pdf', 'application/pdf')).toBe('application/pdf')
    expect(declaredMime('citizen', 'virus.exe', 'application/x-msdownload')).toBeNull()
    expect(declaredMime('photo', 'plan.glb', '')).toBeNull()
    expect(declaredMime('citizen', 'macro.xlsm', '')).toBeNull()
  })

  it('المسار المؤقّت: «pending/<معرّف>.<امتداد>» وما غيرو', () => {
    expect(PENDING_PATH.test(`pending/${UUID}.glb`)).toBe(true)
    expect(mimeOfPendingPath(`pending/${UUID}.xlsx`)).toBe(XLSX_MIME)
    for (const bad of [`${UUID}.glb`, `pending/../${UUID}.glb`, 'pending/abc.glb', `pending/${UUID}.exe`, `pending/${UUID}.glb/x`, `other/${UUID}.pdf`]) {
      expect(PENDING_PATH.test(bad), bad).toBe(false)
    }
  })
})

describe('الرفع المباشر', () => {
  it('العنوان: ملفّ واحد جديد تحت «pending/» باسم عشوائي، بعد الحجم والنوع', () => {
    const prepare = between(LARGE, 'export async function prepareLargeUpload(', 'async function headOf(')
    expect(prepare).toContain('if (size > LARGE_MAX_BYTES) return { error: \'file_too_big\' }')
    expect(prepare).toContain('const path = `pending/${randomUUID()}.${extensionOf(mime)}`')
    expect(prepare).toContain('.createSignedUploadUrl(path)')
  })

  it('العملية تفحص المطلب ولّا المشروع؛ هنا هويّة برك، والحريف للمطلب والفريق ولّا الشريك للمشروع', () => {
    const action = read('lib/actions/large-upload.ts')
    expect(action.indexOf('await requireSession(locale)')).toBeGreaterThan(0)
    expect(action).toContain("const allowed = kind === 'citizen' ? Boolean(session.citizenId) || session.kind === 'staff' : session.kind === 'staff' || Boolean(session.supplierId)")
  })

  it('التسجيل: موجود، تحت 50 ميغا، النوع من البايتات = المعلن، ثمّ ينتقل لاسمو مرّة وحدة؛ وإلّا يتفسخ', () => {
    const claim = between(LARGE, 'export async function claimLargeUpload(', 'export async function storeFormFile(')
    expect(claim).toContain('const declared = mimeOfPendingPath(path)')
    expect(claim).toContain('if (size > LARGE_MAX_BYTES) {')
    expect(claim).toContain('const mime = verifyBytes(kind, bytes)')
    expect(claim).toContain('if (!mime || mime !== declared) {')
    expect(claim).toContain('await store.move(path, final)')
    expect(claim.split('await drop()').length - 1).toBeGreaterThanOrEqual(4)
    // Excel: الأرشيف الكامل (بلا ماكرو)
    expect(claim).toContain('const { data: blob } = await store.download(path)')
    expect(read('lib/storage.ts')).toContain('if (mime === XLSX_MIME && !isPlainXlsx(Buffer.from(bytes))) return null')
  })

  it('السلّة تكبر لـ50 ميغا (وثائق المطلب والمشروع)، ما تصغرش', () => {
    const storage = read('lib/storage.ts')
    expect(storage).toContain('maxBytes: isLargeKind(kind) ? LARGE_MAX_BYTES : UPLOAD_RULES[kind].maxBytes')
    expect(storage).toContain('const grow = limit !== null && limit < rule.maxBytes')
  })

  it('العمليات الخمسة تاخذ الملفّ الصغير ولّا الكبير بنفس الطريق', () => {
    for (const [f, kind] of [
      ['lib/actions/citizen-portal.ts', 'citizen'],
      ['lib/actions/citizens.ts', 'citizen'],
      ['lib/actions/expenses.ts', 'project'],
      ['lib/actions/missions.ts', 'project'],
    ] as const) {
      expect(read(f), f).toContain(`const stored = await storeFormFile('${kind}', form, 'file')`)
      expect(read(f), f).not.toContain('storeUpload(')
    }
    expect(read('lib/request-answers.ts')).toContain("await storeFormFile('citizen', form, 'plan_file')")
    expect(read('lib/actions/request-project.ts')).toContain("copyStored('citizen', doc.storage_path, 'project')")
  })

  it('الخانة: الحارس ما يحسبهاش، وتبعث «large_path» و«large_name»، والزرّ ممنوع وقت الرفع', () => {
    const input = read('components/LargeFileInput.tsx')
    expect(input).toContain('{...{ [OWN_SIZE_ATTRIBUTE]: \'\' }}')
    expect(input).toContain('<input type="hidden" name="large_path" value={path} />')
    expect(input).toContain('<input type="hidden" name="large_name" value={fileName} />')
    expect(input).toContain('input.setCustomValidity(labels.uploading)')
    expect(input).toContain("input.value = ''")
    expect(input).toContain('if (!file || file.size <= UPLOAD_FORM_MAX_BYTES) return')
    for (const [f, n] of [
      ['app/[locale]/citoyen/(espace)/demandes/[id]/page.tsx', 1],
      ['app/[locale]/admin/demandes/[id]/page.tsx', 1],
      ['app/[locale]/citoyen/(espace)/demandes/nouvelle/page.tsx', 2],
      ['components/gestion.tsx', 1],
      ['app/[locale]/fournisseur/(portal)/missions/[ref]/page.tsx', 1],
    ] as const) {
      expect(read(f).split('<LargeFileInput ').length - 1, f).toBe(n)
    }
  })
})

describe('التحميل', () => {
  it('فوق 4 ميغا: رابط موقّع خمس دقايق، بعد نفس فحص الجلسة', () => {
    const route = read('app/api/files/[kind]/[id]/route.ts')
    const citizen = between(route, "if (kind === 'citizen') {", "if (kind === 'candidature') {")
    expect(citizen.indexOf('if (owner !== session.citizenId) return notFound()')).toBeLessThan(citizen.indexOf('bigFile('))
    expect(citizen).toContain("if (Number(doc.size_bytes) > SERVE_DIRECT_ABOVE) return bigFile('citizen', doc.storage_path, mime, name)")
    const project = route.slice(route.indexOf("if (kind === 'project') {"))
    expect(project.indexOf('if (!staff && !architect) return notFound()')).toBeLessThan(project.indexOf('bigFile('))
    expect(project).toContain("if (Number(doc.size_bytes) > SERVE_DIRECT_ABOVE) return bigFile('project', doc.storage_path, mime, name)")
    expect(LARGE).toContain('.createSignedUrl(path, 300, download ? { download } : undefined)')
    expect(route).toContain('const url = await signedFileUrl(kind, path, opensInBrowser(mime) ? null : name)')
  })
})

describe('الكلام', () => {
  it('بالعربي وبالفرنسي، والحدّ الجديد في التلميحات', () => {
    for (const k of ['uploading', 'done', 'failed', 'tooBig', 'type', 'keepOpen'] as const) {
      expect(ar.notify.bigFile[k], k).toBeTruthy()
      expect(fr.notify.bigFile[k], k).toBeTruthy()
    }
    expect(ar.space.myDocumentsHint).toContain('50 ميغا')
    expect(fr.space.myDocumentsHint).toContain('50 Mo')
  })
})
