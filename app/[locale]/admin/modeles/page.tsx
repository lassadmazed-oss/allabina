import Link from 'next/link'
import ModelForm from '@/components/ModelForm'
import { OfferStatusPill } from '@/components/status'
import { Card, Empty, Field, Flash, PageHeader, btnGhost } from '@/components/ui'
import { saveModelSettingsAction } from '@/lib/actions/models'
import { requireStaff } from '@/lib/auth'
import { formatQuantity, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { getAllModels, getModelSettings } from '@/lib/model-queries'
import { coverOf } from '@/lib/models'
import { fileImage } from '@/lib/file-image'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).models.adminTitle }
}

/** نماذج المساكن: كلّ ما يراه الزائر في صفحة النماذج يُدار من هنا */
export default async function ModelsAdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'citizens.read')
  const canManage = session.permissions.has('citizens.models')
  const base = `/${locale}/admin/modeles`
  const [models, settings] = await Promise.all([getAllModels(), getModelSettings()])

  return (
    <>
      <PageHeader
        title={t.models.adminTitle}
        lede={t.models.adminLede}
        action={
          <Link href={`/${locale}/modeles`} className={btnGhost}>
            {t.models.seePublic}
          </Link>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      {/* «خلّي عدد النماذج في الصفحة الأولى يتبدّل من الإدارة» (30/11/2026) */}
      <section id="model-settings" className="mb-6 scroll-mt-4">
        <Card title={t.models.settingsTitle} hint={t.models.settingsHint}>
          <form action={saveModelSettingsAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 sm:items-end">
            <input type="hidden" name="locale" value={locale} />
            <Field label={t.models.homeCount} hint={t.models.homeCountHint}>
              <input id="ms-home" name="home_count" inputMode="numeric" dir="ltr" required defaultValue={settings.home_count} disabled={!canManage} className="ui-input num" />
            </Field>
            <Field label={t.models.latestCount} hint={t.models.latestCountHint}>
              <input id="ms-latest" name="latest_count" inputMode="numeric" dir="ltr" required defaultValue={settings.latest_count} disabled={!canManage} className="ui-input num" />
            </Field>
            {/* «خلّي عدد التصاور في الصفحة الأولى يتبدّل من الإدارة» (30/11/2026) */}
            <Field label={t.models.ideasCount} hint={t.models.ideasCountHint}>
              <input id="ms-ideas" name="ideas_count" inputMode="numeric" dir="ltr" required defaultValue={settings.ideas_count} disabled={!canManage} className="ui-input num" />
            </Field>
            {/* «خلّي عدد قصص النجاح في الصفحة الأولى يتبدّل من الإدارة» (03/12/2026) */}
            <Field label={t.models.storiesCount} hint={t.models.storiesCountHint}>
              <input id="ms-stories" name="stories_count" inputMode="numeric" dir="ltr" required defaultValue={settings.stories_count} disabled={!canManage} className="ui-input num" />
            </Field>
            {/* «خلّي عدد الشركاء في الصفحة الأولى يتبدّل من الإدارة» (03/12/2026) */}
            <Field label={t.models.partnersCount} hint={t.models.partnersCountHint}>
              <input id="ms-partners" name="partners_count" inputMode="numeric" dir="ltr" required defaultValue={settings.partners_count} disabled={!canManage} className="ui-input num" />
            </Field>
            {/* «خلّي عدد المعماريين في الصفحة الأولى يتبدّل من الإدارة» (04/12/2026) */}
            <Field label={t.models.architectsCount} hint={t.models.architectsCountHint}>
              <input id="ms-architects" name="architects_count" inputMode="numeric" dir="ltr" required defaultValue={settings.architects_count} disabled={!canManage} className="ui-input num" />
            </Field>
            {/* «خلّي عدد النماذج في صفحة المعماريين يتبدّل من الإدارة» (04/12/2026): «تصاميمه» في صفحة كلّ معماري */}
            <Field label={t.models.architectDesignsCount} hint={t.models.architectDesignsCountHint}>
              <input id="ms-architect-designs" name="architect_designs_count" inputMode="numeric" dir="ltr" required defaultValue={settings.architect_designs_count} disabled={!canManage} className="ui-input num" />
            </Field>
            {canManage && (
              <div>
                <button type="submit" className={btnGhost}>
                  {t.common.save}
                </button>
              </div>
            )}
          </form>
        </Card>
      </section>

      {models.length === 0 ? (
        <Empty>{t.models.adminEmpty}</Empty>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {models.map((m) => {
            const cover = coverOf(m.images)
            return (
              <li key={m.id}>
                <Link href={`${base}/${m.id}`} className="flex h-full flex-col overflow-hidden rounded-xl border border-line bg-surface transition hover:border-brand">
                  <div className="aspect-[3/2] bg-brand-soft">
                    {cover && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img {...fileImage(`/api/files/model/${cover.id}`, 'card')} alt="" loading="lazy" className="size-full object-cover" />
                    )}
                  </div>
                  <div className="flex flex-1 flex-col gap-1 p-3">
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-faint">{ltr(m.ref)}</span>
                      <OfferStatusPill status={m.status} t={t} />
                    </span>
                    <span className="font-semibold text-brand">{locale === 'fr' ? m.title_fr : m.title_ar}</span>
                    {m.architect_name && (
                      <span className="text-xs text-ink-soft">
                        {t.archi.designedBy}: {m.architect_name}
                        {m.status === 'draft' && m.submitted_at && <span className="ms-2 rounded-full bg-warn-soft px-2 py-0.5 font-semibold text-warn">{t.archi.status.pending}</span>}
                      </span>
                    )}
                    <span className="text-sm text-muted">
                      <span className="num">{formatQuantity(m.area_m2)}</span> {t.projects.squareMeters} · {t.models.images}: <span className="num">{formatQuantity(m.images.length)}</span>
                    </span>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}

      {canManage && (
        <Card title={t.models.new} className="mt-6">
          <ModelForm locale={locale} t={t} />
        </Card>
      )}
    </>
  )
}
