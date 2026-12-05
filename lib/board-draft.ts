import 'server-only'
import { BASKET_DEFAULTS } from '@/lib/board'
import { getMyDraft, type BoardProject } from '@/lib/board-queries'
import { getCatalogueByIds } from '@/lib/choice-queries'
import { defaultQuantity } from '@/lib/choices'
import { pickMethod } from '@/lib/construction'
import { getConstructionMethods } from '@/lib/construction-queries'
import { clearCarried, readCarried } from '@/lib/journey-carry'
import { sb } from '@/lib/supabase'
import { clearBasket, readBasket } from '@/lib/visitor-basket'

/**
 * فتح لوحة الحريف، ودخول ما حمله زائراً إليها. خارج lib/actions عمداً: كلّ ما يُصدَّر من ملفّ
 * 'use server' يصير عملية يناديها المتصفّح، وهاتان تأخذان معرّف الحريف — لا يُصدَّران من هناك.
 */

/**
 * لوحته قيد التحضير؛ تُفتح إن لم توجد — أوّل اختيار لا يسبقه نموذج يُملأ.
 * مسار واحد (21/11/2026): من حسب داره زائراً ثمّ عمل حسابه، تُفتح لوحته بداره هو (ما حمله من التقدير)،
 * مؤكَّدةً؛ وغيره بمعطيات مقترحة يؤكّدها من بعد.
 */
export async function ensureDraft(citizenId: string): Promise<BoardProject | null> {
  const draft = await getMyDraft(citizenId)
  if (draft) return draft
  const carried = await readCarried()
  const method = carried?.construction_method ? pickMethod(await getConstructionMethods(), carried.construction_method) : null
  const start = carried
    ? {
        housing_type: carried.housing_type,
        area_m2: carried.area_m2,
        floors: carried.floors,
        work_kind: carried.work_kind,
        space_kind: carried.space_kind,
        details_confirmed: true,
        ...(method ? { construction_method: method.code } : {}),
        ...(carried.stage ? { completion_stage: carried.stage, estimate_choices: carried.estimate_choices } : {}),
      }
    : { ...BASKET_DEFAULTS, details_confirmed: false }
  const { error } = await sb().from('client_projects').insert({ ...start, citizen_id: citizenId })
  // طلبان في نفس اللحظة: الفهرس يقبل مسودّة واحدة، فنقرأ التي سبقت
  if (error && error.code !== '23505') return null
  if (carried) await clearCarried()
  return getMyDraft(citizenId)
}

/**
 * الاختيار بلا حساب (23/11/2026): ما اختاره زائراً يدخل لوحته حين يعمل حسابه أو يدخل به.
 * القطعة تُقرأ من الكاتالوج المنشور (ما لم يعد معروضاً يسقط)، والكمّية تُحسب على مساحة لوحته.
 * ما اختاره من قبل في حسابه لا يُمسّ: الجديد يُضاف، ولا تُبدَّل كمّية موجودة.
 * يُنادى من عملية (التسجيل، الدخول) — هناك تُكتب الكعكات. يرجع عدد ما دخل.
 */
export async function adoptVisitorBasket(citizenId: string): Promise<number> {
  const ids = await readBasket()
  if (ids.length === 0) return 0
  const draft = await ensureDraft(citizenId)
  if (!draft) return 0
  const articles = await getCatalogueByIds(ids)
  if (articles.length > 0) {
    await sb()
      .from('client_project_choices')
      .upsert(
        articles.map((a) => ({ project_id: draft.id, article_id: a.article_id, quantity: defaultQuantity(a, draft.area_m2) })),
        { onConflict: 'project_id,article_id', ignoreDuplicates: true }
      )
  }
  await clearBasket()
  return articles.length
}
