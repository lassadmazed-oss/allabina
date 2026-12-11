import { notFound } from 'next/navigation'
import { Card, Field, btnPrimary, inputCls } from '@/components/ui'
import { Notice, PageHead } from '@/components/admin/kit'
import NeedLinesEditor, { type NeedRowInput } from '@/components/NeedLinesEditor'
import { sendSiteNeedAction } from '@/lib/actions/sites'
import { requireStaff } from '@/lib/auth'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { needCatalogue, needLines, needUnits } from '@/lib/need-sourcing-queries'
import { getNeedSuppliers, getSiteNeeds } from '@/lib/site-day-queries'
import { getSiteAccess, getSiteProject } from '@/lib/site-queries'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'
import { started } from '@/lib/early-read'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.needs.screenTitle }
}

/**
 * «اطلب سلعة» — شاشة وحدها (قاعدته: كلّ زرّ شاشة). «يخرجوا له اسامي لي كونتوار باش يبعث البزوان نتاعو،
 * يبعث البزوان والادريس، ويصادق عليها المدير» (24/11/2026).
 * معمَّرة قدّ ما يمكن: العنوان عنوان الحضيرة، و«عاود اطلب» يرجّع سطور طلبٍ سابق ومزوّده.
 *
 * سطور (11/12/2026، «الشاف ينجم يختار السلعة من قائمة فيها برشا، وإذا حاجة موش موجودة في القائمة يكتبها بيدو»):
 * السلعة من الكاتالوج ولّا مكتوبة باليد، الكمّية والوحدة. طلب قديم بلا سطور يرجع نصّو في «ملاحظة للمكتب».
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
  // السرعة (11/12/2026، «الإدارة رزينة»): قرايات الحضيرة تبدا مع الجلسة، موش بعد «يشوفها؟». الأبواب هي هي وبنفس
  // الترتيب (الجلسة، المعرّف، الباب)؛ القراية اللي تبدات قبل الباب ما تبان كان بعدو (lib/early-read.ts).
  const valid = isUuid(id)
  const dataRead = started(
    valid
      ? Promise.all([
          getSiteProject(id),
          getNeedSuppliers(),
          getSiteNeeds(id, 30),
          sb().from('projects').select('address').eq('id', id).maybeSingle(),
          needCatalogue(),
          needUnits(),
        ])
      : Promise.resolve(null),
  )
  const session = await requireStaff(locale, 'sites.supply')
  if (!valid) notFound()
  const access = await getSiteAccess(session, id)
  if (!access) notFound()

  const [project, suppliers, needs, { data: place }, catalogue, units] = (await dataRead)!
  if (!project) notFound()

  const n = t.chantier.needs
  // «عاود اطلب»: طلبٌ سابق من هذه الحضيرة يعمّر الخانات (المعرّف من العنوان لا يفتح طلب حضيرة أخرى)
  const again = sp.again && isUuid(sp.again) ? (needs.find((x) => x.id === sp.again) ?? null) : null
  const supplierOfAgain = again?.supplier ? (suppliers.find((s) => s.company_name === again.supplier)?.id ?? '') : ''
  const againLines = again ? await needLines(again.id) : []
  const initial: NeedRowInput[] = againLines.map((l) => ({ label: l.label, qty: String(l.quantity).replace('.', ','), unit: l.unit_code ?? '' }))
  // القائمة: الاسم بالعربي وبالفرنسي (الشاف يكتب «coude pvc» حتّى في الواجهة العربية)، بلا تكرار
  const names = new Map<string, string>()
  for (const m of catalogue) for (const name of locale === 'fr' ? [m.name_fr, m.name_ar] : [m.name_ar, m.name_fr]) if (name && !names.has(name)) names.set(name, m.unit_code)
  const unitLabel = (u: (typeof units)[number]) => (locale === 'fr' ? (u.symbol ? `${u.name_fr} (${u.symbol})` : u.name_fr) : u.name_ar)
  const address = again?.delivery_address ?? [(place?.address as string | null) ?? '', nameOf(locale, project.governorates)].filter((v) => v && v !== '—').join('، ')

  return (
    <>
      <PageHead title={n.screenTitle} sub={`${project.ref} · ${project.name}`} />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <Card hint={n.screenHint}>
        <form action={sendSiteNeedAction} className="grid gap-4">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="project_id" value={id} />
          <fieldset className="grid gap-2">
            <legend className="mb-1 font-display text-[0.9375rem] font-semibold text-ink">{n.lines}</legend>
            <p className="text-xs leading-6 text-muted">{n.linesHint}</p>
            <NeedLinesEditor
              catalogue={[...names].map(([name, unit]) => ({ name, unit }))}
              units={units.map((u) => ({ code: u.code, label: unitLabel(u) }))}
              initial={initial}
              texts={{ item: n.lineItem, qty: n.lineQty, unit: n.lineUnit, noUnit: n.lineNoUnit, add: n.addLine, remove: n.removeLine }}
            />
          </fieldset>
          <Field label={n.note} optional={t.common.optional}>
            <textarea id="need-note" name="note" maxLength={1000} rows={2} defaultValue={again && againLines.length === 0 ? again.need : ''} className={`${inputCls} text-base leading-7`} />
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
