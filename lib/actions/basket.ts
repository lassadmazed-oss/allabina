'use server'

import { redirect } from 'next/navigation'
import { chooseArticleAction, removeChoiceAction } from '@/lib/actions/board'
import { getSession } from '@/lib/auth'
import { addToBasket, removeFromBasket } from '@/lib/basket'
import { getCatalogueByIds } from '@/lib/choice-queries'
import { isUuid, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { readBasket, writeBasket } from '@/lib/visitor-basket'

/**
 * «اختار» بلا حساب (صاحب المشروع، 23/11/2026) — زرّ واحد في الكاتالوج لكلّ من يدخل:
 *
 *   حريف داخل      ← لوحته (chooseArticleAction، كما كان)
 *   زائر بلا حساب  ← بانيه في متصفّحه (lib/basket.ts)، إلى أن يعمل حسابه
 *   إدارة أو شريك  ← يُقال له لماذا لا يختار — كان الزرّ يغيب بلا كلمة
 *
 * عمليتان عموميتان بلا هويّة: لا تكتبان إلّا كعكة صاحب الطلب، والقطعة تُفحص في الكاتالوج المنشور
 * قبل أن تُحفظ. لا ثمن يُقبل من النموذج.
 */

/** أين يرجع: صفحة الكاتالوج التي جاء منها، أو «مشروعك» — لا عنوان آخر */
function backTo(form: FormData, locale: string): string {
  const back = str(form, 'back')
  const inside = new RegExp(`^/${locale}/(projet|choix|partenaires|architectes|modeles)(/[a-z0-9-]+)?([?][a-z0-9=&_-]*)?$`).test(back)
  return inside ? back : `/${locale}/projet`
}

export async function pickArticleAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await getSession()
  if (session?.kind === 'citizen') return chooseArticleAction(form)
  const back = backTo(form, locale)
  if (session) redirect(withFlash(back, 'err', 'choice_client_only'))

  const articleId = str(form, 'article_id')
  if (!isUuid(articleId)) redirect(withFlash(back, 'err', 'not_found'))
  const [article] = await getCatalogueByIds([articleId])
  if (!article) redirect(withFlash(back, 'err', 'article_gone'))

  const { ids, full } = addToBasket(await readBasket(), article.article_id)
  if (full) redirect(withFlash(back, 'err', 'basket_full'))
  await writeBasket(ids)
  redirect(withFlash(back, 'ok', 'choice_saved'))
}

export async function unpickArticleAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await getSession()
  if (session?.kind === 'citizen') return removeChoiceAction(form)
  const page = `/${locale}/projet`
  if (session) redirect(withFlash(page, 'err', 'choice_client_only'))

  const articleId = str(form, 'article_id')
  if (!isUuid(articleId)) redirect(withFlash(page, 'err', 'not_found'))
  await writeBasket(removeFromBasket(await readBasket(), articleId))
  redirect(withFlash(page, 'ok', 'choice_removed'))
}
