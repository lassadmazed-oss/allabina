import { getSession } from '@/lib/auth'
import { readHeaderAccount } from '@/lib/header-account'
import { toLocale } from '@/lib/i18n'

export const dynamic = 'force-dynamic'

/**
 * الحساب للرأس العمومي (الصفحات العمومية المخبّية، 04/12/2026). الصفحة الأولى والنماذج تتبعث جاهزة ومخبّية لكلّ
 * زائر، فما فيهاش اسم حتّى حدّ؛ components/HeaderAccount.tsx يطلب هذا كي تكون علامة «عندو حساب ولّا سلّة»
 * (lib/account-hint.ts) — الزائر اللي ما عندو شيء ما يطلبوش.
 *
 * يرجّع لصاحب الجلسة اسمو وفضاءو وعدد سلّتو برك، وما يتخبّاش (private, no-store).
 */
export async function GET(request: Request): Promise<Response> {
  const locale = toLocale(new URL(request.url).searchParams.get('locale') ?? 'ar')
  const account = await readHeaderAccount(await getSession(), locale)
  return Response.json(account, { headers: { 'Cache-Control': 'private, no-store' } })
}
