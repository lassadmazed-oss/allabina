import { NextResponse, type NextRequest } from 'next/server'
import { toLocale } from '@/lib/i18n'
import { decodeMaison, writeMaisonEco } from '@/lib/maison-eco/carry'

/**
 * «اختار شنوّة تحبّ في دارك» from a fast house (Saif 16/12/2026): remembers the house (design, plan, pool) in his browser,
 * then opens the catalogue, which shows that house on top and sends him back to it. An unknown house → the house list.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const m = decodeMaison(request.nextUrl.searchParams.toString())
  if (!m) return NextResponse.redirect(new URL(`/${locale}/maison-eco`, request.url), 303)
  await writeMaisonEco(m)
  return NextResponse.redirect(new URL(`/${locale}/choix`, request.url), 303)
}
