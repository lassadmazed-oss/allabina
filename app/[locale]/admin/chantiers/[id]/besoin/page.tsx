import { notFound } from 'next/navigation'
import { Card, Field, btnPrimary, inputCls } from '@/components/ui'
import { Notice, PageHead } from '@/components/admin/kit'
import { sendSiteNeedAction } from '@/lib/actions/sites'
import { requireStaff } from '@/lib/auth'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getNeedSuppliers, getSiteNeeds } from '@/lib/site-day-queries'
import { getSiteAccess, getSiteProject } from '@/lib/site-queries'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.needs.screenTitle }
}

/**
 * «اطلب سلعة» — شاشة وحدها (قاعدته: كلّ زرّ شاشة). «يخرجوا له اسامي لي كونتوار باش يبعث البزوان نتاعو،
 * يبعث البزوان والادريس، ويصادق عليها المدير» (24/11/2026).
 * معمَّرة قدّ ما يمكن: العنوان عنوان الحضيرة، و«عاود اطلب» يرجّع نصّ طلبٍ سابق ومزوّده.
 */
export default async function SiteNeedPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string; again?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'sites.supply')
  if (!isUuid(id)) notFound()
  const access = await getSiteAccess(session, id)
  if (!access) notFound()

  const [project, suppliers, needs, { data: place }] = await Promise.all([
    getSiteProject(id),
    getNeedSuppliers(),
    getSiteNeeds(id, 30),
    sb().from('projects').select('address').eq('id', id).maybeSingle(),
  ])
  if (!project) notFound()

  const n = t.chantier.needs
  // «عاود اطلب»: طلبٌ سابق من هذه الحضيرة يعمّر الخانات (المعرّف من العنوان لا يفتح طلب حضيرة أخرى)
  const again = sp.again && isUuid(sp.again) ? (needs.find((x) => x.id === sp.again) ?? null) : null
  const supplierOfAgain = again?.supplier ? (suppliers.find((s) => s.company_name === again.supplier)?.id ?? '') : ''
  const address = again?.delivery_address ?? [(place?.address as string | null) ?? '', nameOf(locale, project.governorates)].filter((v) => v && v !== '—').join('، ')

  return (
    <>
      <PageHead title={n.screenTitle} sub={`${project.ref} · ${project.name}`} />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <Card hint={n.screenHint}>
        <form action={sendSiteNeedAction} className="grid gap-4">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="project_id" value={id} />
          <Field label={n.need}>
            <textarea id="need-text" name="need" required minLength={3} maxLength={1000} rows={4} defaultValue={again?.need ?? ''} className={`${inputCls} text-base leading-7`} />
          </Field>
          <Field label={n.supplier}>
            <select id="need-supplier" name="supplier_id" defaultValue={supplierOfAgain} className={`${inputCls} min-h-11`}>
              <option value="">{n.anySupplier}</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.company_name}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_14rem]">
            <Field label={n.address}>
              <input id="need-address" name="delivery_address" maxLength={300} defaultValue={address} className={`${inputCls} min-h-11`} />
            </Field>
            <Field label={n.neededOn} optional={t.common.optional}>
              <input id="need-date" name="needed_on" type="date" dir="ltr" min={tunisToday()} className={`${inputCls} min-h-11`} />
            </Field>
          </div>
          <div>
            <button type="submit" className={`${btnPrimary} min-h-12 w-full text-base sm:w-auto sm:px-8`}>
              {n.send}
            </button>
          </div>
        </form>
      </Card>
    </>
  )
}
