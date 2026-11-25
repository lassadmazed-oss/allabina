import { fileImage } from '@/lib/file-image'

/**
 * شعار الشريك — «نعملولو اللوجو نتاعو» (19/11/2026). يظهر فوق صفحته، قطعه وتصاميمه.
 * بلا شعار: أوّل حرف من اسمه في نفس الإطار، حتّى لا تتبدّل أشكال البطاقات.
 */
export default function PartnerLogo({ id, name, size = 'md' }: { id: string | null | undefined; name: string; size?: 'sm' | 'md' | 'lg' }) {
  const box = size === 'lg' ? 'size-20 rounded-2xl text-2xl' : size === 'sm' ? 'size-9 rounded-lg text-sm' : 'size-14 rounded-xl text-lg'
  return id ? (
    // eslint-disable-next-line @next/next/no-img-element -- الشعار يُقرأ من /api/files بعد فحص الظهور
    <img {...fileImage(`/api/files/partner/${id}`, 'thumb')} alt={name} loading="lazy" className={`${box} shrink-0 border border-line bg-white object-contain p-1`} />
  ) : (
    <span aria-hidden="true" className={`${box} display grid shrink-0 place-items-center border border-line bg-brand-soft font-extrabold text-brand`}>
      {name.trim().charAt(0).toUpperCase()}
    </span>
  )
}
