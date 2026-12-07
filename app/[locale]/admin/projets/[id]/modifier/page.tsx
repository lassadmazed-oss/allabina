import { notFound, redirect } from 'next/navigation'
import { requireStaff } from '@/lib/auth'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).projects.editCard }
}

/**
 * «عدّل البطاقة» opens in the sheet of the project file (V4, 07/12/2026: edit in the sheet, no page change).
 * This address stays for old links and for the save action, which comes back here with `?err=`: the error goes along.
 * The permission is checked here first, so a forbidden account is still sent to «ممنوع», not to the file.
 * A link to `#prj-contract` (the next step "write the contract amount") opens the sheet; the field is in its form.
 */
export default async function EditProjectPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ err?: string }> }) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const { err } = await searchParams
  await requireStaff(locale, 'projects.file')
  if (!isUuid(id)) notFound()
  const q = new URLSearchParams({ modifier: '1' })
  if (err && /^[a-z_]{1,40}$/.test(err)) q.set('err', err)
  redirect(`/${locale}/admin/projets/${id}?${q}`)
}
