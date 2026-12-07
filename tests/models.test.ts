import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { MODEL_IMAGE_KINDS, MODEL_SLUG, bandOf, coverOf, galleryOrder } from '@/lib/models'

/**
 * نماذج المساكن — طلب صاحب المشروع يوم 17/11/2026: أمثلة مخطّطات بصور 3D
 * و2D حسب المساحة، «تعطي صورة جميلة للّي يخمّم ويحبّ يعمل فكرة».
 */

const read = (p: string) => readFileSync(p, 'utf8')
const SQL = read('supabase/migrations/20261120090000_modeles.sql')
const ACTIONS = read('lib/actions/models.ts')
const CONTENT = JSON.parse(read('content/modeles/models.json')) as {
  slug: string
  title_ar: string
  title_fr: string
  summary_ar: string
  summary_fr: string
  housing_type: string
  area_m2: number
  floors: number
  bedrooms: number
  bathrooms: number
  sort: number
}[]

const bodyOf = (source: string, name: string): string => {
  const start = source.indexOf(`export async function ${name}(`)
  expect(start, name).toBeGreaterThan(-1)
  const next = source.indexOf('\nexport ', start + 10)
  return source.slice(start, next === -1 ? undefined : next)
}

describe('النماذج في المستودع', () => {
  // «10 ولا 15 اكزامبل»: عشرة يوم 17/11، ثمّ خمسة يوم 18/11 — مساحات بينية، نفس المساحة بتصميم آخر، ودوبلكس
  it('خمسة عشر مثالاً على الأقلّ، من المنزل الصغير إلى الفيلا، برموز فريدة', () => {
    expect(CONTENT.length).toBeGreaterThanOrEqual(15)
    expect(CONTENT.some((m) => m.slug.startsWith('duplex-') && m.floors === 2)).toBe(true)
    // نفس المساحة بتصميمين: أرضي وبطابق، تقليدي وعصري
    for (const area of [110, 150]) expect(CONTENT.filter((m) => m.area_m2 === area).length, String(area)).toBeGreaterThanOrEqual(2)
    expect(new Set(CONTENT.map((m) => m.slug)).size).toBe(CONTENT.length)
    for (const m of CONTENT) expect(m.slug, m.slug).toMatch(MODEL_SLUG)
    const areas = CONTENT.map((m) => m.area_m2)
    expect(Math.min(...areas)).toBeLessThanOrEqual(80)
    expect(Math.max(...areas)).toBeGreaterThanOrEqual(250)
    // الفئات الثلاث ممثَّلة: الفرز في الصفحة لا يعطي فئة فارغة
    expect(new Set(areas.map(bandOf)).size).toBe(3)
  })

  it('لكلّ نموذج نصّ باللغتين ومعطيات متناسقة', () => {
    for (const m of CONTENT) {
      expect(m.title_ar.length, m.slug).toBeGreaterThan(3)
      expect(m.title_fr.length, m.slug).toBeGreaterThan(3)
      expect(m.summary_ar.length, m.slug).toBeGreaterThan(20)
      expect(m.summary_fr.length, m.slug).toBeGreaterThan(20)
      // نفس قائمة المحاكي وقيد القاعدة (ترحيل simulateur_etapes)
      expect(['maison', 'villa', 'duplex', 'appartement', 'autre'], m.slug).toContain(m.housing_type)
      expect(m.floors, m.slug).toBeGreaterThanOrEqual(1)
      expect(m.bedrooms, m.slug).toBeGreaterThanOrEqual(1)
      expect(m.bathrooms, m.slug).toBeGreaterThanOrEqual(1)
      // أكبر مساحةً = لا أقلّ غرفاً بكثير: مثال مغلوط يُكشف هنا
      expect(m.area_m2 / m.bedrooms, m.slug).toBeGreaterThanOrEqual(30)
      expect(m.area_m2 / m.bedrooms, m.slug).toBeLessThanOrEqual(80)
    }
  })

  it('العنوان العربي بلا حروف لاتينية ولا رقم بجانبها: لا شيء ينقلب', () => {
    for (const m of CONTENT) {
      expect(m.title_ar, m.slug).not.toMatch(/[A-Za-z]/)
      expect(m.summary_ar, m.slug).not.toMatch(/[A-Za-z][^؀-ۿA-Za-z\d]{1,6}\d|\d[^؀-ۿA-Za-z\d]{0,3}[A-Za-z]/)
    }
  })

  it('لكلّ نموذج مخطّطاه (3D و2D) وصورة تمثّله: واجهة، أو داخل للشقّة', () => {
    for (const m of CONTENT) {
      const has = (kind: string) => existsSync(join('content', 'modeles', m.slug, `${kind}.webp`))
      expect(has('plan2d'), `${m.slug}: plan2d`).toBe(true)
      expect(has('plan3d'), `${m.slug}: plan3d`).toBe(true)
      expect(has('exterior') || has('interior'), `${m.slug}: cover`).toBe(true)
    }
  })

  it('ولكلّ نموذج صورة من الداخل: «أمثلة ديكور للبيوت» طلبٌ من صاحب المشروع', () => {
    for (const m of CONTENT) expect(existsSync(join('content', 'modeles', m.slug, 'interior.webp')), m.slug).toBe(true)
    // صفحة النماذج تجمعها في قسم واحد، وصفحة النموذج تعرضها بعرض الصفحة بعد المخطّطين
    // التصميم (07/12/2026): «أفكار للداخل» (md-inside) من صور الداخل، والضغطة تحلّ نموذجها
    const list = read('components/ds/modeles/ModelsDs.tsx')
    expect(list).toContain('m.g.filter((x) => x[1] === 3)')
    expect(list).toContain("{L('أفكار للداخل', 'Des idées pour l’intérieur')}")
    const page = read('app/[locale]/modeles/[slug]/page.tsx')
    expect(page.indexOf('plans.map(')).toBeGreaterThan(-1)
    expect(page.indexOf('views.map(')).toBeGreaterThan(page.indexOf('plans.map('))
  })

  it('الصور الأصلية الثقيلة لا تدخل المستودع', () => {
    expect(read('.gitignore')).toContain('content/modeles/_raw/')
  })
})

