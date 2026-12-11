import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * U3 (الصور، #6، 11/12/2026): نسخ صورة الحضيرة الصغيرة (WebP+AVIF) تتصنع عند الرفع بدل أوّل طلب، بنفس إعدادات
 * /api/files بالضبط (مصدر وحيد: lib/photo-resize.ts). قياس بالمصدر كيما بقيّة اختبارات خطّ الصور.
 */
const read = (f: string) => readFileSync(f, 'utf8')
const STORAGE = read('lib/storage.ts')
const ROUTE = read('app/api/files/[kind]/[id]/route.ts')
const RESIZE = read('lib/photo-resize.ts')

describe('U3: نسخ الصور تتصنع عند الرفع', () => {
  it('إعدادات التصغير مصدرها وحيد (lib/photo-resize.ts)، يستعملوها الخادم والرفع', () => {
    // نفس إعدادات sharp متاع /api/files بالضبط
    expect(RESIZE).toContain('.rotate().resize({ width, withoutEnlargement: true })')
    expect(RESIZE).toContain('jpeg({ quality: 86, mozjpeg: true })')
    expect(RESIZE).toContain('avif({ quality: 50, effort: 4 })')
    expect(RESIZE).toContain('webp({ quality: 72, effort: 5, smartSubsample: true })')
    // الخادم (route) والرفع (storage) الزوز يستعملو نفس الدالّة، وما عاد فماش تصغير ثاني مكتوب في route
    expect(ROUTE).toContain("import { resizePhoto } from '@/lib/photo-resize'")
    expect(ROUTE).toContain('const small = await resizePhoto(Buffer.from(await original.arrayBuffer()), want.width, want.ext)')
    expect(ROUTE).not.toContain('async function resize(')
    expect(STORAGE).toContain("import { resizePhoto } from '@/lib/photo-resize'")
  })

  it('صورة الحضيرة: النسخ 320/640/960/1280 بـWebP وAVIF تتصنع في after بعد الرفع، وحدة وحدة', () => {
    expect(STORAGE).toContain('const PREGEN_WIDTHS: readonly ImageWidth[] = [320, 640, 960, 1280]')
    expect(STORAGE).toContain("const PREGEN_EXTS: readonly VariantExt[] = ['webp', 'avif']")
    // تتجدول عند رفع صورة حضيرة برك
    expect(STORAGE).toMatch(/if \(kind === 'site'\) \{[\s\S]*pregenSiteVariants\(path, Buffer\.from\(body\)\)/)
    // في after، وحدة وحدة (موش Promise.all)، بنفس المسار والـstoreVariant
    expect(STORAGE).toContain('after(async () => {')
    expect(STORAGE).toContain("await storeVariant('site', path, width, ext, await resizePhoto(body, width, ext))")
    expect(STORAGE).not.toMatch(/pregenSiteVariants[\s\S]*Promise\.all/)
  })

  it('ما يكسّرش الرفع: فشل التصغير يتسجّل، وبلا سياق طلب يتجاهل (النسخة تتصنع عند أوّل طلب كيما قبل)', () => {
    // الحلقة فيها try/catch يسجّل كلّ فشل نسخة
    expect(STORAGE).toMatch(/for \(const ext of PREGEN_EXTS\) \{\s*try \{[\s\S]*?\} catch \(e\) \{\s*console\.error\('pregen variant'/)
    // after نفسو داخل try/catch (سياق طلب ناقص ما يرميش برّا)
    expect(STORAGE).toMatch(/function pregenSiteVariants\([\s\S]*?try \{\s*after\(async/)
    // النسخة تتكتب فوق القديمة (idempotent) — نفس آلية storeVariant
    expect(STORAGE).toContain('upsert: true')
  })
})
