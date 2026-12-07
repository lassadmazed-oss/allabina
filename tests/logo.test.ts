import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import manifest from '@/app/manifest'
import { OG_IMAGE } from '@/lib/seo'
// @ts-expect-error -- next.config.mjs جافاسكريبت بلا تعريف أنواع
import rawConfig, { RETIRED_ASSETS } from '../next.config.mjs'

/**
 * الشعار النهائي وخطّ الموقع (06/12/2026) — صاحب المشروع، بتصويرتين من ملفّو `al_labina (2).html`:
 * «نحبّ اللوجو يتبدّل في أيّ حاجة موجود فيها … اعتمد اللوجو هذاك هو الأساسي والفينال»، و«كاركتير الكتيبة … اقلب بيها
 * الكتيبة الكل».
 *
 * - الرسم كيما هو في ملفّو: قوس `M 84.6 35 A 38 38 0 1 0 84.6 65` بسُمك 16 (مفتوح من اليمين) ومربّع 22 في (39، 39).
 * - الرأس، الدخول والتسجيل، الوثائق المطبوعة، أيقونات التطبيق، التبويب، صفحة «ما فمّاش أنترنت»، صورة المشاركة
 *   وبطاقة البحث: الكلّ من نفس الرسم. الشعار القديم (الدار والعمارات) ما عادش في حتّى ملفّ يتبعث للزوّار.
 * - الخطّ: Cairo للموقع الكلّ (tests/vitesse-11.test.ts يثبّت التحميل).
 */

const read = (p: string) => readFileSync(p, 'utf8')
const BRAND = read('components/Brand.tsx')
const ICONS = read('scripts/make-app-icons.mjs')
const YELLOW = [0xf6, 0xc2, 0x25]
const CHARCOAL = [0x1b, 0x1f, 0x22]

/** كلّ ملفّات المصدر اللي تتبعث ولّا تترسم (بلا الاختبارات والوثائق) */
function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) sources(path, out)
    else if (/\.(tsx?|mjs|css|html|json)$/.test(name)) out.push(path)
  }
  return out
}

async function pixel(file: string, x: number, y: number) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const i = (Math.round(y) * info.width + Math.round(x)) * 4
  return [data[i], data[i + 1], data[i + 2], data[i + 3]]
}
const near = (got: number[], want: number[]) => want.every((v, i) => Math.abs(got[i] - v) <= 6)

describe('الرسم: كيما هو في ملفّ صاحب المشروع', () => {
  it('نفس القوس ونفس المربّع في الموقع وفي سكريبت الأيقونات', () => {
    for (const [name, text] of [['Brand.tsx', BRAND], ['make-app-icons.mjs', ICONS]] as const) {
      expect(text, name).toContain("MARK_PATH = 'M 84.6 35 A 38 38 0 1 0 84.6 65'")
      expect(text, name).toContain('MARK_STROKE = 16')
      expect(text, name).toContain('MARK_SQUARE = { x: 39, y: 39, size: 22 }')
    }
    // القوس خطّ (stroke) بلا تعمير، كيما في ملفّو: القصّة تجي في اتّجاه المركز
    expect(BRAND).toContain('<path d={MARK_PATH} fill="none" stroke="currentColor" strokeWidth={MARK_STROKE} />')
    expect(BRAND).toContain('<rect x={MARK_SQUARE.x} y={MARK_SQUARE.y} width={MARK_SQUARE.size} height={MARK_SQUARE.size} fill="currentColor" />')
    // الإطار: الدائرة الخارجية (46 حول 49.686، 50) تعمّر المربّع
    expect(BRAND).toContain("const MARK_BOX = '3.686 4 92 92'")
    expect(ICONS).toContain('const MARK_BOX = { x: 3.686, y: 4, size: 92 }')
    expect(read('content/brand/labina-mark.svg')).toContain('<path d="M 84.6 35 A 38 38 0 1 0 84.6 65" fill="none" stroke="#f6c225" stroke-width="16"/><rect x="39" y="39" width="22" height="22" fill="#f6c225"/>')
  })

  it('الشعار الكامل: الرمز + «اللّبنة» + AL LABINA، مرسوم SVG بخطّ الموقع', () => {
    expect(BRAND).not.toContain('<img')
    expect(BRAND).toContain("ar: { text: 'اللّبنة',")
    expect(BRAND).toContain("latin: { text: 'AL LABINA',")
    expect(BRAND).toContain("const word = { fontFamily: 'var(--font-display)', fontWeight: 900 } as const")
    // اسم المنصّة لمن لا يرى الرسم، وتركيبة ثابتة ما تتقلبش مع اتّجاه الصفحة
    expect(BRAND).toContain('role="img"')
    expect(BRAND).toContain('aria-label={alt}')
    expect(BRAND).toContain("style={{ direction: 'ltr' }}")
    // اللاتينية عرضها مشدود (الشعار ما يتبدّلش قدّو قبل ما يوصل الخطّ)؛ العربية لا — `textLength` يرسم كلّ حرف وحدو
    // ويخلّي خيط رقيق بين الحروف الملصوقة — وعندها خطّ رقيق من نفس اللون يسكّر الخيط كي يتكبّر الشعار ولّا يتطبع
    expect(BRAND.match(/textLength=\{LOGO\.latin\.length\} lengthAdjust="spacingAndGlyphs"/g)?.length).toBe(1)
    expect(BRAND).not.toContain('LOGO.ar.length')
    expect(BRAND).toContain('fill="currentColor" stroke="currentColor" strokeWidth={LOGO.ar.seam} style={word}>')
    expect(BRAND).toContain("ar: { text: 'اللّبنة', x: 108.4, y: 52.2, size: 53.7, seam: 0.35 },")
    // الرمز أصفر والكتيبة بلون النصّ (فحمي على الورق)
    expect(BRAND).toContain('className={`brand-logo text-brand ${className}`}')
    expect(BRAND).toContain('<svg x="0" y="0" width="100" height="100" viewBox={MARK_BOX} className="text-gold-light">')
  })
})

