import SupplierFields from '@/components/SupplierFields'
import { Card, Flash, PageHeader, Pill, btnPrimary } from '@/components/ui'
import { saveCompanyAction } from '@/lib/actions/portal'
import { requireSupplier } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).portal.companyTitle }
}

export default async function CompanyPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireSupplier(locale)

  const [{ data: supplier }, governorates] = await Promise.all([
    sb().from('suppliers').select('*').eq('id', session.supplierId).maybeSingle(),
    getGovernorates(),
  ])

  return (
    <>
      <PageHeader title={t.portal.companyTitle} lede={t.portal.companyLede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <div className="mb-4">
        <Pill tone={supplier?.coordinates_verified_at ? 'blue' : 'gray'}>
          {supplier?.coordinates_verified_at ? t.suppliers.verified : t.suppliers.notVerified}
        </Pill>
      </div>
      <Card>
        <form action={saveCompanyAction} className="grid gap-3">
          <input type="hidden" name="locale" value={locale} />
          <SupplierFields locale={locale} t={t} governorates={governorates} values={supplier ?? {}} />
          <div>
            <button type="submit" className={btnPrimary}>
              {t.common.save}
            </button>
          </div>
        </form>
      </Card>
    </>
  )
}
