import { formatQuantity } from '@/lib/format'
import type { Dict } from '@/lib/i18n'
import { isUnlimited, type Pack, type PackAudience } from '@/lib/partners'

/**
 * ما يعطيه الباك — بلغة من يقرؤه («باش ما نضيّعو حدّ»، صاحب المشروع، 19/11/2026).
 *
 * الباكات نفسها لكلّ المهن، لكنّ المعماري لا يبيع «قطعاً في الكاتالوج» والبنك لا يرفع «صور أعماله»:
 * كلٌّ يقرأ ما يخصّه. الأرقام من الباك نفسه (الإدارة)، ولا رقم مكتوب هنا.
 */
export default function PackBenefits({ pack, audience, t, dense = false }: { pack: Pack; audience: PackAudience; t: Dict; dense?: boolean }) {
  const p = t.partners
  const leads = audience === 'architect' || audience === 'interior' ? p.bArchLeads : audience === 'bank' ? p.bBankLeads : p.bCatLeads
  return (
    <ul className={`grid text-sm text-ink ${dense ? 'gap-1.5' : 'gap-2'}`}>
      {audience === 'architect' && <li>{p.bArchPage}</li>}
      {audience === 'interior' && <li>{p.bIntPage}</li>}
      {audience === 'bank' && <li>{p.bBankPage}</li>}
      {pack.max_photos > 0 && (
        <li>
          {p.bPhotos[audience]} <span className="num font-bold">{formatQuantity(pack.max_photos)}</span>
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
          <li>{p.bCatBasket}</li>
        </>
      )}
      {audience === 'architect' && <li>{p.bArchDesigns}</li>}
      <li>{leads}</li>
      <li>{pack.shows_phone ? p.showsPhone : p.leadsOnly}</li>
      {pack.has_banner && <li>{p.bBanner}</li>}
      {pack.featured && <li className="font-semibold text-gold">{p.bFeatured[audience]}</li>}
    </ul>
  )
}
