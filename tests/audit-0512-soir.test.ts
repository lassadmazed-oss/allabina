import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (p: string) => readFileSync(p, 'utf8')

/**
 * أوديت 05/12/2026 العشية — النشرة التقنية (صاحب المشروع: «باهي اخدمها، سجل وانشر»):
 * 1. حافظة Vercel تقعد من نشرة لنشرة: النشرة في مفتاح الحافظة، باش الجديدة ما تقراش شكل القديمة
 * 2. قراءة فشلت ≠ «موش موجود»: صفحات الشريك والقطعة والنموذج والقصّة والطريقة ما تحفظش 404 كي القاعدة ما تجاوبش
 * 6. «لبنة بلبنة» على التليفون: الأزرار 44 بيكسل
 * 8. روابط التسجيل للزائر تمشي طول لـ«ادخل برقمك» (كانت تمرّ بتحويلة 307)
 */
describe('أوديت 05/12 العشية — المشكل 1: الحافظة بعد النشر', () => {
  const cache = read('lib/public-cache.ts')
  it('كلّ مفتاح فيه النشرة (VERCEL_DEPLOYMENT_ID)، والتفريغ يقعد بالـtag', () => {
    expect(cache).toContain("export const KEEP_BUILD = process.env.VERCEL_DEPLOYMENT_ID || 'local'")
    expect(cache).toContain("export const keepKey = (key: string): string[] => ['public', KEEP_BUILD, key]")
    expect(cache).toContain('cache(unstable_cache(read, keepKey(key), KEEP))')
    expect(cache).toContain('const stored = unstable_cache(load, keepKey(key), KEEP)')
    expect(cache).not.toContain("['public', key]")
    expect(cache).toContain('const KEEP = { tags: [PUBLIC_TAG], revalidate: 300 }')
  })
  it('حتّى حافظة أخرى برّا lib/public-cache.ts', () => {
    for (const p of ['lib/hasiba-data.ts', 'lib/lbina-data.ts', 'lib/partner-queries.ts', 'lib/choice-queries.ts', 'lib/model-queries.ts']) {
      expect(read(p)).not.toContain('unstable_cache(')
    }
  })
})

describe('أوديت 05/12 العشية — المشكل 2: قراءة فشلت ما تولّيش 404', () => {
  const cases: [string, string, string][] = [
    ['lib/partner-queries.ts', "const { data, error } = await sb().from('partner_directory').select(DIRECTORY).eq('ref', ref).eq('is_house', false).maybeSingle()", 'partner_directory'],
    ['lib/choice-queries.ts', "const { data, error } = await sb().from('choice_catalogue').select(CATALOGUE).eq('ref', ref).maybeSingle()", 'choice_catalogue'],
    ['lib/model-queries.ts', "const { data, error } = await sb().from('house_models').select(FIELDS).eq('slug', slug).eq('status', 'published').maybeSingle()", 'house_models'],
    ['lib/site-queries.ts', "const { data, error } = await sb().from('success_stories').select(STORY_PUBLIC).eq('slug', slug).eq('status', 'published').maybeSingle()", 'success_stories'],
    ['lib/construction-queries.ts', "const { data: method, error } = await sb().from('construction_methods')", 'construction_methods'],
  ]
  for (const [file, query, table] of cases) {
    it(`${table}: الغلطة ترمي قبل «موش موجود»`, () => {
      const src = read(file)
      const at = src.indexOf(query)
      expect(at).toBeGreaterThan(-1)
      const after = src.slice(at, at + 600)
      const thrown = after.indexOf(`if (error) throw new Error(\`${table}: \${error.code ?? 'read failed'}\`)`)
      expect(thrown).toBeGreaterThan(-1)
      const missing = Math.max(after.indexOf('if (!data) return null'), after.indexOf('if (!method) return null'), after.indexOf('return data ? shape('))
      expect(missing).toBeGreaterThan(thrown)
    })
  }
})

