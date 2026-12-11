import { describe, expect, it } from 'vitest'
import { perkRows } from '@/components/ds/packs/perks'

/** 11/12/2026 («كمّل لوّج على حاجات أخرى ما تركبش»): الباكات كتبت «حتّى 25 مشروع مرجعية» */
const plain = (s: string) => s.replace(/[⁦-⁩]/g, '')
const rows = (refs: number) =>
  plain(perkRows({ max_photos: 6, max_articles: 10, shows_phone: true, has_banner: false, featured: false, max_ref_projects: refs }, 'catalogue', 'ar').map((r) => r.t).join(' | '))

describe('الصفة تتبع المعدود في الباكات', () => {
  it('«مشروع مرجعي» و«مشاريع مرجعية»', () => {
    expect(rows(25)).toContain('حتّى 25 مشروع مرجعي في صفحتك')
    expect(rows(3)).toContain('حتّى 3 مشاريع مرجعية في صفحتك')
    expect(rows(1)).toContain('حتّى 1 مشروع مرجعي في صفحتك')
    expect(rows(2)).toContain('حتّى زوز مشاريع مرجعية في صفحتك')
    expect(rows(25)).not.toContain('مشروع مرجعية')
  })
})

describe('صفحة الباكات: العملة في سطر العام كيف «فضاء المحترفين»', () => {
  it('«ولا 950,400 د.ت للعام»، «يعني 79,200 د.ت في الشهر»', async () => {
    const { readFileSync } = await import('node:fs')
    const src = readFileSync('components/ds/packs/PacksDs.tsx', 'utf8')
    expect(src).toContain("{L('ولا', 'ou')} <bdi>{fmt(p.year)}</bdi> {L('د.ت للعام', 'DT l’année')}")
    expect(src).toContain("<bdi>{fmt(price.v / 12)}</bdi> {L('د.ت في الشهر', 'DT par mois')}")
  })
})

describe('الاختيارات ودليل الشركاء: الكلمة تتبع الرقم', () => {
  it('«16 قطعة عند 5 شركات»، «3 اختيارات»، «4 شركاء»، «4 قطع»، «5 تصاميم»', async () => {
    const { readFileSync } = await import('node:fs')
    const choix = readFileSync('app/[locale]/choix/choix-view.tsx', 'utf8')
    expect(choix).toContain("const FIRMS: [string, string] = ['شركة', 'شركات']")
    expect(choix).toContain("{nWord(everything.length, ARTICLES, ARTICLES_FR)} {k.at} <bdi>{allFirms}</bdi> {nWord(allFirms, FIRMS, FIRMS_FR)}")
    expect(choix).toContain("nWord(picks.length, ['اختيار', 'اختيارات'], ['choix', 'choix'])")
    expect(choix).not.toMatch(/\{k\.(articles|companies)\}/)
    const dir = readFileSync('components/ds/partenaires/PartnersDirectory.tsx', 'utf8')
    expect(dir).toContain('{nWord(res.length, w.count, w.countMany)} {w.summary}')
    expect(dir).toContain('nWord(p.count, w.design, w.designMany) : nWord(p.count, w.piece, w.pieceMany)')
    const view = readFileSync('app/[locale]/partenaires/partenaires-view.tsx', 'utf8')
    expect(view).toContain("countMany: L('شركاء', 'partenaires')")
    expect(view).toContain("pieceMany: L('قطع', 'articles')")
    expect(view).toContain("designMany: L('تصاميم', 'conceptions')")
  })
})

describe('صفحة المعماري: الأعداد والكتبة', () => {
  it('«1 اختصاص»، «2 تصميم» كيف بقيّة الموقع، و«اسألو»', async () => {
    const { readFileSync } = await import('node:fs')
    const src = readFileSync('components/ds/architecte/ArchitectDs.tsx', 'utf8')
    expect(src).toContain("arCount(n, 'اختصاص', 'اختصاصات')")
    expect(src).toContain("arCount(n, 'تصميم', 'تصاميم')")
    expect(src).toContain('<span>{specsWord(specs.length)}</span>')
    expect(src).not.toContain("{L('اختصاصات', 'spécialités')}")
    expect(src).not.toContain('إسألو')
  })
})

describe('«كلّ أنواع المشاريع» و«من نحنا»', () => {
  it('التهيئة «على اختياراتك» كيف «ابدأ مشروعك»، و«الديفي»، و«شركائنا»', async () => {
    const { readFileSync } = await import('node:fs')
    const types = readFileSync('app/[locale]/projets/page.tsx', 'utf8')
    expect(types).toContain("const choice = (x: { key: string }) => x.key === 'amenagement'")
    expect(types).toContain("{choice(x) ? choiceTag : x.calc ? j.tagCalc : j.tagPlan}")
    expect(types).toContain('بناء دار وسور: تعطينا القياس وتشوف الكلفة توّا')
    expect(types).not.toContain('بناء دار، سور وتهيئة محلّ: تعطينا القياس')
    const about = readFileSync('app/[locale]/presentation/page.tsx', 'utf8')
    expect(about).not.toContain('الدوفي')
    expect(about).toContain('منتجات شركائنا في الكاتالوج')
  })
})

