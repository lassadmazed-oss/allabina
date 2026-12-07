import { notFound, redirect } from 'next/navigation'
import { requireStaff } from '@/lib/auth'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).trash.confirmProjectTitle }
}

/**
 * «احذف المشروع» opens in the sheet of the project file (V4, 07/12/2026: components/admin/projects/TrashProject.tsx).
 * This address stays for old links. The permission is checked here first, so a forbidden account still gets «ممنوع».
 */
export default async function TrashProjectPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  await requireStaff(locale, 'projects.delete')
  if (!isUuid(id)) notFound()
  redirect(`/${locale}/admin/projets/${id}?supprimer=1`)
}
