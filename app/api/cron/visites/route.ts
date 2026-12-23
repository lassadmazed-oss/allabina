import { timingSafeEqual } from 'node:crypto'
import { rollVisits } from '@/lib/stats-data'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

function sameBearer(header: string | null, secret: string): boolean {
  const expected = Buffer.from(`Bearer ${secret}`)
  const actual = Buffer.from(header ?? '')
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

/**
 * «الإحصائيات» كلّ ليلة (vercel.json): الأيّام اللي كملت تتجمع في site_day_totals، تفاصيل الزيارات اللي فاتت KEEP_DAYS
 * تتمسح (كيما مكتوب في سياسة الخصوصية)، وملح اليوم اللي فات يتمسح. نفس حماية بقيّة الـcron.
 */
export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET
  if (!secret && process.env.NODE_ENV === 'production') return new Response(null, { status: 401 })
  if (secret && !sameBearer(request.headers.get('authorization'), secret)) return new Response(null, { status: 401 })
  const done = await rollVisits()
  return Response.json(done ?? { ok: false }, { status: done ? 200 : 500, headers: { 'Cache-Control': 'no-store' } })
}