describe('«الإعدادات» متاع الحريف: الإيميل موش «اختياري»', () => {
  it('الحقل مطلوب، والسيرفر يرفض الفارغ (الفريق لا)', async () => {
    const { readFileSync } = await import('node:fs')
    const page = readFileSync('app/[locale]/citoyen/(espace)/profil/page.tsx', 'utf8')
    expect(page).not.toContain('x.details.optional')
    expect(page).toContain("required={session.kind !== 'staff'}")
    const act = readFileSync('lib/actions/citizen-account.ts', 'utf8')
    expect(act).toContain("if (!email && session.kind !== 'staff') redirect(back(locale, 'details', 'err', 'email_required'))")
    const txt = readFileSync('lib/i18n/v4/settings.ts', 'utf8')
    expect(txt).toContain("email_required: 'اكتب إيميلك: عليه توصلك فواتيرك وأخبار حسابك.'")
    expect(txt).toContain("email_required: 'Saisissez votre e-mail : vos factures")
    expect(txt).not.toContain("optional: 'اختياري'")
  })
})

describe('فضاء المزوّد: الكلمة تتبع الرقم بالفرنسي والعربي', () => {
  it('«1 article» / «5 موادّ»، و«Photos : 1 sur 20» بلا جمع غالط', async () => {
    const { readFileSync } = await import('node:fs')
    const page = readFileSync('app/[locale]/fournisseur/(portal)/demandes/page.tsx', 'utf8')
    expect(page).toContain("locale === 'fr' ? (x.items > 1 ? r.itemsMany : r.items) : arCount(x.items, r.items, r.itemsMany)")
    const esp = readFileSync('lib/i18n/v4/espaces.ts', 'utf8')
    expect(esp).toContain("items: 'مادّة',\n    itemsMany: 'موادّ',")
    expect(esp).toContain("items: 'article',\n    itemsMany: 'articles',")
    expect(esp).not.toContain("\"L'équipe attend vos prix")
    const pt = readFileSync('lib/i18n/esp-partenaire.ts', 'utf8')
    expect(pt).toContain("usedPhotos: 'Photos : {x} sur {y}'")
    expect(pt).not.toContain("'{x} photos sur {y}'")
    expect(pt).not.toContain('modèle(s)')
  })
})

describe('الأعداد المكتوبة في الكود (11/12/2026)', () => {
  it('frCount، والبنوك والتصاور والقطع بـ arCount', async () => {
    const { readFileSync } = await import('node:fs')
    const { frCount } = await import('@/lib/format')
    expect([0, 1, 2, 12].map((n) => frCount(n, 'jour', 'jours'))).toEqual(['jour', 'jour', 'jours', 'jours'])
    const home = readFileSync('components/ds/home/HomeLbinaDs.tsx', 'utf8')
    expect(home).toContain("environ ${next.days} ${frCount(next.days, 'jour', 'jours')} de travail")
    expect(home).toContain("${plan.unlocked} ${frCount(plan.unlocked, 'étape', 'étapes')} sur")
    expect(readFileSync('app/[locale]/financement/page.tsx', 'utf8')).toContain("arCount(banks.length, 'بنك شريك', 'بنوك شريكة')")
    const pro = readFileSync('components/ds/pro/ProLive.tsx', 'utf8')
    expect(pro).toContain("arCount(p.photos, 'تصويرة', 'تصاور')")
    expect(pro).not.toContain('p.photos <= 10')
  })
})

describe('«Tri :» و«4 types :» و«180 000 DT» ما يتقسمش (11/12/2026)', () => {
  it('النقطتين بالفرنسي بفراغ رفيع، الأنواع والنماذج تتبع الرقم، والآلاف بفراغ ما يتقسمش', async () => {
    const { readFileSync } = await import('node:fs')
    const choix = readFileSync('app/[locale]/choix/choix-view.tsx', 'utf8')
    expect(choix).toContain("{k.sort}{L(':', '\\u202F:')}</span>")
    const models = readFileSync('app/[locale]/modeles/models-list.tsx', 'utf8')
    expect(models).toContain("arCount(models.length, 'نموذج', 'نماذج')")
    expect(models).toContain("arCount(types.length, 'نوع', 'أنواع'), frCount(types.length, 'type', 'types'))}{L(':', '\\u202F:')}")
    for (const f of ['lib/i18n/fr.ts', 'components/ds/brique/BriqueProgram.tsx', 'components/PublicHeader.tsx']) {
      const src = readFileSync(f, 'utf8')
      expect(src, f).not.toContain('180 000')
      expect(src, f).toContain('180\u00A0000\u00A0DT')
    }
    expect(readFileSync('lib/i18n/fr.ts', 'utf8')).not.toContain('Plus de 1 000 lignes')
    expect(readFileSync('app/[locale]/presentation/page.tsx', 'utf8')).toContain('<b dir="ltr">1\u00A0450</b>')
  })
})
