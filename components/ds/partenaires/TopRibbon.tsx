import { Ico } from '@/components/ds/light'

/**
 * «✓ شريك اللَّبنة» (Saif 24/12/2026: «make sure they are in the top always and valorise them in the section of the pages …
 * even in the landing page»): شريطة في أسفل تصويرة البطاقة متاع الشريك اللي الفريق ثبّتو (suppliers.pinned_at).
 * نفسها في /partenaires (العائلات)، في الصفحة الأولى (HomeShuraka) وفي القائمة بالفرز (PartnersDirectory).
 */
export default function TopRibbon({ label, className = 'pn-top' }: { label: string; className?: string }) {
  return (
    <span className={className}>
      <Ico id="check" className="i" />
      {label}
    </span>
  )
}
