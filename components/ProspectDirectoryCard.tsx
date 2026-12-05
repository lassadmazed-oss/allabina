import { Card, Field, Pill, btnPrimary } from '@/components/ui'
import { saveDirectoryAction } from '@/lib/actions/hasiba'
import { DIRECTORY_CATS, type ProspectDirectory } from '@/lib/hasiba-data'
import type { Dict, Locale } from '@/lib/i18n'

/**
 * «الدليل العمومي» في بطاقة الجهة (05/12/2026): تبان في /annuaire ولّا لا، باسم عمومي (بلا أسماء أشخاص)، نشاط،
 * اختصاص وعنوان عمومي. التليفون والإيميل والسوم ما يخرجوش من الإدارة.
 */
export default function ProspectDirectoryCard({ locale, t, prospectRef, data, canManage }: { locale: Locale; t: Dict; prospectRef: string; data: ProspectDirectory; canManage: boolean }) {
  const d = t.directoryAdmin
  return (
    <section id="annuaire" className="scroll-mt-4">
      <Card title={d.title} hint={d.lede}>
        {data.in_directory && (
          <p className="mb-3">
            <Pill tone="gold">{d.badge}</Pill>
          </p>
        )}
        <form action={saveDirectoryAction} className="grid gap-3 sm:grid-cols-2">
          <fieldset disabled={!canManage} className="contents">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="ref" value={prospectRef} />
            <label className="flex min-h-11 items-center gap-2 text-sm font-semibold sm:col-span-2">
              <input id="dir-in" type="checkbox" name="in_directory" defaultChecked={data.in_directory} className="size-5" />
              {d.inDirectory}
            </label>
            <Field label={d.name}>
              <input id="dir-name" name="directory_name" maxLength={120} defaultValue={data.directory_name ?? ''} className="ui-input" />
            </Field>
            <Field label={d.category}>
              <select id="dir-cat" name="directory_category" defaultValue={data.directory_category ?? ''} className="ui-input">
                <option value="">—</option>
                {DIRECTORY_CATS.map((c) => (
                  <option key={c} value={c}>
                    {t.annuaire.cats[c]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={d.badgeAr}>
              <input name="directory_badge_ar" maxLength={160} defaultValue={data.directory_badge_ar ?? ''} className="ui-input" />
            </Field>
            <Field label={d.badgeFr}>
              <input name="directory_badge_fr" maxLength={160} dir="ltr" defaultValue={data.directory_badge_fr ?? ''} className="ui-input" />
            </Field>
            <div className="sm:col-span-2">
              <Field label={d.address}>
                <input name="directory_address" maxLength={300} defaultValue={data.directory_address ?? ''} className="ui-input" />
              </Field>
            </div>
            <Field label={d.nameFr}>
              <input id="dir-name-fr" name="directory_name_fr" maxLength={120} dir="ltr" defaultValue={data.directory_name_fr ?? ''} className="ui-input" />
            </Field>
            <Field label={d.addressFr}>
              <input id="dir-address-fr" name="directory_address_fr" maxLength={300} dir="ltr" defaultValue={data.directory_address_fr ?? ''} className="ui-input" />
            </Field>
            {canManage && (
              <div className="sm:col-span-2">
                <button type="submit" className={btnPrimary}>
                  {t.hasibaAdmin.save}
                </button>
              </div>
            )}
          </fieldset>
        </form>
      </Card>
    </section>
  )
}
