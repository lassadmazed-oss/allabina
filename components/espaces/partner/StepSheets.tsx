import MapPicker from '@/components/MapPicker'
import { Sheet } from '@/components/espaces/Sheet'
import { addWorkPhotosAction, savePlaceAction, saveDetailsAction } from '@/app/[locale]/fournisseur/_lib/actions'
import { PHOTOS_AT_ONCE, type PartnerState } from '@/app/[locale]/fournisseur/_lib/state'
import { HOURS_MAX } from '@/lib/partner-profile'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import type { Governorate } from '@/lib/queries'
import { fillText } from '@/lib/format'

/** The sheets of the three onboarding steps (ids below); any screen of the partner space can open them */
export const STEP_SHEET = { details: 'step-details', place: 'step-place', work: 'step-work' } as const
export type StepKey = keyof typeof STEP_SHEET

function Hidden({ locale, back }: { locale: Locale; back: string }) {
  return (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="back" value={back} />
    </>
  )
}

export default function StepSheets({
  locale,
  t,
  state,
  governorates,
  back,
  only,
}: {
  locale: Locale
  t: Dict
  state: PartnerState
  governorates: Governorate[]
  /** the screen the sheet was opened from: the form comes back to it */
  back: string
  only?: StepKey[]
}) {
  const v = t.v4espaces
  const f = v.form
  const s = v.steps
  const p = state.profile
  const room = Math.max(0, state.counts.photosMax - state.counts.photos)
  const want = (k: StepKey) => !only || only.includes(k)

  return (
    <>
      {want('details') && (
        <Sheet id={STEP_SHEET.details} kicker={`1 · ${s.title}`} title={s.details.title} closeLabel={v.frame.close}>
          <form action={saveDetailsAction} className="es-form">
            <Hidden locale={locale} back={back} />
            <label className="es-field">
              <span>{state.kind === 'architect' ? f.nameOffice : state.kind === 'bank' ? f.nameBank : f.name}</span>
              <input className="es-input" name="company_name" defaultValue={state.name} required minLength={2} maxLength={120} autoComplete="organization" />
            </label>
            <div className="es-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
              <label className="es-field">
                <span>{f.phone}</span>
                <input className="es-input" name="phone" defaultValue={state.phone ?? ''} required inputMode="tel" dir="ltr" autoComplete="tel" />
              </label>
              <label className="es-field">
                <span>{f.whatsapp}</span>
                <input className="es-input" name="whatsapp" defaultValue={state.whatsapp ?? ''} inputMode="tel" dir="ltr" />
              </label>
            </div>
            <small className="es-words">{f.whatsappHint}</small>
            <label className="es-field">
              <span>{f.presentation}</span>
              <textarea className="es-input" name="presentation" defaultValue={p.presentation} maxLength={1500} rows={3} />
            </label>
            <label className="es-field">
              <span>{f.logo}</span>
              <input className="es-input" type="file" name="logo" accept="image/png,image/jpeg,image/webp" />
              <small>{f.logoHint}</small>
            </label>
            <button type="submit" className="es-btn es-btn-yellow">
              {f.save}
            </button>
          </form>
        </Sheet>
      )}

      {want('place') && (
        <Sheet id={STEP_SHEET.place} kicker={`2 · ${s.title}`} title={s.place.title} closeLabel={v.frame.close} wide>
          <form action={savePlaceAction} className="es-form">
            <Hidden locale={locale} back={back} />
            <div className="es-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
              <label className="es-field">
                <span>{f.governorate}</span>
                <select className="es-input" name="governorate_code" defaultValue={p.governorate} required>
                  <option value="">{f.pick}</option>
                  {governorates.map((g) => (
                    <option key={g.code} value={g.code}>
                      {nameOf(locale, g)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="es-field">
                <span>{f.address}</span>
                <input className="es-input" name="address" defaultValue={p.address} maxLength={200} autoComplete="street-address" />
              </label>
            </div>
            <label className="es-field">
              <span>{f.hours}</span>
              <input className="es-input" name="opening_hours" defaultValue={p.hours} maxLength={HOURS_MAX} placeholder={f.hoursHint} />
            </label>
            <label className="es-field">
              <span>{f.maps}</span>
              <input className="es-input" name="maps_url" defaultValue={p.maps} type="url" dir="ltr" placeholder="https://maps.app.goo.gl/…" />
              <small>{f.mapsHint}</small>
            </label>
            <MapPicker idPrefix="es-pin" lat={p.lat} lng={p.lng} labels={t.shuraka.pin} />
            <button type="submit" className="es-btn es-btn-yellow">
              {f.save}
            </button>
          </form>
        </Sheet>
      )}

      {want('work') && (
        <Sheet id={STEP_SHEET.work} kicker={`3 · ${s.title}`} title={s.work.title} closeLabel={v.frame.close}>
          {room > 0 ? (
            <form action={addWorkPhotosAction} className="es-form">
              <Hidden locale={locale} back={back} />
              <label className="es-field">
                <span>{f.photos}</span>
                <input className="es-input" type="file" name="photos" accept="image/png,image/jpeg,image/webp" multiple required />
                <small>
                  {f.photosHint} {fillText(f.left, { n: String(Math.min(room, PHOTOS_AT_ONCE)) })}
                </small>
              </label>
              <label className="es-field">
                <span>{f.caption}</span>
                <input className="es-input" name="caption" maxLength={120} />
              </label>
              <button type="submit" className="es-btn es-btn-yellow">
                {f.send}
              </button>
            </form>
          ) : (
            <p className="es-note is-warn">{f.full}</p>
          )}
        </Sheet>
      )}
    </>
  )
}
