import SupplierScope from '@/components/SupplierScope'
import { Ai } from '@/components/espaces/Ai'
import { DoorHead, Flash, Pill } from '@/components/espaces/kit'
import PageTabs from '@/components/espaces/partner/PageTabs'
import { Sheet, SheetOpen } from '@/components/espaces/Sheet'
import { removeMyZoneAction, saveMyCategoriesAction, saveMyZoneAction } from '@/lib/actions/portal'
import { requireSupplier } from '@/lib/auth'
import { formatNumber } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { getCategories, getGovernorates } from '@/lib/queries'
import { getScope } from '@/lib/supplier-scope'
import { sb } from '@/lib/supabase'
import { saveBusinessAction } from '../../_lib/actions'
import { getPartnerState } from '../../_lib/state'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const c = getDict(locale).v4espaces.company
  // an architect reads his office's file (10/12/2026)
  const session = await requireSupplier(locale)
  return { title: (await getPartnerState(session.supplierId, session.supplierStatus)).kind === 'architect' ? c.titleOffice : c.title }
}

const SCOPE = 'scope-sheet'

/**
 * Partner space, door «My page», tab «Company file» (V4, compact): the people and the papers the team checks — contact
 * person, e-mail, WhatsApp, tax id, payment terms — in one short form, with the «checked» state in the head. Name,
 * phone, address and about are «My page»'s: the head's one line says so, and the tab above leads there (never the same
 * thing twice). Suppliers also keep what they sell and where they deliver, one row that opens its sheet.
 */
export default async function CompanyFilePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const v = t.v4espaces
  const w = v.company
  const s = t.suppliers
  const session = await requireSupplier(locale)
  const base = `/${locale}/fournisseur`

  // Speed (09/12/2026, report #2 P1): the company's own row starts with the state (two rounds) instead of after it;
  // what only a supplier reads still waits for the state to say it is one
  const stateRead = getPartnerState(session.supplierId, session.supplierStatus)
  const sellsRead = stateRead.then((st) => st.kind === 'supplier')
  const [state, { data: supplier }, governorates, categories, scope] = await Promise.all([
    stateRead,
    sb().from('suppliers').select('contact_name, email, whatsapp, tax_id, payment_terms, coordinates_verified_at').eq('id', session.supplierId).maybeSingle(),
    sellsRead.then((sells) => (sells ? getGovernorates() : [])),
    sellsRead.then((sells) => (sells ? getCategories() : [])),
    sellsRead.then((sells) => (sells ? getScope(session.supplierId) : null)),
  ])
  const verified = !!supplier?.coordinates_verified_at
  const families = scope ? categories.filter((c) => !c.parent_id && (c.is_active || scope.categoryIds.includes(c.id))) : []
  const sold = scope ? families.filter((f) => scope.categoryIds.includes(f.id)).length : 0

  return (
    <>
      <DoorHead title={state.kind === 'architect' ? w.titleOffice : w.title} lead={w.lead}>
        <span id="company-state">
          <Pill tone={verified ? 'ok' : undefined}>{verified ? s.verified : s.notVerified}</Pill>
        </span>
      </DoorHead>
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <PageTabs locale={locale} t={t} kind={state.kind} on="company" />

      <div className="es-split">
        {/* the one form of the page: five fields and one save */}
        <section className="es-card" aria-labelledby="company-form-title">
          <h2 id="company-form-title" className="sr-only">
            {w.contact}
          </h2>
          <form action={saveBusinessAction} className="es-form" id="company-form">
            <input type="hidden" name="locale" value={locale} />
            <div className="es-form-row">
              <label className="es-field">
                <span>{s.contact}</span>
                <input id="c-contact" name="contact_name" maxLength={120} defaultValue={(supplier?.contact_name as string | null) ?? ''} className="es-input" autoComplete="name" />
              </label>
              <label className="es-field">
                <span>{w.whatsapp}</span>
                <input id="c-whatsapp" name="whatsapp" inputMode="tel" dir="ltr" defaultValue={(supplier?.whatsapp as string | null) ?? ''} className="es-input" />
              </label>
            </div>
            <label className="es-field">
              <span>{s.email}</span>
              <input id="c-email" name="email" type="email" dir="ltr" defaultValue={(supplier?.email as string | null) ?? ''} className="es-input" autoComplete="email" />
            </label>
            <label className="es-field">
              <span>{s.taxId}</span>
              <input id="c-tax" name="tax_id" dir="ltr" maxLength={40} defaultValue={(supplier?.tax_id as string | null) ?? ''} className="es-input" />
            </label>
            {/* a bank sells nothing to be paid for («30 يوماً من تاريخ الفاتورة» made no sense, 10/12/2026): the field
                is not asked, and what was written stays as it is */}
            {state.kind === 'bank' ? (
              <input type="hidden" name="payment_terms" value={(supplier?.payment_terms as string | null) ?? ''} />
            ) : (
              <label className="es-field">
                <span>{s.paymentTerms}</span>
                <input id="c-terms" name="payment_terms" maxLength={300} defaultValue={(supplier?.payment_terms as string | null) ?? ''} className="es-input" />
              </label>
            )}
            <p className="es-words">{w.recheck}</p>
            <button type="submit" className="es-btn es-btn-yellow es-btn-block">
              {t.common.save}
            </button>
          </form>
        </section>

        {scope && (
          <div className="es-rows content-start" id="company-more">
            <SheetOpen target={SCOPE} className="es-row">
              <span className="es-row-ic">
                <Ai name="pin" size={30} />
              </span>
              <span className="es-row-txt">
                <b>{w.scope}</b>
                <small>{w.scopeLine.replace('{c}', formatNumber(sold)).replace('{z}', formatNumber(scope.zones.length))}</small>
              </span>
            </SheetOpen>
          </div>
        )}
      </div>

      {scope && (
        <Sheet id={SCOPE} title={w.scope} closeLabel={v.frame.close} wide>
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
        </Sheet>
      )}
    </>
  )
}
