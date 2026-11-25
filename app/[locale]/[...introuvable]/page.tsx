import { notFound } from 'next/navigation'

/**
 * عنوان ما يقابل حتّى صفحة (/ar/حاجة-غالطة): بلا هذا، Next يرجّع صفحتو البيضاء بالإنجليزي، لأنّ التخطيط
 * الأصلي داخل [locale]. هكّا يوصل لـ«ما لقيناهاش» (not-found.tsx) بلغة العنوان. الصفحات الموجودة تغلب دايماً.
 */
export default function Introuvable(): never {
  notFound()
}
