import Link from 'next/link'
import PartnersBack from '@/components/ds/partenaires/PartnersBack'
import PartnersDirectory, { type DirMetier, type DirRow, type DirWords } from '@/components/ds/partenaires/PartnersDirectory'
import { metierIcon, metierOrder } from '@/components/ds/partenaires/metiers'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import PublicHeader from '@/components/PublicHeader'
import type { Session } from '@/lib/auth'
import { TRADE_ICONS, normalizeSearch, toPage } from '@/lib/catalogue'
import { displayPhone } from '@/lib/citizens'
import { partnerIn, tagsIn } from '@/lib/french-text'
import { getDict, nameOf, type Locale } from '@/lib/i18n'
import { isExampleName } from '@/lib/opening'
import { taglineOf } from '@/lib/partner-profile'
import { TRADES, isTrade, partnerSlug, tradeHasBranches } from '@/lib/partners'
import { publicBranchZones, publicCatalogue, publicCatalogueCounts, publicDesignCounts, publicDirectory, publicGovernorates, publicPartnerMeta } from '@/lib/public-cache'
import { PARTNER_GROUPS, groupOf, isPartnerGroup, perkIn } from '@/lib/shuraka'
import { companySignupPath } from '@/lib/spaces'
import '@/styles/ds/partenaires.css'
import '@/styles/ds-b2/partenaires.css'

export type PartnersQuery = { metier?: string; zone?: string; q?: string; p?: string; groupe?: string; avantage?: string; vedette?: string }

/** «… (مثال)» ← الاسم بلا العلامة (العلامة «مثال» تبان وحدها في البطاقة، كيما التصميم) */
const withoutExample = (name: string): string => name.replace(/\s*\((مثال|exemple)\)\s*$/i, '')
/** اسم بالحروف اللاتينية برك (FATISKA design): يتكتب كلمة كبيرة والباقي صغير، كيما pc-word في التصميم */
const latinWord = (name: string): [string, string] | null => {
  if (/[؀-ۿ]/.test(name) || !/[A-Za-z]/.test(name)) return null
  const [head, ...rest] = name.trim().split(/\s+/)
  return [head, rest.join(' ')]
}

/**
 * «شركاء اللَّبنة» = partenaires.html متاع التصميم كيما هو (07/12/2026، إعادة التصميم الكاملة: «use every design I made
 * exactly»): الواجهة (الشارة، العنوان، السطر، تبويبات المجموعات، البحث والولاية)، عمود «الأصناف» بأعدادها و«أصناف
 * أخرى»، البطاقات (الغلاف، الصنف، النجمة، الشعار على طرف الغلاف، العدد، الاسم، السطر، الولاية)، «شوف أكثر»، و«عندك
 * منتَج أو خدمة في البناء؟». الحركة (partenaires.js) في components/ds/partenaires/PartnersDirectory.tsx.
 *
 * المعطيات من الدليل (partner_directory: حساب مفعّل وباك جارٍ، المميّز أوّلاً): الغلاف = صورة من صورو، ولّا تصميم
 * منشور (المعماري)، ولّا قطعة من الكاتالوج؛ الشعار؛ عدد القطع (ولّا التصاميم للمعماري)؛ «موثّق»؛ الامتياز؛ الفروع.
 * الشركات المكتوبة في partners-data.js ما تتنقلش: الشركات الحقيقية ما تبانش قبل ما تمضي.
 *
 * صفحة عمومية مخبّية (04/12/2026): «/partenaires» بلا فرز تتحضّر مرّة وتتخبّى (./page.tsx)؛ بالفرز الـmiddleware
 * يبعثها لـ«/partenaires/f/<قطعة>» المخبّية، والبحث بالكلام لـ«/partenaires/filtre» (بالجلسة).
 */
