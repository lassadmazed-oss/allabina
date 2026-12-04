/**
 * «عندك شي مقرّ آخر؟» (صاحب المشروع، 04/12/2026: «في البروسبكسيون… يقول له عندك شي مقر آخر… يعطينا عنوان»).
 * الفروع اللي يكتبها الشريك وقت التسجيل: ثلاثة على الأكثر هنا، والباقي من «فروعك» في فضاءه.
 * قواعد صافية (تُختبر بلا قاعدة، وتُستعمل في المتصفّح وفي الخادم).
 */
import { BRANCH_ADDRESS_MAX, BRANCH_LABEL_MAX, cleanLine } from '@/lib/partner-profile'

export const SIGNUP_BRANCHES = 3

export type BranchDraft = { label: string; governorate: string; address: string }

/**
 * يقرا الفروع من الاستمارة («branch_label_0» … «branch_label_2»)، كان الشريك قال «إيه» (`has_branches`).
 * سطر فارغ يتنحّى؛ سطر فيه عنوان ولّا ولاية بلا اسم (ولّا اسم أقصر من حرفين) = «اكتب اسم الفرع».
 */
export function branchDraftsFrom(form: FormData): { drafts: BranchDraft[]; error: 'branch_label' | null } {
  if (String(form.get('has_branches') ?? '') !== 'on') return { drafts: [], error: null }
  const drafts: BranchDraft[] = []
  for (let i = 0; i < SIGNUP_BRANCHES; i++) {
    const label = cleanLine(form.get(`branch_label_${i}`), BRANCH_LABEL_MAX) ?? ''
    const raw = String(form.get(`branch_gov_${i}`) ?? '').trim()
    const governorate = /^\d{2}$/.test(raw) ? raw : ''
    const address = cleanLine(form.get(`branch_address_${i}`), BRANCH_ADDRESS_MAX) ?? ''
    if (!label && !address && !governorate) continue
    drafts.push({ label, governorate, address })
  }
  return { drafts, error: drafts.some((d) => d.label.length < 2) ? 'branch_label' : null }
}
