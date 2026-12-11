import { notFound } from 'next/navigation'
import { Card, Field, btnPrimary, inputCls } from '@/components/ui'
import { Notice, PageHead } from '@/components/admin/kit'
import { sendSiteTransportAction } from '@/lib/actions/sites'
import { requireStaff } from '@/lib/auth'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getSiteTransports, getTransportHints } from '@/lib/site-day-queries'
import { getSiteAccess, getSiteProject } from '@/lib/site-queries'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'
import { started } from '@/lib/early-read'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.transports.screenTitle }
}

/**
 * «اطلب نقلة» — شاشة وحدها (قاعدته: كلّ زرّ شاشة). «النقلة كطلب وحدها» (25/11/2026)، وقبلها «يطلب نقلة وتسجيل
 * مصروف» (24/11/2026). معمَّرة قدّ ما يمكن: «لوين» عنوان الحضيرة، أماكن التحميل والنّاقلون السابقون يُقترحون،
 * و«عاود اطلب» يرجّع طلباً سابقاً من هذه الحضيرة.
 */
export default async function SiteTransportPage({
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
  // السرعة (11/12/2026، «الإدارة رزينة»): قرايات الحضيرة تبدا مع الجلسة، موش بعد «يشوفها؟». الأبواب هي هي وبنفس
  // الترتيب (الجلسة، المعرّف، الباب)؛ القراية اللي تبدات قبل الباب ما تبان كان بعدو (lib/early-read.ts).
  const valid = isUuid(id)
  const dataRead = started(
    valid
      ? Promise.all([
          getSiteProject(id),
          getSiteTransports(id, 30),
          getTransportHints(id),
          sb().from('projects').select('address').eq('id', id).maybeSingle(),
        ])
      : Promise.resolve(null),
  )
  const session = await requireStaff(locale, 'sites.transport')
  if (!valid) notFound()
  const access = await getSiteAccess(session, id)
  if (!access) notFound()

  const [project, transports, hints, { data: place }] = (await dataRead)!
  if (!project) notFound()

  const n = t.chantier.transports
  // «عاود اطلب»: طلبٌ سابق من هذه الحضيرة يعمّر الخانات (المعرّف من العنوان لا يفتح طلب حضيرة أخرى)
  const again = sp.again && isUuid(sp.again) ? (transports.find((x) => x.id === sp.again) ?? null) : null
  const siteAddress = [(place?.address as string | null) ?? '', nameOf(locale, project.governorates)].filter((v) => v && v !== '—').join('، ')
  const decimal = (v: number | null) => (v === null ? '' : String(v).replace('.', ','))

  return (
    <>
      <PageHead title={n.screenTitle} sub={`${project.ref} · ${project.name}`} />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <Card hint={n.screenHint}>
        <form action={sendSiteTransportAction} className="grid gap-4">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="project_id" value={id} />
          <Field label={n.load} hint={n.loadHint}>
            <textarea id="tr-load" name="load" required minLength={3} maxLength={600} rows={3} defaultValue={again?.load ?? ''} className={`${inputCls} text-base leading-7`} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={n.pickup}>
              <input id="tr-pickup" name="pickup" required minLength={2} maxLength={300} list="tr-pickups" autoComplete="off" defaultValue={again?.pickup ?? ''} className={`${inputCls} min-h-11`} />
              <datalist id="tr-pickups">
                {hints.pickups.map((v) => (
                  <option key={v} value={v} />
                ))}
              </datalist>
            </Field>
            <Field label={n.dropoff}>
              <input id="tr-dropoff" name="dropoff" maxLength={300} defaultValue={again?.dropoff ?? siteAddress} className={`${inputCls} min-h-11`} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-[14rem_minmax(0,1fr)]">
            <Field label={n.neededOn} optional={t.common.optional}>
              <input id="tr-date" name="needed_on" type="date" dir="ltr" min={tunisToday()} className={`${inputCls} min-h-11`} />
            </Field>
            <Field label={n.carrier} optional={t.common.optional} hint={n.carrierHint}>
              <input id="tr-carrier" name="carrier" maxLength={80} list="tr-carriers" autoComplete="off" defaultValue={again?.carrier ?? ''} className={`${inputCls} min-h-11`} />
              <datalist id="tr-carriers">
                {hints.carriers.map((v) => (
                  <option key={v} value={v} />
                ))}
              </datalist>
            </Field>
          </div>
          <Field label={n.price} optional={t.common.optional} hint={n.priceHint}>
            <input id="tr-price" name="price" inputMode="decimal" dir="ltr" maxLength={20} defaultValue={decimal(again?.price ?? null)} className={`${inputCls} num min-h-11 sm:w-56`} />
          </Field>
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