describe('الصورة التي تمثّل النموذج وترتيب المعرض', () => {
  const img = (kind: string, sort = 10) => ({ kind, sort })

  it('البطاقة: الواجهة أوّلاً، ثمّ الداخل، ثمّ المخطّطات', () => {
    expect(coverOf([img('plan2d'), img('plan3d'), img('exterior')])?.kind).toBe('exterior')
    expect(coverOf([img('plan2d'), img('plan3d'), img('interior')])?.kind).toBe('interior')
    expect(coverOf([img('plan2d'), img('plan3d')])?.kind).toBe('plan3d')
    expect(coverOf([])).toBeNull()
  })

  it('الصفحة: واجهة، مخطّط 3D، مخطّط 2D، ثمّ الداخل', () => {
    expect(galleryOrder([img('interior'), img('plan2d'), img('exterior'), img('plan3d')]).map((i) => i.kind)).toEqual([...MODEL_IMAGE_KINDS])
  })

  it('فئات المساحة', () => {
    expect([70, 99.9, 100, 160, 160.5, 300].map(bandOf)).toEqual(['small', 'small', 'medium', 'medium', 'large', 'large'])
  })
})

describe('النموذج مثال توضيحي، ويُقال ذلك', () => {
  it('الصفحتان العموميتان تحملان التنبيه: صور توضيحية بالذكاء الاصطناعي، لا مخطّطات تنفيذية', () => {
    expect(read('app/[locale]/modeles/[slug]/page.tsx')).toContain('t.models.disclaimer')
    // المعرض = modeles.html (07/12/2026): نفس التنبيه بكلام التصميم (md-note)، بالعربي وبالفرنسي
    const note = read('components/ds/modeles/ModelsDs.tsx')
    expect(note).toContain('تصاور النماذج معمولة بالذكاء الاصطناعي')
    expect(note).toContain('générées par intelligence artificielle')
    expect(ar.models.disclaimer).toMatch(/توضيحية/)
    expect(ar.models.disclaimer).toMatch(/الذكاء الاصطناعي/)
    expect(ar.models.disclaimer).toMatch(/ليست مخطّطات تنفيذية/)
    expect(fr.models.disclaimer).toMatch(/intelligence artificielle/)
  })

  it('التقدير في صفحة النموذج من المحاكي نفسه، لا رقم مكتوب', () => {
    const page = read('app/[locale]/modeles/[slug]/page.tsx')
    // المراحل الثلاث لهذا النموذج من حسابٍ واحد — لا مستويات تشطيب
    // بطريقة البناء المختارة في الصفحة (التقليدي إن لم يُختر شيء) — 19/11/2026
    // بكلّ طريقة مسبقاً، والزائر يبدّل في المتصفّح (components/ModelMethods.tsx, 04/12/2026)
    // وبالجهة الأرخص والأغلى كي الحاسبة الذكية مفتوحة («من… إلى…»، 05/12/2026)
    expect(page).toContain("runSimulation({ type: model.housing_type, stage: '', area: model.area_m2, floors: model.floors, choices: wilaya ? { h_wil: wilaya } : {}, method: code })")
    expect(page).toContain('run.result.stages')
    expect(page).toContain('config.settings.published')
    expect(page).not.toMatch(/\d{4,}/)
    expect(read('content/modeles/models.json')).not.toMatch(/price|prix|budget/i)
  })
})

