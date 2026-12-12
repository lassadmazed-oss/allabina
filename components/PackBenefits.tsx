import { currencyLabel, formatNumber, formatQuantity } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import { packOfferText } from '@/lib/i18n/v4/pack-offer'
import { isUnlimited, type Pack, type PackAudience } from '@/lib/partners'

/**
 * ما يعطيه الباك — بلغة من يقرؤه («باش ما نضيّعو حدّ»، صاحب المشروع، 19/11/2026)،
 * ومطوّر بالسعات الجديدة (كاتالوجات، صور/منتوج، مشاريع مرجعية؛ ومجموعات ومشاريع ملفّ أعمال المعماري)
 * والخدمة الواضحة داخل ملفّ المشروع.
 */
export default function PackBenefits({ pack, audience, t, dense = false, locale, welcomed = true, year = false }: { pack: Pack; audience: PackAudience; t: Dict; dense?: boolean; locale?: Locale; /** false: the partner already had a subscription, the welcome months are not his */ welcomed?: boolean; /** the yearly plan: the year paid and the months on top, a branch more for the year (10/12/2026) */ year?: boolean }) {
  const p = t.partners
  const isArch = audience === 'architect' || audience === 'interior'
  const leads = audience === 'architect' || audience === 'interior' ? p.bArchLeads : audience === 'bank' ? p.bBankLeads : p.bCatLeads
  const service = locale === 'fr' ? (pack.service_fr || pack.service_ar) : (pack.service_ar || pack.service_fr)
  // owner 10/12/2026: an unlimited limit (Infinity, lib/pack-limits.ts) is a word, not «0»; the welcome months; the branches
  const o = packOfferText(locale ?? 'ar')
  // a limit, or its own words when there is none («إلى حدّ بلا حدود» read badly)
  const upTo = (label: string, n: number, none: string) =>
    Number.isFinite(n) ? (
      <>
        {label} <span className="num font-bold">{formatQuantity(n)}</span>
      </>
    ) : (
      <span className="font-semibold">{none}</span>
    )
  const welcome = welcomed && !pack.is_free ? (pack.welcome_free_months ?? 0) : 0
  const branchPrice = pack.branch_monthly_price ?? null
  const branchShown = branchPrice !== null && branchPrice > 0 ? (year ? Math.round(branchPrice * 12 * 1000) / 1000 : branchPrice) : null
  const branchWords = branchShown !== null ? `${formatNumber(branchShown, Number.isInteger(branchShown) ? 0 : 3)} ${currencyLabel(locale ?? 'ar')}` : null
  const branches = audience === 'catalogue' || audience === 'bank' ? (year ? o.branchesYear : o.branches)(pack.branches_included ?? 0, branchWords) : null
  return (
    <ul className={`grid text-sm text-ink ${dense ? 'gap-1.5' : 'gap-2'}`}>
      {welcome > 0 && <li className="font-semibold text-gold">{year ? o.welcomeYear(welcome) : o.welcome(welcome)}</li>}
      {audience === 'architect' && <li>{p.bArchPage}</li>}
      {audience === 'interior' && <li>{p.bIntPage}</li>}
      {audience === 'bank' && <li>{p.bBankPage}</li>}
      {isArch && (pack.max_projects ?? 0) > 0 && (
        <>
          <li>
            {p.bArchProjects} <span className="num font-bold">{formatQuantity(pack.max_projects ?? 0)}</span>
          </li>
          {(pack.max_project_photos ?? 0) > 0 && (
            <li>
              {p.bArchProjectPhotos} <span className="num font-bold">{formatQuantity(pack.max_project_photos ?? 0)}</span>
            </li>
          )}
          {(pack.max_collections ?? 0) > 0 && (
            <li>
              {p.bArchCollections} <span className="num font-bold">{formatQuantity(pack.max_collections ?? 0)}</span>
            </li>
          )}
        </>
      )}
      {!isArch && pack.max_photos > 0 && <li>{upTo(p.bPhotos[audience], pack.max_photos, o.photosUnlimited)}</li>}
      {audience === 'catalogue' && (pack.max_catalogs ?? 0) > 0 && <li>{upTo(p.bCatalogs, pack.max_catalogs ?? 0, o.catalogsUnlimited)}</li>}
      {audience === 'catalogue' && pack.max_articles > 0 && (
        <>
          <li>
            {/* «نخلّيو له إيليميتي»: بلا حدّ يُكتب كلاماً، لا رقماً */}
            {isUnlimited(pack.max_articles) ? (
              <span className="font-semibold">{p.articlesUnlimited}</span>
            ) : (
              <>
                {p.articlesUpTo} <span className="num font-bold">{formatQuantity(pack.max_articles)}</span>
              </>
            )}
          </li>
          {(pack.max_article_photos ?? 0) > 0 && <li>{upTo(p.bArticlePhotos, pack.max_article_photos ?? 4, o.articlePhotosUnlimited)}</li>}
          {/* the branches up here: a pack card shows its first lines on a short screen (owner 10/12/2026: say it) */}
          {branches && <li>{branches}</li>}
          <li>{p.bCatBasket}</li>
        </>
      )}
      {audience === 'catalogue' && (pack.max_ref_projects ?? 0) > 0 && (
        <li>
          {p.bRefProjects} <span className="num font-bold">{formatQuantity(pack.max_ref_projects ?? 0)}</span>
        </li>
      )}
      {branches && audience !== 'catalogue' && <li>{branches}</li>}
      {/* «بطاقات اللّبنة» مجّانية مع الباك (صاحب المشروع 12/12/2026) */}
      {/* … the banks take none (owner 12/12/2026) */}
      {!pack.is_free && audience !== 'bank' && (pack.free_cards ?? 0) > 0 && <li className="font-semibold">{o.freeCards(pack.free_cards ?? 0)}</li>}
      {audience === 'catalogue' && <li>{p.bRfqAllPacks}</li>}
      {audience === 'architect' && <li>{p.bArchDesigns}</li>}
      <li>{leads}</li>
      <li>{pack.shows_phone ? p.showsPhone : p.leadsOnly}</li>
      {service && (
        <li className="rounded-lg border border-gold/30 bg-gold-soft/50 px-2.5 py-1.5 text-xs font-semibold leading-5 text-ink">
          <span className="text-gold">{p.bServicePlus}</span> {service}
        </li>
      )}
      {/* the showcase rolls the supplier's items; a bank or an architect has none: the logo only (10/12/2026, as perks.ts) */}
      {pack.has_banner && <li>{audience === 'catalogue' ? p.bBanner : p.bBannerLogo}</li>}
      {pack.featured && <li className="font-semibold text-gold">{p.bFeatured[audience]}</li>}
    </ul>
  )
}
