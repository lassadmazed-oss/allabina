import 'server-only'
import { unstable_cache } from 'next/cache'
import { countArticlesToDecide } from '@/lib/choice-queries'
import { countPackFollowup } from '@/lib/partner-queries'
import { countNewAdRequests } from '@/lib/ad-queries'
import { countNewProApplications } from '@/lib/pro-queries'
import { countPendingEstimates, countPendingNeeds, countPendingPrices, countPendingRequests, countPendingResets, countPendingTransports } from '@/lib/queries'
import { countModelProposals } from '@/lib/model-queries'
import { countToSort } from '@/lib/montage-queries'
import { countSocialToDo } from '@/lib/social-queries'
import { countReportsToValidate } from '@/lib/site-queries'
import { countByStage } from '@/lib/pipeline-queries'
import { countProspectsDue } from '@/lib/esp-admin-queries'

/**
 * أرقام قائمة الإدارة (الشارات)، مخبّية (السرعة، 09/12/2026، صاحب المشروع: «الإدارة بطيئة برشا… وساعات يقلّي عملتها
 * من قبل»). قيست على بناء كيما المنشور: العدّادات قرابة 25 طلب للقاعدة في كلّ صفحة، وبعد كلّ «حفظ» مرّتين (العملية،
 * ثمّ الصفحة اللي يرجعلها)، ومنهم اللي يجيبو آلاف السطور (countByStage: 1000 مطلب + 2000 عرض + 5000 ديفي؛
 * countPackFollowup: الشركاء والاشتراكات والملاحظات) — وكانو يزاحمو طلبات الصفحة نفسها على القاعدة (5 → 50 ms).
 * توّا: مرّة كلّ ADMIN_COUNTS_FOR_S ثانية لكلّ مجموعة صلاحيات، في كاش Next المشترك. الشارة تنجم تتأخّر 20 ثانية.
 *
 * `keys`: أسماء العدّادات اللي يحقّلو يشوفهم، بفاصلة (الشروط في adminNavItems). `reportsFor`: صاحب الحساب كان يصادق
 * على تقارير الحضاير (العدّاد الوحيد اللي يتبدّل من واحد لآخر)، وإلّا null باش الكلّ يتقاسمو نفس الكاش.
 */
export const ADMIN_COUNTS = ['stages', 'resets', 'proposals', 'estimatesWaiting', 'reports', 'requestsWaiting', 'needsWaiting', 'transportsWaiting', 'followup', 'articles', 'adRequests', 'pros', 'pricesPending', 'toSort', 'socialToDo', 'prospectsDue'] as const
export type AdminCount = (typeof ADMIN_COUNTS)[number]

export const ADMIN_COUNTS_FOR_S = 20

export const readAdminCounts = unstable_cache(
  async (keys: string, reportsFor: string | null, today: string) => {
    const on = new Set(keys.split(','))
    const when = <T,>(name: AdminCount, read: () => Promise<T>, none: T): Promise<T> => (on.has(name) ? read() : Promise.resolve(none))
    const [stages, resets, proposals, estimatesWaiting, reports, requestsWaiting, needsWaiting, transportsWaiting, followup, articles, adRequests, pros, pricesPending, toSort, socialToDo, prospectsDue] = await Promise.all([
      when('stages', () => countByStage(), null),
      when('resets', () => countPendingResets(), 0),
      when('proposals', () => countModelProposals(), 0),
      when('estimatesWaiting', () => countPendingEstimates(), 0),
      when('reports', () => countReportsToValidate(reportsFor ?? ''), 0),
      when('requestsWaiting', () => countPendingRequests(), 0),
      when('needsWaiting', () => countPendingNeeds(), 0),
      when('transportsWaiting', () => countPendingTransports(), 0),
      when('followup', () => countPackFollowup(), 0),
      when('articles', () => countArticlesToDecide(), 0),
      when('adRequests', () => countNewAdRequests(), 0),
      when('pros', () => countNewProApplications(), 0),
      when('pricesPending', () => countPendingPrices(), 0),
      // المونتاج والنشر (25/11/2026): اللي يستنّى الفرز، لمسؤول النشر وحدو
      when('toSort', () => countToSort(), 0),
      // المنشورات (30/11/2026): اللي يستنّى المصادقة + اللي تستنّى يد
      when('socialToDo', () => countSocialToDo(), 0),
      // «الشركاء والعرض» (07/12/2026، A2): الشركاء اللي جا وقت متابعتهم (الخطوة الجاية اليوم ولّا فاتت)
      when('prospectsDue', () => countProspectsDue(today), 0),
    ])
    return { stages, resets, proposals, estimatesWaiting, reports, requestsWaiting, needsWaiting, transportsWaiting, followup, articles, adRequests, pros, pricesPending, toSort, socialToDo, prospectsDue }
  },
  ['admin-nav-counts-v1'],
  { revalidate: ADMIN_COUNTS_FOR_S },
)
