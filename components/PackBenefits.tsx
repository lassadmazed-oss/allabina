import { formatQuantity } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import { isUnlimited, type Pack, type PackAudience } from '@/lib/partners'

/**
 * ما يعطيه الباك — بلغة من يقرؤه («باش ما نضيّعو حدّ»، صاحب المشروع، 19/11/2026)،
 * ومطوّر بالسعات الجديدة (كاتالوغات، صور/منتوج، مشاريع مرجعية؛ ومجموعات ومشاريع ملفّ أعمال المعماري)
 * والخدمة الواضحة داخل ملفّ المشروع.
 */
export default function PackBenefits({ pack, audience, t, dense = false, locale }: { pack: Pack; audience: PackAudience; t: Dict; dense?: boolean; locale?: Locale }) {
  const p = t.partners
  const isArch = audience === 'architect' || audience === 'interior'
  const leads = audience === 'architect' || audience === 'interior' ? p.bArchLeads : audience === 'bank' ? p.bBankLeads : p.bCatLeads
  const service = locale === 'fr' ? (pack.service_fr || pack.service_ar) : (pack.service_ar || pack.service_fr)
  return (
    <ul className={`grid text-sm text-ink ${dense ? 'gap-1.5' : 'gap-2'}`}>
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
      {!isArch && pack.max_photos > 0 && (
        <li>
          {p.bPhotos[audience]} <span className="num font-bold">{formatQuantity(pack.max_photos)}</span>
        </li>
      )}
      {audience === 'catalogue' && (pack.max_catalogs ?? 0) > 0 && (
        <li>
          {p.bCatalogs} <span className="num font-bold">{formatQuantity(pack.max_catalogs ?? 0)}</span>
        </li>
      )}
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
          {(pack.max_article_photos ?? 0) > 0 && (
            <li>
              {p.bArticlePhotos} <span className="num font-bold">{formatQuantity(pack.max_article_photos ?? 4)}</span>
            </li>
          )}
          <li>{p.bCatBasket}</li>
        </>
      )}
      {audience === 'catalogue' && (pack.max_ref_projects ?? 0) > 0 && (
        <li>
          {p.bRefProjects} <span className="num font-bold">{formatQuantity(pack.max_ref_projects ?? 0)}</span>
        </li>
      )}
      {audience === 'catalogue' && <li>{p.bRfqAllPacks}</li>}
      {audience === 'architect' && <li>{p.bArchDesigns}</li>}
      <li>{leads}</li>
      <li>{pack.shows_phone ? p.showsPhone : p.leadsOnly}</li>
      {service && (
        <li className="rounded-lg border border-gold/30 bg-gold-soft/50 px-2.5 py-1.5 text-xs font-semibold leading-5 text-ink">
          <span className="text-gold">{p.bServicePlus}</span> {service}
        </li>
      )}
      {pack.has_banner && <li>{p.bBanner}</li>}
      {pack.featured && <li className="font-semibold text-gold">{p.bFeatured[audience]}</li>}
    </ul>
  )
}
