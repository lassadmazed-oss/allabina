import 'server-only'
import { revalidatePath as nextRevalidatePath, revalidateTag } from 'next/cache'

/** حافظة معطيات الواجهة العمومية (lib/public-cache.ts) */
export const PUBLIC_TAG = 'public-data'

/**
 * revalidatePath متاع Next، وزيد يفرّغ حافظة الواجهة العمومية (السرعة، 25/11/2026).
 *
 * كلّ عملية تبدّل حاجة تنادي revalidatePath — من الإدارة، من فضاء الشريك، من فضاء الحريف. هكّا، أيّ تبديل يبان
 * فوراً في الصفحات العمومية، وما يلزمش كلّ عملية تعرف شنوّا يتحفظ في الواجهة. العمليات الكلّ تاخذو من هنا،
 * موش من next/cache.
 */
export function revalidatePath(path: string, type?: 'layout' | 'page'): void {
  nextRevalidatePath(path, type)
  revalidateTag(PUBLIC_TAG)
}
