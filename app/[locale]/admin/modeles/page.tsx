import Link from 'next/link'
import ModelForm from '@/components/ModelForm'
import { OfferStatusPill } from '@/components/status'
import { Btn, Empty, MoreItem, Notice, PageHead, Sheet } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { Field } from '@/components/ui'
import { saveModelSettingsAction } from '@/lib/actions/models'
import { requireStaff } from '@/lib/auth'
import { formatQuantity, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { getAllModels, getModelSettings } from '@/lib/model-queries'
import { coverOf } from '@/lib/models'
import { fileImage } from '@/lib/file-image'
import KeepFold from '@/components/admin/kit/KeepFold'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).models.adminTitle }
}

/**
 * نماذج المساكن: كلّ ما يراه الزائر في صفحة النماذج يُدار من هنا.
 * Admin compact (owner 08/12/2026, part B): no lede; the models first, small cards (2 in a row on a phone, 4 on a computer)
 * in a box that scrolls; the home-page numbers folded behind one line with their count; «new model» in a sheet.
 */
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
  const v = t.v4admin
  const session = await requireStaff(locale, 'citizens.read')
  const canManage = session.permissions.has('citizens.models')
  const base = `/${locale}/admin/modeles`
  const [models, settings] = await Promise.all([getAllModels(), getModelSettings()])

  return (
    <>
      <PageHead
        title={t.models.adminTitle}
        sub={`${formatQuantity(models.length)} · ${t.models.images}: ${formatQuantity(models.reduce((n, m) => n + m.images.length, 0))}`}
        action={
          canManage ? (
            <Btn sheet="new-model" kind="gold" ai="house">
              {t.models.new}
            </Btn>
          ) : undefined
        }
        more={<MoreItem href={`/${locale}/modeles`} ai="globe" label={t.models.seePublic} />}
        moreLabel={v.more}
        closeLabel={v.close}
      />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />

      {/* «خلّي عدد النماذج في الصفحة الأولى يتبدّل من الإدارة» (30/11/2026) — مطويّة: سطر واحد بعددها */}
      <details id="model-settings" className="ak-fold scroll-mt-4" style={{ marginBottom: 10 }}>
        <summary>
          {t.models.settingsTitle} <span className="num text-muted">· 7</span>
        </summary>
        <div>
          <p className="mb-2 text-xs text-muted">{t.models.settingsHint}</p>
          <form action={saveModelSettingsAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 sm:items-end">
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
                <Btn type="submit" kind="line">
                  {t.common.save}
                </Btn>
              </div>
            )}
          </form>
        </div>
      </details>

      {models.length === 0 ? (
        <Empty ai="house" title={t.models.adminEmpty} />
      ) : (
        <Fit label={t.models.adminTitle}>
          <ul className="grid grid-cols-2 gap-2 @3xl:grid-cols-3 @5xl:grid-cols-4">
            {models.map((m) => {
              const cover = coverOf(m.images)
              return (
                <li key={m.id}>
                  <Link href={`${base}/${m.id}`} className="flex h-full flex-col overflow-hidden rounded-xl border border-line bg-surface transition hover:border-brand">
                    <div className="aspect-[16/9] bg-brand-soft">
                      {cover && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img {...fileImage(`/api/files/model/${cover.id}`, 'card')} alt="" loading="lazy" className="size-full object-cover" />
                      )}
                    </div>
                    <div className="flex flex-1 flex-col gap-0.5 px-2.5 py-2">
                      <span className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-[11px] text-faint">{ltr(m.ref)}</span>
                        <OfferStatusPill status={m.status} t={t} />
                      </span>
                      <span className="line-clamp-1 text-sm font-semibold text-brand">{locale === 'fr' ? m.title_fr : m.title_ar}</span>
                      {m.architect_name && (
                        <span className="line-clamp-1 text-xs text-ink-soft">
                          {t.archi.designedBy}: {m.architect_name}
                          {m.status === 'draft' && m.submitted_at && <span className="ms-2 rounded-full bg-warn-soft px-2 py-0.5 font-semibold text-warn">{t.archi.status.pending}</span>}
                        </span>
                      )}
                      <span className="text-xs text-muted">
                        <span className="num">{formatQuantity(m.area_m2)}</span> {t.projects.squareMeters} · {t.models.images}: <span className="num">{formatQuantity(m.images.length)}</span>
                      </span>
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        </Fit>
      )}

      {canManage && (
        <Sheet id="new-model" title={t.models.new} kicker={t.models.adminTitle} size="wide" closeLabel={v.close}>
          <ModelForm locale={locale} t={t} />
        </Sheet>
      )}
    </>
  )
}
