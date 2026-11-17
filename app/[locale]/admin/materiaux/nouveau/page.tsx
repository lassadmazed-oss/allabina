import Link from 'next/link'
import MaterialForm from '@/components/MaterialForm'
import { Card, Flash, PageHeader, btnGhost } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { getCategories, getUnits } from '@/lib/queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).materials.newTitle }
}

export default async function NewMaterialPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  await requireStaff(locale, 'catalog.manage')
  const [categories, units] = await Promise.all([getCategories(), getUnits()])

  return (
    <>
      <PageHeader
        title={t.materials.newTitle}
        action={
          <Link href={`/${locale}/admin/materiaux`} className={btnGhost}>
            {t.common.back}
          </Link>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <Card title={t.materials.identity}>
        <MaterialForm locale={locale} t={t} categories={categories} units={units} />
      </Card>
    </>
  )
}
