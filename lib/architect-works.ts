import type { HouseModel } from '@/lib/model-queries'
import type { PartnerCard } from '@/lib/partner-queries'

/**
 * أعمال المعماريين مع «نماذج تعطيك فكرة» (صاحب المشروع، 04/12/2026): «الاركيتكت اللي مش يهبطوا اعمالهم … باش يكونوا
 * زاد في نماذج تعطي فكره … الاركيتكت اللوغو نتاعو اسمه … في الافيش هذيك اللي تدور»، و«صورة وحدة» لكلّ معماري.
 *
 * الصورة = أوّل صورة في معرض أعمالو (بالترتيب اللي عملو هو)، كيف بطاقتو في الدليل. المعماري اللي باكو ما يسمحش
 * بصور (`max_photos` = 0) ما يبانش: صورو محفوظة وما تتعرضش. الظاهرين برك (`partner_directory`).
 */
export type ArchitectWork = Pick<PartnerCard, 'supplier_id' | 'ref' | 'company_name' | 'company_name_fr' | 'logo_media_id' | 'specialties'> & { cover: string }

export function architectWorks(cards: readonly PartnerCard[]): ArchitectWork[] {
  return cards.flatMap((c) =>
    c.trade === 'architecte' && c.cover && c.max_photos > 0
      ? [{ supplier_id: c.supplier_id, ref: c.ref, company_name: c.company_name, company_name_fr: c.company_name_fr, logo_media_id: c.logo_media_id, specialties: c.specialties ?? [], cover: c.cover }]
      : [],
  )
}

/** شعار كلّ معماري ظاهر — للتصاميم اللي بعثها هو (بطاقة النموذج فيها اسمو، وتوّا اللوغو متاعو زادة) */
export function architectLogos(cards: readonly PartnerCard[]): Map<string, string | null> {
  return new Map(cards.map((c) => [c.supplier_id, c.logo_media_id]))
}

export type RollItem = { kind: 'model'; model: HouseModel } | { kind: 'work'; work: ArchitectWork }

/**
 * الشريط: نموذج، ثمّ عمل معماري، ثمّ نموذج… كلّ واحد بترتيبو (النماذج الأحدث في الأوّل، المعماريين المميّزين في
 * الأوّل)، والزايد من جيهة يكمّل في الآخر — حتّى حدّ ما ياكل الشريط وحدو.
 */
export function mixRoll(models: readonly HouseModel[], works: readonly ArchitectWork[]): RollItem[] {
  const out: RollItem[] = []
  for (let i = 0; i < Math.max(models.length, works.length); i++) {
    if (i < models.length) out.push({ kind: 'model', model: models[i] })
    if (i < works.length) out.push({ kind: 'work', work: works[i] })
  }
  return out
}
