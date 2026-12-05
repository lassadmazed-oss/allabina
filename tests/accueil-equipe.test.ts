import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { COMPANY, TEAM_PHOTO } from '@/lib/company'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * وجهة صاحب المشروع، 24/11/2026:
 *   «نقدّموا اللبنة من أوّل شاشة كفريق مسؤول على مشروعك. عوض ما نحطّوا المورّدين في الواجهة، نحطّوا تصويرة
 *   حقيقية لفريق اللبنة في الورشة، ومعاها توضيح شكون يتابع الحريف.
 *   اللبنة للبناء والإعمار · مقاولة بناء
 *   تتعاقد مع اللبنة، وتعرف شكون يتابع مشروعك
 *   العقد مع اللبنة. نتّفقوا معاك على الأشغال والكلفة، وكي تبدأ الورشة، مسؤول المشروع من فريقنا يتابع التنفيذ
 *   ويعلّمك وين وصلنا حتى التسليم.
 *   [احكيلنا على مشروعك] [تعرّف على فريقنا]
 *   بجنب التصويرة: بطاقة صغيرة بعنوان «مع شكون تتعامل؟» فيها سطرين: فريق اللبنة يحضّرلك الديفي والعقد، ومسؤول
 *   الورشة يتابع الأشغال ويجاوبك على أسئلتك.
 *   الكاتالوج يبقى ظاهر في القائمة، وواجهة الشركاء والإعلانات تجي بعد تقديم الفريق وأعماله. هكّا الحريف
 *   يتعرّف على الناس اللي باش تخدم معاه قبل ما يشوف شكون يزوّد المواد.»
 */

const read = (file: string) => readFileSync(file, 'utf8')
const HOME = read('app/[locale]/page.tsx')
const ABOUT = read('app/[locale]/presentation/page.tsx')
const WHO = read('components/TeamWho.tsx')
const HEADER = read('components/PublicHeader.tsx')
/** اسم العلامة يُكتب بشدّته في الموقع كلّه: المقارنة بكلامه تتجاهل الحركات */
const plain = (text: string) => text.replace(/[ً-ْ]/g, '')

describe('أوّل شاشة: اللَّبنة كفريق مسؤول على مشروعك', () => {
  it('النصوص نصوصه، حرفاً بحرف', () => {
    const a = ar.accueil
    expect(`${COMPANY.legalName.ar} · ${a.heroKind}`).toBe('اللبنة للبناء والإعمار · مقاولة بناء')
    // الشعار في الواجهة (05/12/2026، سيف: «نحسبوها قبل ما نبنيوها. دونك هي اللي نخليوها في بلاصه تتعاقد مع اللبنه»)
    expect(`${a.heroTitle} ${a.heroTitleHl}.`).toBe('نحسبوها قبل ما نبنيوها.')
    expect(plain(a.heroBody)).toBe(plain('العقد مع اللبنة. نتّفقوا معاك على الأشغال والكلفة، وكي تبدأ الورشة، مسؤول المشروع من فريقنا يتابع التنفيذ ويعلّمك وين وصلنا حتى التسليم.'))
    expect(a.heroTalk).toBe('احكيلنا على مشروعك')
    expect(a.heroTeam).toBe('تعرّف على فريقنا')
    expect(a.whoTitle).toBe('مع شكون تتعامل؟')
    expect(a.whoLines.map(plain)).toEqual([plain('فريق اللبنة يحضّرلك الديفي والعقد.'), plain('مسؤول الورشة يتابع الأشغال ويجاوبك على أسئلتك.')])
  })

  it('الفرنسية تحمل نفس المفاتيح ونفس عدد الأسطر', () => {
    const keys = ['heroKind', 'heroTitle', 'heroTitleHl', 'heroBody', 'heroTalk', 'heroTeam', 'whoTitle', 'teamTitle', 'teamPhotoAlt'] as const
    for (const key of keys) expect(fr.accueil[key].length, key).toBeGreaterThan(3)
    expect(fr.accueil.whoLines).toHaveLength(2)
    expect(`${fr.accueil.heroTitle} ${fr.accueil.heroTitleHl}.`).toBe('On chiffre avant de construire.')
  })

  it('الواجهة: الاسم الاجتماعي وما نحن، العنوان، الفقرة، فعلان، ثمّ التصويرة وبجنبها البطاقة', () => {
    const hero = HOME.slice(HOME.indexOf('<section className="home-hero'), HOME.indexOf('<HomePhases '))
    const order = ['{COMPANY.legalName[locale]} · {a.heroKind}', '{a.heroTitle} <span className="hero-hl">{a.heroTitleHl}</span>.\n              </h1>', '{a.heroBody}</p>', '<Link id="hero-start" href={deposit}', '{a.heroTalk}', '<Link id="hero-team-link"', '{a.heroTeam}', '<figure id="hero-team"', '<img src={TEAM_PHOTO.src}', '<TeamWho t={t} />']
    const at = order.map((piece) => hero.indexOf(piece))
    for (const [i, piece] of order.entries()) expect(at[i], piece).toBeGreaterThan(-1)
    expect([...at].sort((x, y) => x - y)).toEqual(at)
    // «احكيلنا على مشروعك» يفتح «ابدأ مشروعك»
    expect(HOME).toContain('const deposit = `/${locale}/commencer`')
    // لا موّرد ولا نموذج في أوّل شاشة
    expect(hero).not.toMatch(/AdShowcase|HomePartners|\/partenaires|\/modeles|featured/)
  })

  it('البطاقة: سطراه من القاموس وحده، بلا اسم ولا دور زائد', () => {
    expect(WHO).toContain('{a.whoTitle}')
    expect(WHO).toContain('{a.whoLines.map((line, i) => (')
    expect(ar.accueil.whoLines).toHaveLength(2)
    // لا اسم شخص في نصوص الواجهة (اسم الوكيل لا يُنشر — lib/company.ts)
    for (const dict of [ar, fr]) expect(JSON.stringify(dict.accueil)).not.toMatch(/Mazed|مزاد|Lassad|الأسعد|لسعد/i)
  })
})

