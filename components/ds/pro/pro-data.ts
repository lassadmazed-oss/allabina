/** «اللّبنة للشركاء»: الأصناف الأربعة اللي تبدّل الصفحة، والمعطيات اللي تتعدّى من الخادم لـProLive (ملفّ عادي: الخادم والمتصفّح يقراوه) */
export const PRO_TRADES = ['fournisseur', 'architecte', 'architecteinterieur', 'banque'] as const
export type ProTrade = (typeof PRO_TRADES)[number]

/** صورة في التليفون ولّا في «وين يلقاك»: قطعة (بسومها ووحدتها)، نموذج (بمساحتو)، ولّا تصويرة مشروع */
export type ProPic = { src: string; src2x: string; title: string; price: number | null; unit: string | null; area: number | null }
/** باك في سطر: الأسوام دون أداء؛ `photos` و`pieces` -1 = بلا حدّ؛ `extras`: أشهر الترحيب والفروع (owner 10/12/2026), already in words */
export type ProPack = { code: string; name: string; monthly: number | null; year: number | null; photos: number; pieces: number; featured: boolean; extras: string[] }