describe('النماذج تُدار من اللوحة، والمنشور وحده يُرى', () => {
  it('لا نموذج يُزرع من ترحيل', () => {
    expect(SQL).not.toMatch(/insert into house_models/)
    expect(SQL).toContain("status house_model_status not null default 'draft'")
    expect(SQL).toContain('alter table house_models enable row level security;')
    expect(SQL).toContain('alter table house_model_images enable row level security;')
  })

  it('الصفحات العمومية تقرأ المنشور فقط', () => {
    const queries = read('lib/model-queries.ts')
    const published = queries.slice(queries.indexOf('export const getPublishedModels'), queries.indexOf('/** للإدارة'))
    // الحافظة العمومية (السرعة، 25/11/2026) تقرا نفس الدالّة
    expect(read('lib/public-cache.ts')).toContain("kept('models', () => getPublishedModels())")
    expect(published.match(/\.eq\('status', 'published'\)/g)?.length).toBe(2)
    for (const page of ['app/[locale]/modeles/models-list.tsx', 'app/[locale]/modeles/[slug]/page.tsx']) {
      const src = read(page)
      expect(src, page).toMatch(/getPublishedModels?\(|publicModels?\(/)
      expect(src, page).not.toMatch(/getAllModels|getModelById|from\('house_models'\)/)
    }
    // الصفحة الأولى (التصميم، 06/12/2026) ما عادش تعرض نماذج؛ وما تقراش الجدول مباشرة
    expect(read('app/[locale]/page.tsx')).not.toMatch(/getAllModels|getModelById|from\('house_models'\)/)
  })

  it('كلّ عملية بصلاحية معالجة المطالب؛ ونموذج بلا صورة لا يُنشر', () => {
    for (const name of ['saveModelAction', 'setModelStatusAction', 'uploadModelImageAction', 'deleteModelImageAction']) {
      expect(bodyOf(ACTIONS, name), name).toContain("await requireStaff(locale, 'citizens.models')")
    }
    expect(bodyOf(ACTIONS, 'setModelStatusAction')).toContain("redirect(withFlash(page, 'err', 'model_no_image'))")
    // الحفظ لا ينشر
    expect(bodyOf(ACTIONS, 'saveModelAction')).not.toMatch(/status:/)
  })

  it('مطلبٌ على نموذج: النموذج منشورٌ فعلاً', () => {
    const portal = read('lib/actions/citizen-portal.ts')
    expect(bodyOf(portal, 'depositRequestAction')).toMatch(/from\('house_models'\)\.select\('id'\)\.eq\('id', modelId\)\.eq\('status', 'published'\)/)
  })

  it('التحميل من المستودع: منشور محلّياً، مسودّة على غير المحلّي إلّا بطلب صريح، ولا يدهس حالة موجودة', () => {
    const seed = read('scripts/seed-models.mjs')
    // على غير المحلّي: مسودّة، والنشر يُطلب بـ PUBLISH_MODELS=1 لا يأتي وحده
    expect(seed).toContain("const status = local || process.env.PUBLISH_MODELS === '1' ? 'published' : 'draft'")
    expect(seed).toContain("process.env.ALLOW_REMOTE_SEED !== '1'")
    // النموذج الموجود: نصوصه تُحدَّث من الملفّ، وحالته لا تُكتب
    expect(seed).toMatch(/update\(model\)\.eq\('id', id\)/)
  })
})