describe('التصويرة: الحقيقية وحدها تُقدَّم على أنّها الفريق', () => {
  it('ما دامت لم تصل: لا وصف «فريق اللَّبنة» على صورة مصنوعة، ولا تُعرض تحت عنوان الفريق', () => {
    expect(TEAM_PHOTO.isTeam).toBe(false)
    expect(TEAM_PHOTO.src).toBe('/accueil/chantier-hero.webp')
    expect(HOME).toContain("alt={TEAM_PHOTO.isTeam ? a.teamPhotoAlt : ''}")
    // في «من نحن؟» التصويرة تحت عنوان «فريق اللَّبنة»: تُعرض للتصويرة الحقيقية فقط
    expect(ABOUT).toContain('{TEAM_PHOTO.isTeam && (')
    expect(ABOUT.split('<img ').length - 1).toBe(1)
  })
})

describe('«تعرّف على فريقنا» يفتح شاشة جديدة: «من نحن؟» على الفريق', () => {
  it('الرابط إلى القسم، والقسم بكلامه', () => {
    expect(HOME).toContain('<Link id="hero-team-link" href={`/${locale}/presentation#equipe`}')
    expect(ABOUT).toContain('<section id="equipe" className="mt-8 scroll-mt-24')
    expect(ABOUT).toContain('{t.accueil.teamTitle}')
    expect(ABOUT).toContain('{t.accueil.heroBody}')
    expect(ABOUT).toContain('<TeamWho t={t} as="h3"')
  })
})

describe('المورّدون بعد الفريق وأعماله، والقائمة كما هي', () => {
  it('واجهة الشركاء والإعلانات تنزل تحت المشاريع والنماذج والقصص؛ وشعارات الشركاء في آخر الصفحة', () => {
    // الحاسوب واللوحة: الواجهة بعد الفريق وأعماله كيما هي (24/11). الهاتف (25/11، «حطّ واجهة الشركاء قبل من أين تبدأ؟»): قبل الأبواب
    const order = ['<section className="home-hero', '<HomeAbout ', '<HomeWorks ', 'id="home-models"', 'id="stories"', '<AdShowcase locale={locale} t={t} className="max-sm:hidden" media="(min-width: 640px)" />', '<HomeJoin ', '<HomePartners ', '<HomeContact ']
    const at = order.map((piece) => HOME.indexOf(piece))
    for (const [i, piece] of order.entries()) expect(at[i], piece).toBeGreaterThan(-1)
    expect([...at].sort((x, y) => x - y)).toEqual(at)
    expect(HOME.split('<AdShowcase ').length - 1).toBe(2)
    expect(HOME).toContain('<AdShowcase locale={locale} t={t} id="ad-showcase-phone" className="sm:hidden" media="(max-width: 639.98px)" />')
    expect(HOME.indexOf('id="ad-showcase-phone"')).toBeLessThan(HOME.indexOf('<section id="home-quick"'))
  })

  it('«الكاتالوج يبقى ظاهر في القائمة»: القائمة لم تُمسّ — الشركاء فيها، والاختيارات داخل «ابدأ مشروعك»', () => {
    expect(HEADER).toContain("<Link href={to('/partenaires')} className={link}>")
    expect(HEADER).toContain("{ href: to('/partenaires'), label: t.partners.nav, icon: 'store' },")
    expect(HEADER).toContain("{ href: to('/commencer'), label: a.tabStart, icon: 'helmet', also: [to('/simulateur'), to('/choix')] },")
    // وفي أبواب الهاتف تحت الواجهة
    expect(HOME).toContain("{ href: `/${locale}/partenaires`, label: t.partners.nav, icon: 'store' },")
  })
})
