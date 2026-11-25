import 'server-only'
import { revalidateTag } from 'next/cache'

/** حافظة معطيات الواجهة العمومية (lib/public-cache.ts) */
export const PUBLIC_TAG = 'public-data'

/**
 * بعد عملية في الفضاءات (السرعة، الدفعة الرابعة، 25/11/2026: «routing… super slow… especially the forms»).
 *
 * قبل: كلّ عملية تنادي revalidatePath متاع Next، وبعدها redirect. Next، كي يشوف «تبدّلت حاجة»، يرمي الصفحة اللي
 * رسمها الخادم مع جواب العملية ويعاود يطلبها — كلّ «حفظ» = الصفحة تترسم مرّتين (قيست: إضافة مهمّة 967 ms، فيها
 * رسمتين للحضيرة ورسمة للصفحة الأولى). وما كانتش لازمة: صفحات الموقع الكلّ تترسم في كلّ طلب (ما فمّاش صفحة
 * محفوظة في الخادم)، وNext ينظّف ذاكرة المتصفّح وحدو بعد كلّ عملية (server-action-reducer: «server actions have
 * to invalidate the entire cache»).
 *
 * توّا: revalidatePath ما يعمل شيء — نخلّيوه في بلاصتو يقول شنوّا تبدّل. والعمليات اللي تبدّل حاجة تتشاف في
 * الواجهة العمومية (إعلانات، نماذج، شركاء، قطع، قصص، الطرق والمحاكي) تنادي revalidatePublic: حافظة الواجهة
 * تتفرّغ (وفي هالعمليات النادرة الصفحة تترسم مرّتين، معليش). ومهما صار الحافظة ما تقعدش أكثر من خمس دقايق.
 */
export function revalidatePath(_path: string, _type?: 'layout' | 'page'): void {}

/** عملية بدّلت حاجة تتشاف في الواجهة العمومية: حافظتها تتفرّغ فوراً */
export function revalidatePublic(_path?: string, _type?: 'layout' | 'page'): void {
  revalidateTag(PUBLIC_TAG)
}