describe('أوديت 05/12 العشية — المشكل 6: أزرار «لبنة بلبنة» على التليفون', () => {
  const css = read('app/globals.css')
  // speed 10/12/2026: the old simulator form's rules (.sim-preset…) moved to styles/v4/sim-legacy.css; .sim-range stays
  const legacy = read('styles/v4/sim-legacy.css')
  const rule = (selector: string, from = css) => {
    const at = from.indexOf(`${selector} {`)
    expect(at, selector).toBeGreaterThan(-1)
    return from.slice(at, from.indexOf('}', at))
  }
  it('الأزرار السريعة (المحاكي) 44 بيكسل', () => {
    expect(rule('.sim-preset', legacy)).toContain('min-height: 2.75rem')
    expect(rule('.sim-range')).toContain('height: 8px')
  })
  // الصفحة = brique-par-brique.html متاع التصميم (07/12/2026): الأزرار والشريط بشكل التصميم، والمساحة اللي تتلمس 44
  it('«لبنة بلبنة» بالتصميم: المبالغ الجاهزة والباقات والشريط يتلمسو على 44', () => {
    const ds = read('styles/ds-b3.css')
    expect(ds).toContain(':where(.ds-c-brique) .bq-quick button::after, :where(.ds-c-brique) .bq-pack-go::after { content: ""; position: absolute; inset: -5px 0; }')
    expect(ds).toContain(':where(.ds-c-brique) .bq-range { box-sizing: content-box; padding-block: 18px; margin: -4px 0 -18px; background-clip: content-box; }')
    // الفرنسي يبدّل الصورة برك، موش الـclip
    expect(ds).toContain("[dir='ltr'] :where(.ds-c-brique) .bq-range { background-image: linear-gradient(to right,")
    const ui = read('components/ds/brique/BriqueProgram.tsx')
    expect(ui).toContain('className="bq-range"')
    // اللبنات في التليفون: 70 بيكسل في التصميم
    expect(read('styles/ds/brique.css')).toMatch(/\.bq-brick \{ align-items: center; justify-content: center; gap: 2px; min-height: 70px;/)
  })
})

describe('أوديت 05/12 العشية — المشكل 8: روابط التسجيل طول', () => {
  const files = [
    'components/ds/brique/BriqueProgram.tsx',
    'components/PublicHeader.tsx',
    'components/PublicPicks.tsx',
    'app/[locale]/choix/choix-view.tsx',
    // «ابدأ مشروعك» = commencer.html + devis.html (07/12/2026): «ابعثلنا» في معالج «ديفي على البلان»
    'components/ds/wizard/PlanWizard.tsx',
    'app/[locale]/connexion/page.tsx',
    'app/[locale]/contact/page.tsx',
    'app/[locale]/modeles/[slug]/page.tsx',
    'app/[locale]/offres/page.tsx',
    'app/[locale]/projet/page.tsx',
    'app/[locale]/simulateur/simulateur-view.tsx',
  ]
  it('صفحات الزوّار ما تبعثش لـ /client/inscription (تحويلة 307 لـ /client/entrer)', () => {
    for (const f of files) {
      const src = read(f)
      expect(src, f).not.toContain('client/inscription')
      expect(src, f).toContain('client/entrer')
    }
  })
  it('الباب يقعد يخدم في الزوز: الكود مسكّر ← «ادخل» يرجّع للتسجيل القديم', () => {
    const enter = read('app/[locale]/client/entrer/page.tsx')
    // السرعة 18 (21/12/2026): codeFlow() يتقرا مع الجلسة والولايات، والتحويل هو هو
    expect(enter).toContain('const [session, flow, governorates] = await Promise.all([getSession(), codeFlow(), getGovernorates()])')
    expect(enter).toContain('if (!flow) redirect(clientDoor(locale, next, false))')
    expect(enter).toContain('const next = asked !== \'\' && citizenNext(asked, locale) === asked ? asked : \'\'')
  })
  it('الحساب اللي ما فيهوش ملفّ حريف يقعد يمشي لـ«افتح فضاء الحريف»', () => {
    expect(read('components/AccountGate.tsx')).toContain('`/${locale}/client/inscription?next=${encodeURIComponent(citizenNext(next, locale))}`')
    expect(read('lib/auth.ts')).toContain('if (!session.citizenId) redirect(`/${locale}/client/inscription`)')
  })
})
