import MaterialForm from '@/components/MaterialForm'
import { Card } from '@/components/ui'
import { Notice, PageHead } from '@/components/admin/kit'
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
  await requireStaff(locale, 'catalog.materials')
  const [categories, units] = await Promise.all([getCategories(), getUnits()])

  return (
    <>
      {/* compact (owner 08/12/2026, «admin compact»): the way back to the list on the title; the card's own title said
          the same as the page's */}
      <PageHead back={{ href: `/${locale}/admin/materiaux`, label: t.materials.title }} title={t.materials.newTitle} />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <Card>
        <MaterialForm locale={locale} t={t} categories={categories} units={units} />
      </Card>
    </>
  )
}