describe('الأيقونات: أصفر على الفحمي، بأسامي جديدة', () => {
  it('الـmanifest يسمّي الأيقونات الجديدة، والقديمة راحت', () => {
    const icons = (manifest().icons ?? []).map((i) => i.src)
    expect(icons).toEqual(['/icons/labina-192.png', '/icons/labina-512.png', '/icons/labina-maskable-512.png'])
    for (const src of icons) expect(existsSync(`public${src}`), src).toBe(true)
    expect(readdirSync('public/icons').sort()).toEqual(['labina-192.png', 'labina-512.png', 'labina-maskable-512.png'])
  })

  it('الرسم في وسط الأيقونة: المربّع أصفر، الحلقة صفراء من اليسار ومفتوحة من اليمين', async () => {
    // [الملفّ، الضلع، نسبة الرمز] — نصف قطر وسط الحلقة 38 من 92
    for (const [file, size, fill] of [
      ['public/icons/labina-512.png', 512, 0.66],
      ['public/icons/labina-maskable-512.png', 512, 0.54],
      ['public/icons/labina-192.png', 192, 0.66],
      ['app/apple-icon.png', 180, 0.62],
      ['app/icon.png', 96, 0.76],
      ['content/brand/store-icon-1024.png', 1024, 0.6],
    ] as const) {
      const c = size / 2
      const ring = (size * fill * 38) / 92
      expect(near(await pixel(file, c, c), YELLOW), `${file} الوسط`).toBe(true)
      expect(near(await pixel(file, c - ring, c), YELLOW), `${file} الحلقة`).toBe(true)
      expect(near(await pixel(file, c, c - ring), YELLOW), `${file} فوق`).toBe(true)
      expect(near(await pixel(file, c + ring, c), CHARCOAL), `${file} الفتحة`).toBe(true)
      // بين المربّع والحلقة: فحمي
      expect(near(await pixel(file, c - ring * 0.55, c), CHARCOAL), `${file} الفراغ`).toBe(true)
    }
  })

  it('الآيفون، الـmaskable والمتجران بلا شفافية؛ التبويب والـ192 بزوايا مدوّرة', async () => {
    for (const file of ['app/apple-icon.png', 'public/icons/labina-maskable-512.png', 'content/brand/store-icon-1024.png']) {
      const corner = await pixel(file, 1, 1)
      expect(near(corner, CHARCOAL), file).toBe(true)
      expect(corner[3], file).toBe(255)
    }
    for (const file of ['app/icon.png', 'public/icons/labina-192.png', 'public/icons/labina-512.png']) {
      expect((await pixel(file, 0, 0))[3], file).toBe(0)
    }
  })

  it('favicon.ico: 16 و32 و48 من نفس الرسم (PNG داخل ICO)', () => {
    const ico = readFileSync('app/favicon.ico')
    expect([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4)]).toEqual([0, 1, 3])
    expect([0, 1, 2].map((i) => ico.readUInt8(6 + 16 * i))).toEqual([16, 32, 48])
    // كلّ صورة تبدا بتوقيع PNG
    for (const i of [0, 1, 2]) {
      const offset = ico.readUInt32LE(6 + 16 * i + 12)
      expect(ico.subarray(offset, offset + 4).toString('latin1')).toBe('\x89PNG')
    }
    expect(ICONS).toContain("await ico([16, 32, 48], 'app/favicon.ico')")
  })
})

