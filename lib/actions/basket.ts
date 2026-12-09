'use server'

import { redirect } from 'next/navigation'
import { chooseArticleAction, removeChoiceAction } from '@/lib/actions/board'
import { getSession } from '@/lib/auth'
import { citizenNext, isUuid, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { codeFlow, getSmsSettings } from '@/lib/phone-codes'
import { pickCount, pickForCitizen, pickForVisitor, unpickForCitizen, unpickForVisitor } from '@/lib/pick'
import { revalidatePath } from '@/lib/revalidate'
import { clientDoor } from '@/lib/sms'

/**
 * «اختار» بلا حساب (صاحب المشروع، 23/11/2026) — زرّ واحد في الكاتالوج لكلّ من يدخل:
 *
 *   حريف داخل      ← لوحته (chooseArticleAction، كما كان)
 *   زائر بلا حساب  ← بانيه في متصفّحه (lib/basket.ts)، إلى أن يعمل حسابه. والإدارة فتحت «الاسم والرقم
 *                    قبل الاختيار» («الاختيار زادة يطلب الاسم والرقم قبل»، نفس اليوم)؟ القطعة تُحفظ
 *                    كما هي، ويمشي حالاً لباب الحريف — يعرضها له، وبعد اسمه ورقمه تدخل مشروعه
 *   إدارة أو شريك  ← يُقال له لماذا لا يختار — كان الزرّ يغيب بلا كلمة
 *
 * عمليتان عموميتان بلا هويّة: لا تكتبان إلّا كعكة صاحب الطلب، والقطعة تُفحص في الكاتالوج المنشور
 * قبل أن تُحفظ. لا ثمن يُقبل من النموذج.
 */

/** أين يرجع: صفحة الكاتالوج التي جاء منها، أو «مشروعك» — لا عنوان آخر */
function safeBack(back: string, locale: string): string {
  const inside = new RegExp(`^/${locale}/(projet|choix|partenaires|architectes|modeles)(/[a-z0-9-]+)?([?][a-z0-9=&_-]*)?$`).test(back)
  return inside ? back : `/${locale}/projet`
}
const backTo = (form: FormData, locale: string): string => safeBack(str(form, 'back'), locale)

/** the visitor's door when «the name and number before choosing» is on (sms_settings.gate_estimate): back to the same page */
async function gateDoor(back: string, locale: ReturnType<typeof toLocale>): Promise<string | null> {
  if (!(await getSmsSettings()).gate_estimate) return null
  return clientDoor(locale, citizenNext(back, locale) === back ? back : `/${locale}/citoyen/projet`, (await codeFlow()) !== null)
}

export async function pickArticleAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await getSession()
  if (session?.citizenId) return chooseArticleAction(form)
  const back = backTo(form, locale)
  if (session) redirect(withFlash(back, 'err', 'choice_client_only'))

  const articleId = str(form, 'article_id')
  if (!isUuid(articleId)) redirect(withFlash(back, 'err', 'not_found'))
  const err = await pickForVisitor(articleId)
  if (err) redirect(withFlash(back, 'err', err))
  // الاسم والرقم قبل الاختيار: الباب بالكود إن كان مفتوحاً، وإلّا التسجيل بكلمة السرّ — ويرجع لنفس الصفحة
  const door = await gateDoor(back, locale)
  if (door) redirect(door)
  redirect(withFlash(back, 'ok', 'choice_saved'))
}

export async function unpickArticleAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await getSession()
  if (session?.citizenId) return removeChoiceAction(form)
  // «مشروعي» في الكاتالوج (التصميم، 07/12/2026) ينحّي ويرجع لنفس الصفحة (`back`)؛ بلاش ← «مشروعك» كيف قبل
  const page = backTo(form, locale)
  if (session) redirect(withFlash(page, 'err', 'choice_client_only'))

  const articleId = str(form, 'article_id')
  if (!isUuid(articleId)) redirect(withFlash(page, 'err', 'not_found'))
  await unpickForVisitor(articleId)
  redirect(withFlash(page, 'ok', 'choice_removed'))
}

/** `door`: the visitor's door to open (in the sheet) when the name and number come before choosing */
export type PickResult = { ok: true; on: boolean; count: number; door: string | null } | { ok: false; err: string }

/**
 * «زيد لمشروعي» / «نحّي» WITHOUT leaving the page (owner 09/12/2026: «every time I add something I get a refresh and go
 * back to the top, this is so bad»): the same rules as the two forms above — a client on his board, a visitor in his
 * basket, any other account told why — but it answers instead of redirecting, so the scroll and the loaded cards stay
 * where they are (components/ds/choix/PickToggle.tsx). The forms above stay for a browser without JS.
 */
export async function togglePickAction(input: { locale: string; articleId: string; on: boolean; back: string; requestId?: string }): Promise<PickResult> {
  const locale = toLocale(input.locale)
  const session = await getSession()
  if (session && !session.citizenId) return { ok: false, err: 'choice_client_only' }
  const articleId = String(input.articleId ?? '')
  if (!isUuid(articleId)) return { ok: false, err: 'not_found' }
  const on = input.on === true
  const citizenId = session?.citizenId ?? null
  // the in-space catalogue is ONE project's cart (one open cart per request, 09/12/2026): that one, never another
  const project = isUuid(String(input.requestId ?? '')) ? String(input.requestId) : undefined
  const err = citizenId
    ? on
      ? await pickForCitizen(citizenId, articleId, null, project)
      : await unpickForCitizen(citizenId, articleId, project)
    : on
      ? await pickForVisitor(articleId)
      : (await unpickForVisitor(articleId), null)
  if (err) return { ok: false, err: err === 'no_draft' ? 'generic' : err }
  if (citizenId) revalidatePath(`/${locale}/citoyen/projet`)
  const door = !citizenId && on ? await gateDoor(safeBack(String(input.back ?? ''), locale), locale) : null
  return { ok: true, on, count: await pickCount(citizenId), door }
}
