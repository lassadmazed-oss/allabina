import Link from 'next/link'
import PartnerLogo from '@/components/PartnerLogo'
import type { ArchitectWork } from '@/lib/architect-works'
import { fileImage } from '@/lib/file-image'
import { inLocale } from '@/lib/french-text'
import type { Dict, Locale } from '@/lib/i18n'
import { partnerSlug } from '@/lib/partners'

/**
 * صورة من أعمال معماري (04/12/2026): نفس إطار بطاقة النموذج (components/ModelCard.tsx) — فوق اللوغو متاعو واسمو
 * و«معماري»، الصورة، وتحت ما يتقنه — وتهزّ لـ«من أعماله» في صفحتو. «صورة وحدة» لكلّ معماري: lib/architect-works.ts.
 *
 * `hidden`: نسخة في الشريط الدوّار — ما يوصللهاش Tab وصورتها بلا نصّ بديل.
 */
export default function ArchitectWorkCard({ work, locale, t, hidden = false, sizes }: { work: ArchitectWork; locale: Locale; t: Dict; hidden?: boolean; sizes?: string }) {
  const name = inLocale(locale, work, ['company_name']).company_name
  const p = t.partners
  const specialties = work.specialties.map((s) => (t.archi.specialties as Record<string, string>)[s] ?? s).join(' · ')
  return (
    <Link
      href={`/${locale}/partenaires/${partnerSlug(work.ref)}#works`}
      tabIndex={hidden ? -1 : undefined}
      className="archi-work group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-sm transition hover:-translate-y-0.5 hover:border-gold-light hover:shadow-lg"
    >
      <div className="model-author flex items-center gap-2 border-b border-line px-3 py-2">
        <PartnerLogo id={work.logo_media_id} name={name} size="sm" />
        <span className="display min-w-0 flex-1 truncate text-sm font-bold text-brand">{name}</span>
        <span className="shrink-0 rounded-full bg-gold-soft px-2 py-0.5 text-[11px] font-bold text-gold">{p.trades.architecte}</span>
      </div>
      <div className="relative aspect-[3/2] overflow-hidden bg-brand-soft">
        {/* eslint-disable-next-line @next/next/no-img-element -- تُقرأ من /api/files بعد فحص أنّ الشريك ظاهر */}
        <img {...fileImage(`/api/files/partner/${work.cover}`, 'card', sizes)} alt={hidden ? '' : `${p.works} — ${name}`} loading="lazy" className="size-full object-cover transition duration-500 group-hover:scale-[1.03]" />
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="display text-lg font-bold text-brand">{p.works}</h3>
        {specialties && <p className="mt-1 truncate text-sm text-muted">{specialties}</p>}
        <span className="mt-3 text-sm font-semibold text-gold group-hover:underline">{t.models.archiWorksSee}</span>
      </div>
    </Link>
  )
}
