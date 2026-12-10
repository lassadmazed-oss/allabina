import { codeFlow } from '@/lib/phone-codes'

/**
 * «ادخل بكود SMS» مفتوح توّا؟ (السرعة #4، المدير 10/12/2026، الخيار B). نسخة «ادخل» المخبّية (connexion/porte) تورّي
 * الباب كيما اليوم، وتسأل هنا بعد ما تتحلّ: كي يقول «لا» (الإعداد مسكّر ولّا السقف اليومي توصّل) الباب يتنحّى.
 * نفس الفحص اللي كانت الصفحة تعملو في كلّ زيارة (codeFlow)، موش قبل ما تبان الصفحة. ما يتخبّاش.
 */
export const dynamic = 'force-dynamic'

export async function GET() {
  return Response.json({ code: (await codeFlow()) !== null }, { headers: { 'Cache-Control': 'private, no-store' } })
}
