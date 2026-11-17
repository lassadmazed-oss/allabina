import SupplierFields from '@/components/SupplierFields'
import SupplierScope from '@/components/SupplierScope'
import { Card, Flash, PageHeader, Pill, btnPrimary } from '@/components/ui'
import { removeMyZoneAction, saveCompanyAction, saveMyCategoriesAction, saveMyZoneAction } from '@/lib/actions/portal'
import { requireSupplier } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { getCategories, getGovernorates } from '@/lib/queries'
import { getScope } from '@/lib/supplier-scope'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).portal.companyTitle }
}

/** شركتي: المعطيات، الأصناف التي أبيعها، ومناطق تسليمي (§2.3) */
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

  const [{ data: supplier }, governorates, categories, scope] = await Promise.all([
    sb().from('suppliers').select('*').eq('id', session.supplierId).maybeSingle(),
    getGovernorates(),
    getCategories(),
    getScope(session.supplierId),
  ])
  const families = categories.filter((c) => !c.parent_id && (c.is_active || scope.categoryIds.includes(c.id)))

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

      <SupplierScope
        locale={locale}
        t={t}
        families={families}
        governorates={governorates}
        categoryIds={scope.categoryIds}
        zones={scope.zones}
        editable
        actions={{ saveCategories: saveMyCategoriesAction, saveZone: saveMyZoneAction, removeZone: removeMyZoneAction }}
        labels={{
          categories: t.portal.myCategories,
          categoriesHint: t.portal.myCategoriesHint,
          zones: t.portal.myZones,
          zonesHint: t.portal.myZonesHint,
        }}
      />
    </>
  )
}
