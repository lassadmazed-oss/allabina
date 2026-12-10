import { timingSafeEqual } from 'node:crypto'
import { sizeOldPhotos } from '@/lib/photo-backfill'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

function sameBearer(header: string | null, secret: string): boolean {
  const expected = Buffer.from(`Bearer ${secret}`)
  const actual = Buffer.from(header ?? '')
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

/**
 * مقاس الصور القديمة ومغبّشتها (السرعة U1، المدير 10/12/2026): 25 صورة في كلّ نداء، كلّ 10 دقايق (vercel.json)،
 * حتّى يكمّلو (lib/photo-backfill.ts). الصور الجديدة تتحسب كي تترفع.
 *
 * نفس الحماية متاع بقيّة الـcron: «Bearer» مطابق لـ`CRON_SECRET`، والسرّ ناقص في الإنتاج ← 401. يرجّع أعداد برك.
 */
export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET
  if (!secret && process.env.NODE_ENV === 'production') {
    return new Response(null, { status: 401 })
  }
  if (secret && !sameBearer(request.headers.get('authorization'), secret)) {
    return new Response(null, { status: 401 })
  }
  const counts = await sizeOldPhotos()
  return Response.json(counts ?? { waiting: true }, { headers: { 'Cache-Control': 'no-store' } })
}