export default async function PartnersView({ locale, sp, session }: { locale: Locale; sp: PartnersQuery; session?: Session | null }) {
  const t = getDict(locale)
  const p = t.partners
  const k = t.cat
  const s = t.shuraka
  const L = pick(locale)
  const [directory, governorates] = await Promise.all([publicDirectory(undefined, undefined, undefined), publicGovernorates()])
  // النصوص بالفرنسية (04/12/2026): الاسم والسطر بالفرنسية كي يكونو — والبحث يلقاهم زادة
  const everyone = directory.map((x) => ({ ...partnerIn(locale, x), tags: tagsIn(locale, x.tags), perk: perkIn(locale, x), example: isExampleName(x.company_name) }))
  const ids = everyone.map((x) => x.supplier_id)
  const [meta, branchZones, articleCounts, designCounts, catalogue] = await Promise.all([
    publicPartnerMeta(ids),
    // الفروع (04/12/2026): الشركة تبان في ولاية مقرّها وفي ولاية كلّ فرع من فروعها
    publicBranchZones(everyone.filter((x) => tradeHasBranches(x.trade)).map((x) => x.supplier_id)),
    publicCatalogueCounts(ids),
    publicDesignCounts(everyone.filter((x) => x.trade === 'architecte' || x.trade === 'architecteinterieur').map((x) => x.supplier_id)),
    // غلاف الشريك اللي ما نزّلش صورة: أوّل قطعة بصورتها في كتالوجو (كيما ALB_PIC في التصميم)
    publicCatalogue(undefined, undefined),
  ])
  const zonesOf = (x: { supplier_id: string; governorate_code: string | null }): string[] => [
    ...(x.governorate_code ? [x.governorate_code] : []),
    ...(branchZones.get(x.supplier_id) ?? []),
  ]
  const pieceCover = new Map<string, string>()
  for (const a of catalogue) if (a.cover && !pieceCover.has(a.supplier_id)) pieceCover.set(a.supplier_id, a.cover)

  const zoneName = (code: string | null | undefined): string => {
    const g = code ? governorates.find((x) => x.code === code) : undefined
    return g ? nameOf(locale, g) : ''
  }

  // الفرز الأوّل من الرابط (الصفحة المخبّية بالفرز)؛ بعدها يتبدّل في المتصفّح
  const group = isPartnerGroup(sp.groupe) ? sp.groupe : ''
  // صنف من برّا المجموعة المختارة ما يتقراش (رابط قديم): المجموعة تغلب
  const trade = sp.metier && isTrade(sp.metier) && (!group || groupOf(sp.metier) === group) ? sp.metier : ''
  const zone = governorates.some((g) => g.code === sp.zone) ? (sp.zone as string) : ''
  const q = (sp.q ?? '').trim().slice(0, 60)

  const rows: DirRow[] = everyone.map((x) => {
    const isArchitect = x.trade === 'architecte' || x.trade === 'architecteinterieur'
    const designs = designCounts.get(x.supplier_id)
    const items = articleCounts.get(x.supplier_id) ?? 0
    const piece = pieceCover.get(x.supplier_id)
    const cover = x.cover ? `/api/files/partner/${x.cover}` : designs?.cover ? `/api/files/model/${designs.cover}` : piece ? `/api/files/partner/${piece}` : null
    const designCount = isArchitect ? (designs?.count ?? 0) : 0
    const count = designCount > 0 ? designCount : items
    const name = withoutExample(x.company_name)
    // نفس الحقول اللي يلوّج فيها البحث في الصفحة القديمة (matchesSearch): مطبّعة مرّة هنا، بلا كلمات مكرّرة
    const hay = [...new Set(normalizeSearch([x.company_name, x.tagline, x.presentation, p.trades[x.trade], x.address, x.perk.label, ...x.tags].filter(Boolean).join(' ')).split(' '))].join(' ')
    return {
      id: x.supplier_id,
      slug: partnerSlug(x.ref),
      name,
      word: x.example ? null : latinWord(name),
      example: x.example,
      trade: x.trade,
      group: groupOf(x.trade),
      zones: zonesOf(x),
      hq: x.governorate_code,
      city: zoneName(x.governorate_code),
      cover,
      logo: x.logo_media_id ? `/api/files/partner/${x.logo_media_id}` : null,
      line: taglineOf(x) ?? '',
      count,
      kind: count === 0 ? '' : designCount > 0 ? 'designs' : 'items',
      featured: x.featured,
      top: !!x.pinned_at,
      verified: meta.get(x.supplier_id)?.verified ?? false,
      perk: x.perk.label,
      hay,
      pin: x.lat !== null && x.lng !== null ? { lat: x.lat, lng: x.lng, icon: TRADE_ICONS[x.trade] ?? 'store', address: x.address, phone: x.phone ? displayPhone(x.phone) : null } : null,
    }
  })

  const present = new Set(everyone.flatMap(zonesOf))
  const zones = governorates.filter((g) => g.code === zone || present.has(g.code)).map((g) => ({ code: g.code, label: nameOf(locale, g) }))
  // كلّ الأصناف (24/11/2026)، بترتيب التصميم؛ الأعداد تتحسب في المتصفّح
  const metiers: DirMetier[] = TRADES.map((x) => ({ s: x, n: p.trades[x], g: groupOf(x), ic: metierIcon(x), o: metierOrder(x) }))

  /**
   * ما نوعدوش بحاجة ما فمّاش (أوديت 06/12/2026): مجموعة «البنوك» وحتّى بنك ما فمّا كانت تعطي صفحة فارغة، و«بلايصهم على
   * الخريطة» وحتّى شريك ما حطّ بلاصتو كانت تعطي خريطة فارغة. المجموعة والخريطة يبانو وحدهم كي يجي أوّل واحد.
   */
  const anyPin = everyone.some((x) => x.lat !== null && x.lng !== null)
  const hasBanks = everyone.some((x) => x.trade === 'banque')
  const groupsShown = PARTNER_GROUPS.filter((g) => g === group || everyone.some((x) => groupOf(x.trade) === g))
  const lede = hasBanks ? (anyPin ? s.lede : s.ledeNoMap) : anyPin ? s.ledeNoBanks : s.ledeNoBanksNoMap
  const signupHref = companySignupPath(locale)
  const to = (path: string) => `/${locale}${path}`

  const w: DirWords = {
    tabsLabel: s.groupsLabel,
    groups: { ...s.groups },
    q: L('شنوّة تلوّج؟', 'Que cherchez-vous ?'),
    zone: k.zone,
    anyZone: k.anyZone,
    go: L('رشّح', 'Filtrer'),
    cats: L('الأصناف', 'Les catégories'),
    all: L('الكلّ', 'Tous'),
    zeroTitle: L('أصناف أخرى', 'Autres catégories'),
    zeroHint: L('مازال ما فمّاش شركاء فيها، سجّل شركتك وكون الأوّل.', 'Pas encore de partenaire ici : inscrivez votre entreprise et soyez le premier.'),
    flags: L('فرز آخر', 'Autres filtres'),
    perkOnly: s.perkOnly,
    featuredOnly: s.featuredOnly,
    count: L('شريك', 'partenaire'),
    countMany: L('شركاء', 'partenaires'),
    summary: anyPin ? s.summary : s.summaryNoMap,
    remove: k.remove,
    clearAll: L('نحّي الكلّ', 'Tout retirer'),
    featured: p.featured,
    top: t.v4public.home.top,
    verified: k.verifiedHint,
    inCatalogue: L('في الكتالوج', 'au catalogue'),
    piece: L('قطعة', 'article'),
    pieceMany: L('قطع', 'articles'),
    design: L('تصميم', 'conception'),
    designMany: L('تصاميم', 'conceptions'),
    branchIn: p.branchIn,
    emptyTitle: L('ما لقينا حتى شريك هنا', 'Aucun partenaire trouvé ici'),
    emptyHint: L('بدّل الصنف ولّا الولاية، ولّا نحّي البحث.', 'Changez de catégorie ou de gouvernorat, ou retirez la recherche.'),
    emptyDirectory: p.empty,
    clear: L('نحّي الفلاتر', 'Retirer les filtres'),
    signup: L('سجّل شركتك', 'Inscrivez votre entreprise'),
    shown: k.shown,
    of: k.of,
    more: k.more,
    layoutLabel: s.layout.label,
    layouts: { grid: s.layout.grid, split: s.layout.split, map: s.layout.map },
    mapTitle: s.map.title,
    mapHint: s.map.hint,
    map: { open: s.map.open, loading: s.map.loading, empty: s.map.empty, all: s.map.all, regions: s.map.regions },
  }

  return (
    <>
      <PublicHeader locale={locale} t={t} session={session} path="/partenaires" overlay solid />
      <div className="ds ds-c-partenaires">
        <main id="main" className="pp">
          {/* ============ PARTNERS DIRECTORY ============ */}
          <PartnersDirectory
            locale={locale}
            rows={rows}
            metiers={metiers}
            groups={groupsShown}
            zones={zones}
            initial={{ groupe: group, metier: trade, zone, q, avantage: sp.avantage === '1', vedette: sp.vedette === '1' }}
            page={toPage(sp.p)}
            anyPin={anyPin}
            signupHref={signupHref}
            w={w}
            hero={
              <>
                <p className="pt-chip" data-up>
                  <Ic3d name="handshake" size={36} eager />
                  {hasBanks ? L('معماريون، مزوّدون وبنوك', 'Architectes, fournisseurs et banques') : L('معماريون ومزوّدون', 'Architectes et fournisseurs')}
                </p>
                <h1 id="pp-title" data-up style={v({ '--d': '.06s' })}>
                  {L('شركاء ', 'Les partenaires ')}
                  <span className="pt-gold">
                    {L('اللَّبنة', 'Al Labina')}
                    <svg className="pt-swoosh" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
                      <path d="M2 31C70 14 170 7 298 15c-120 1-214 9-290 24Z" />
                    </svg>
                  </span>
                  <span className="pt-spark" aria-hidden="true">
                    <i />
                    <i />
                  </span>
                </h1>
                <p className="pt-lead" data-up style={v({ '--d': '.12s' })}>
                  {lede}
                </p>
              </>
            }
          />

          <section className="pp-join" aria-labelledby="pp-join-title">
            <div className="container">
              <div className="pp-join-card" data-reveal>
                <svg className="pp-join-bricks" aria-hidden="true">
                  <rect width="100%" height="100%" fill="url(#bricks-dark)" />
                </svg>
                <Ic3d name="megaphone" size={96} className="pp-join-ic ic3d" />
                <div className="pp-join-txt">
                  <h2 id="pp-join-title">{L('عندك منتَج أو خدمة في البناء؟', 'Vous avez un produit ou un service pour le bâtiment ?')}</h2>
                  <p>{L('خذ بلاصتك في المنصّة: صفحة بأعمالك، وحرفاء يوصلوك.', 'Prenez votre place sur la plateforme : une page avec vos réalisations, et des clients qui viennent à vous.')}</p>
                </div>
                <div className="pp-join-acts">
                  <Link className="btn btn-dark btn-lg magnetic" href={to('/packs')}>
                    {L('شوف الباكات', 'Voir les packs')} <Ico id="arrow" className="i i-move" />
                  </Link>
                  <Link className="btn btn-outline-dark btn-lg" href={signupHref}>
                    {L('سجّل شركتك', 'Inscrivez votre entreprise')}
                  </Link>
                </div>
              </div>
            </div>
          </section>

          {/* جاي من التقدير ولّا من طلب مشروع (?from=…): كبسولة ترجّعك لمشروعك */}
          <PartnersBack locale={locale} />
        </main>
      </div>
    </>
  )
}
