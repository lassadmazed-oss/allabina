import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const updates: { patch: unknown; column: string; value: string }[] = []
vi.mock('@/lib/supabase', () => ({
  sb: () => ({
    from: () => ({
      update: (patch: unknown) => ({
        eq: async (column: string, value: string) => {
          updates.push({ patch, column, value })
          return { error: null }
        },
      }),
    }),
  }),
}))

const { BLUR_SIDE, photoMeta, recordSitePhoto } = await import('@/lib/photo-meta')

/**
 * السرعة U1 (المدير 10/12/2026): كلّ صورة حضيرة تعرف مقاسها وعندها صورة صغيرة مغبّشة — باش «قصص النجاح» تطلب
 * النسخة الصحيحة (S1) وما تبانش بلاصة فارغة. الأعمدة إضافة برك، والرفع ما يطيحش حتّى كي الأعمدة مازالت ما وصلتش.
 */
const read = (f: string) => readFileSync(f, 'utf8')
const jpeg = (width: number, height: number, orientation?: number) => {
  const img = sharp({ create: { width, height, channels: 3, background: { r: 180, g: 120, b: 60 } } }).jpeg()
  return (orientation ? img.withMetadata({ orientation }) : img).toBuffer()
}

describe('U1: مقاس الصورة ومغبّشتها', () => {
  it('المقاس كيما تتشاف، والمغبّشة WebP صغيرة', async () => {
    const meta = await photoMeta(new Uint8Array(await jpeg(1600, 1200)))
    expect(meta).not.toBeNull()
    expect(meta!.width).toBe(1600)
    expect(meta!.height).toBe(1200)
    expect(meta!.blur.startsWith('data:image/webp;base64,')).toBe(true)
    expect(meta!.blur.length).toBeLessThanOrEqual(600)
    const tiny = await sharp(Buffer.from(meta!.blur.split(',')[1], 'base64')).metadata()
    expect(tiny.format).toBe('webp')
    expect(Math.max(tiny.width!, tiny.height!)).toBe(BLUR_SIDE)
  })

  it('صورة تليفون مدوّرة (EXIF 6): العرض والطول يتبادلو، كيما يشوفها الزائر', async () => {
    const meta = await photoMeta(new Uint8Array(await jpeg(1600, 1200, 6)))
    expect(meta).toMatchObject({ width: 1200, height: 1600 })
    const tiny = await sharp(Buffer.from(meta!.blur.split(',')[1], 'base64')).metadata()
    expect(tiny.height).toBeGreaterThan(tiny.width!)
  })

  it('ملفّ موش صورة: null (الـcron يحطّلو blur فارغ وما يعاودش)', async () => {
    expect(await photoMeta(new Uint8Array([1, 2, 3, 4]))).toBeNull()
  })

  it('التسجيل بالمسار، بعد الإضافة، وبلا ما يطيّح شيء', async () => {
    await recordSitePhoto('a.jpg', { width: 3, height: 2, blur: 'data:image/webp;base64,x' })
    await recordSitePhoto('b.jpg', null)
    expect(updates).toEqual([{ patch: { width: 3, height: 2, blur: 'data:image/webp;base64,x' }, column: 'storage_path', value: 'a.jpg' }])
  })
})

describe('U1: وين تتحسب، والهجرة', () => {
  it('storeUpload يحسبها للصور الحضائر من البايتات المخزّنة', () => {
    const storage = read('lib/storage.ts')
    // من البايتات اللي تخزّنت فعلاً — بعد التنظيف (U2). المقاس يتحسب برك للصور الحضائر (U3 زاد صناعة النسخ بعدها)
    expect(storage).toContain("return { ok: true, file: { path, mime: checked.mime, size: body.length, meta: await photoMeta(body) } }")
  })

  it('الرفعات الثلاثة تكتبها بعد الإضافة — الإضافة نفسها ما تبدّلتش (تخدم قبل الهجرة)', () => {
    for (const f of ['lib/actions/sites.ts', 'lib/actions/story-media.ts', 'lib/actions/taches.ts']) {
      const src = read(f)
      const record = src.indexOf('await recordSitePhoto(stored.file.path, stored.file.meta)')
      expect(record, f).toBeGreaterThan(src.indexOf("await removeStored('site', stored.file.path)"))
      expect(src, f).not.toMatch(/\.insert\(\{[^}]*\b(width|height|blur)\b/)
    }
  })

  it('الهجرة إضافة برك: أعمدة فارغة مسموحة، بلا مسح وبلا تبديل في الصفوف', () => {
    const sql = read('supabase/migrations/20270417100000_photos_tailles.sql').replace(/--[^\n]*/g, '')
    for (const c of ['width smallint', 'height smallint', 'blur text']) expect(sql).toContain(`alter table site_media add column if not exists ${c};`)
    expect(sql).not.toMatch(/not null|drop column|drop table|\bupdate\b|\bdelete\b|\binsert\b|default/i)
    expect(sql).toContain("create index if not exists site_media_unsized_idx on site_media (created_at) where kind = 'photo' and blur is null;")
  })

  it('الصور القديمة: حتّى 100 في المرّة وفي ~40 ثانية، الأجدد قبل، وملفّ ما يتقراش ما يتعاودش', () => {
    const fill = read('lib/photo-backfill.ts')
    // مرّة في النهار (المدير 10/12: 96 صورة في الموقع، ما نخلّصوش 144 طلب في النهار بلاش): حتّى 100، في ~40 ثانية
    expect(fill).toContain('export const BACKFILL_BATCH = 100')
    expect(fill).toContain('export const BACKFILL_BUDGET_MS = 40_000')
    expect(fill).toContain('if (Date.now() - started > BACKFILL_BUDGET_MS) return { sized, unreadable, more: true }')
    expect(fill).toContain(".is('blur', null)")
    expect(fill).toContain(".order('created_at', { ascending: false })")
    expect(fill).toContain("update(meta ?? { width: null, height: null, blur: '' })")
    expect(JSON.parse(read('vercel.json')).crons).toContainEqual({ path: '/api/cron/photo-sizes', schedule: '30 3 * * *' })
  })
})
