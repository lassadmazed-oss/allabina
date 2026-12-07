import { redirect } from 'next/navigation'
import { toLocale } from '@/lib/i18n'

/**
 * «مشروع جديد» opens in the sheet of the projects list (V4, 07/12/2026: create in the sheet, no page change).
 * This address stays for old links and for the save action, which comes back here with `?err=`: the error goes along.
 */
export default async function NewProjectPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ err?: string }> }) {
  const locale = toLocale((await params).locale)
  const { err } = await searchParams
  const q = new URLSearchParams({ nouveau: '1' })
  if (err && /^[a-z_]{1,40}$/.test(err)) q.set('err', err)
  redirect(`/${locale}/admin/projets?${q}`)
}