describe('الشعار القديم ما عادش في حتّى بلاصة', () => {
  it('لا ملفّاتو، ولا اسم من أساميها في المصدر', () => {
    for (const gone of ['public/brand', 'public/og.jpg', 'public/icons/icon-192.png', 'public/icons/icon-512.png', 'public/icons/icon-maskable-512.png', 'scripts/extract-logo.mjs']) {
      expect(existsSync(gone), gone).toBe(false)
    }
    const old = /icon-192|icon-512|icon-maskable|logo\.webp|mark\.webp|\/og\.jpg|brand\/(logo|mark)/
    // next.config.mjs برّا القائمة: فيه الأسامي القديمة عن قصد، باش يحوّلها (الاختبار اللي تحت)
    const files = [...sources('app'), ...sources('components'), ...sources('lib'), ...sources('public'), ...sources('demo-videos'), 'middleware.ts']
    expect(files.length).toBeGreaterThan(300)
    for (const file of files) expect(old.test(read(file)), file).toBe(false)
  })

  it('الأسامي القديمة اللي مازالت برّا (هواتف، Google، روابط تبعثت) تتحوّل للجديدة، موش 404', async () => {
    expect(RETIRED_ASSETS).toEqual({
      '/icons/icon-192.png': '/icons/labina-192.png',
      '/icons/icon-512.png': '/icons/labina-512.png',
      '/icons/icon-maskable-512.png': '/icons/labina-maskable-512.png',
      '/og.jpg': '/og-labina.jpg',
    })
    const rules = await (rawConfig as { redirects: () => Promise<unknown[]> }).redirects()
    for (const [source, destination] of Object.entries(RETIRED_ASSETS as Record<string, string>)) {
      expect(rules, source).toContainEqual({ source, destination, permanent: true })
      // القديم ما عادش ملفّ (وإلّا يتبعث هو قبل التحويل)، والجديد موجود
      expect(existsSync(`public${source}`), source).toBe(false)
      expect(existsSync(`public${destination}`), destination).toBe(true)
    }
  })

  it('صورة المشاركة وبطاقة البحث بالشعار الجديد', async () => {
    expect(OG_IMAGE).toBe('/og-labina.jpg')
    const meta = await sharp(`public${OG_IMAGE}`).metadata()
    expect([meta.width, meta.height]).toEqual([1200, 630])
    expect(statSync(`public${OG_IMAGE}`).size).toBeLessThan(120 * 1024)
    expect(read('lib/seo.ts')).toContain('logo: `${SITE_URL}/icons/labina-512.png`,')
  })

  it('صفحة «ما فمّاش أنترنت»: الأيقونة الجديدة وألوان الهويّة، واسم ذاكرة جديد باش التليفونات تاخذها', () => {
    const offline = read('public/offline.html')
    // بلبنات التصميم (الدفعة 6، 07/12/2026): العلامة الذهبية مرسومة في الصفحة (svg)، حتّى طلب للخارج — ما فمّاش أنترنت
    expect(offline).toContain('<path d="M44.86 17A22 22 0 1 0 44.86 31H36.7A14.5 14.5 0 1 1 36.7 17Z" fill="url(#g)" />')
    expect(offline).not.toMatch(/\s(src|href)="(?!data:)|url\((?!#)|@import/)
    expect(offline).toContain('<meta name="theme-color" content="#14171A" />')
    expect(offline).not.toMatch(/#12313c|#e4af66/)
    expect(read('public/sw.js')).toContain("const CACHE = 'labina-offline-v4'")
  })

  it('«ثبّت التطبيق» وصفحة التطبيق يورّيو الأيقونة الجديدة', () => {
    expect(read('components/InstallApp.tsx').match(/src="\/icons\/labina-192\.png"/g)?.length).toBe(2)
    expect(read('app/[locale]/application/page.tsx')).toContain('src="/icons/labina-192.png"')
  })
})
