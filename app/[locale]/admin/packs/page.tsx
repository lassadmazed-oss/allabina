import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import PackPrice from '@/components/PackPrice'
import { COMPANY } from '@/lib/company'
import { Banner, Card, Empty, Field, Flash, Pill, btnGhost, btnPrimary, btnSmall, inputCls, tdCls } from '@/components/ui'
import { MoreItem, PageHead } from '@/components/admin/kit'
import KeepFold from '@/components/admin/kit/KeepFold'
import Fit from '@/components/admin/kit/Fit'
import { createPackAction, decideBannerSloganAction, savePackAction, savePackSettingsAction, sendTestEmailAction } from '@/lib/actions/partners'
import { BANNER_STRIP_VISIBLE } from '@/lib/ads'
import { emailReady, getOutbox } from '@/lib/emails'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getLaunchOffer, getPackSettings, getPacks, getPendingSlogans } from '@/lib/partner-queries'
import { PACK_AUDIENCE_GROUPS, isUnlimited, launchOpen, type Pack } from '@/lib/partners'
import { packOfferText } from '@/lib/i18n/v4/pack-offer'
import { limitText } from '@/lib/pack-limits'
import { partnersOffice, seesPartnerMoney } from '@/lib/partner-office'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).partners.adminTitle }
}

const decimal = (n: number) => String(n).replace('.', ',')

/**
 * الباكات والأثمان — «3 مستويات … من 59 حتّى لـ200 دينار كلّ شهر» و«أوّل 100 شركة عندهم أوفر»
 * (صاحب المشروع، 18/11/2026)، ثمّ المستوى المجّاني، باكٌ لمهنة ومستوى جديد (19/11/2026)، ثمّ «باك نتاع
 * شهر وباك نتاع عام وهو يختار … كلّ شيء بارامترابل» (21/11/2026): لكلّ باك ثمن الشهر، ثمن العام، وبأيّ
 * طريقة يتباع. كلّ ثمن وكلّ حدّ يُكتب هنا، لا في البرنامج.
 * الطلبات والمتابعة في «طلبات الباكات» (`/admin/abonnements`)، والفواتير في شاشتها (`/admin/factures`).
 *
 * الشكل (الشركاء على طريقة مزاد، الجزء الخامس، 03/12/2026، «Offres & prix»): الباكات قائمة على جنب — الثمن
 * وحدود كلّ باك، والموقوف مشطّب — مع «الإعدادات» و«+ باك جديد». اللي تختارو (`?p=`) يتحلّ في اللوحة؛ وبلا
 * اختيار: «اختار من القائمة». الحفظ يرجّع لنفس اللوحة (`#pack-panel`). على البورتابل: القائمة ثمّ اللوحة.
 */
export default async function PacksAdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string; p?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'suppliers.read')
  // الباكات وأثمانها علامة؛ قرار شعار الشريك علامة؛ رسالة التجربة علامة (25/11/2026)
  const canManage = session.permissions.has('suppliers.packs')
  const canContent = session.permissions.has('suppliers.content')
  const canEmail = session.permissions.has('suppliers.email')
  // the sales agent (11/12/2026): the packs and their prices; not the invoices, the billing settings nor the partners' e-mails
  const money = seesPartnerMoney(session.permissions)
  const office = partnersOffice(session.permissions)
  const billing = money || canManage
  const p = t.partners
  const s = t.subs

  const [packs, settings, offer, outbox, slogans] = await Promise.all([getPacks(false), getPackSettings(), getLaunchOffer(), getOutbox({ limit: 30 }), getPendingSlogans()])
  // الإيميل: مهيّأ (مفتاح المزوّد في البيئة)؟ ومشغَّل من الإعدادات؟
  const mailConfig = emailReady()
  const mailState = !settings.emails_enabled ? 'off' : mailConfig ? 'ready' : 'missing'
  const emKinds = p.emKinds as Record<string, string>
  const emStatus = p.emStatus as Record<string, string>
  const emReasons = p.emReasons as Record<string, string>
  const mailTone = { queued: 'amber', sent: 'green', failed: 'red', skipped: 'gray' } as const
  // «Offres & prix» (مزاد): اللي تختارو من القائمة يتحلّ في اللوحة
  const pp = t.packsPanel
  // owner 10/12/2026: a blank limit = unlimited (NULL; Infinity in memory, lib/pack-limits.ts); the welcome months; the branches, per pack
  const o = packOfferText(locale)
  const lim = (n: number | undefined) => (n === undefined ? undefined : Number.isFinite(n) ? n : '')
  const chosen = sp.p ?? ''
  const selected = packs.find((x) => x.code === chosen) ?? null
  const panel: 'pack' | 'settings' | 'new' | 'none' = selected ? 'pack' : chosen === 'settings' && billing ? 'settings' : chosen === 'new' && canManage ? 'new' : 'none'
  const panelHref = (x: string) => `/${locale}/admin/packs?p=${encodeURIComponent(x)}#pack-panel`
  const rowCls = (on: boolean) => `block rounded-lg px-3 py-1.5 transition-colors ${on ? 'bg-brand-soft ring-1 ring-brand/25' : 'hover:bg-surface-2'}`
  const flash = <Flash ok={sp.ok} err={sp.err} t={t} />
  const packForm = (pack: Pack) => (
    <form id="pack-editor" key={pack.code} action={savePackAction} className={`grid content-start gap-3 rounded-xl border bg-surface p-4 ${pack.is_free ? 'border-ok' : 'border-line'}`}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="code" value={pack.code} />
      <h2 className="display flex flex-wrap items-center gap-2 text-base font-bold text-brand">
        {nameOf(locale, pack)}
        {pack.is_free && <Pill tone="green">{p.freeTag}</Pill>}
        {pack.is_trial ? <Pill tone="amber">{o.trialTag}</Pill> : !pack.is_active && <Pill tone="gray">{t.common.inactive}</Pill>}
      </h2>
      {pack.is_trial ? <p className="text-xs leading-6 text-ink-soft">{o.trialTeamHint(settings.trial_months)} {o.trialMonthsHint}</p> : pack.is_free ? <p className="text-xs leading-6 text-ink-soft">{p.freeLevelHint}</p> : <div className="-mt-2">{/* الثمن كيف يشوفو الشريك */}<PackPrice pack={pack} annualRate={settings.annual_discount_rate} locale={locale} t={t} /></div>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t.categories.nameAr}>
          <input id={`pk-ar-${pack.code}`} name="name_ar" required defaultValue={pack.name_ar} disabled={!canManage} className="ui-input" />
        </Field>
        <Field label={t.categories.nameFr}>
          <input id={`pk-fr-${pack.code}`} name="name_fr" dir="ltr" required defaultValue={pack.name_fr} disabled={!canManage} className="ui-input" />
        </Field>
      </div>
      {/* «التجربة 3 شهور» (14/12/2026): كيف المستوى المجّاني — بلا سوم، والمدّة في الإعدادات */}
      {pack.is_free || pack.is_trial ? (
        <input type="hidden" name="monthly_price" value="0" />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={p.monthlyPrice}>
              <input id={`pk-price-${pack.code}`} name="monthly_price" inputMode="decimal" dir="ltr" required defaultValue={decimal(pack.monthly_price)} disabled={!canManage} className="ui-input" />
            </Field>
            <Field label={s.annualPrice} hint={s.annualPriceHint} optional={t.common.optional}>
              <input id={`pk-annual-${pack.code}`} name="annual_price" inputMode="decimal" dir="ltr" defaultValue={pack.annual_price === null ? '' : decimal(pack.annual_price)} disabled={!canManage} className="ui-input" />
            </Field>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {(
              [
                ['sells_monthly', s.sellsMonthly, pack.sells_monthly],
                ['sells_annual', s.sellsAnnual, pack.sells_annual],
              ] as const
            ).map(([name, label, on]) => (
              <label key={name} className="flex items-center gap-2 text-sm font-semibold text-ink">
                <input id={`pk-${name}-${pack.code}`} type="checkbox" name={name} defaultChecked={on} disabled={!canManage} className="accent-brand" />
                {label}
              </label>
            ))}
          </div>
        </>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={p.packAudienceLabel}>
          <select id={`pk-audience-${pack.code}`} name="audience" defaultValue={pack.audience ?? 'supplier'} disabled={!canManage} className="ui-input">
            {PACK_AUDIENCE_GROUPS.map((g) => (
              <option key={g} value={g}>
                {p.packAudienceGroups[g]}
              </option>
            ))}
          </select>
        </Field>
        {!pack.is_free && !pack.is_trial && (
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-ink">
            <input id={`pk-onreq-${pack.code}`} type="checkbox" name="price_on_request" defaultChecked={!!pack.price_on_request} disabled={!canManage} className="accent-brand" />
            {p.priceOnRequest}
          </label>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={p.maxPhotos}>
          <input id={`pk-photos-${pack.code}`} name="max_photos" inputMode="numeric" dir="ltr" placeholder={o.unlimited} defaultValue={lim(pack.max_photos)} disabled={!canManage} className="ui-input" />
        </Field>
        <Field label={p.maxArticles} hint={o.blankUnlimited}>
          <input id={`pk-articles-${pack.code}`} name="max_articles" inputMode="numeric" dir="ltr" placeholder={o.unlimited} defaultValue={lim(pack.max_articles)} disabled={!canManage} className="ui-input" />
        </Field>
      </div>
      {(pack.audience ?? 'supplier') !== 'architect' ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={p.maxCatalogs} hint={o.blankUnlimited}>
            <input id={`pk-catalogs-${pack.code}`} name="max_catalogs" inputMode="numeric" dir="ltr" placeholder={o.unlimited} defaultValue={lim(pack.max_catalogs ?? 0)} disabled={!canManage} className="ui-input" />
          </Field>
          <Field label={p.maxArticlePhotos} hint={o.blankUnlimited}>
            <input id={`pk-artphotos-${pack.code}`} name="max_article_photos" inputMode="numeric" dir="ltr" placeholder={o.unlimited} defaultValue={lim(pack.max_article_photos ?? 4)} disabled={!canManage} className="ui-input" />
          </Field>
          <Field label={p.maxRefProjects}>
            <input id={`pk-refproj-${pack.code}`} name="max_ref_projects" inputMode="numeric" dir="ltr" defaultValue={pack.max_ref_projects ?? 0} disabled={!canManage} className="ui-input" />
          </Field>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={p.maxProjects}>
            <input id={`pk-projects-${pack.code}`} name="max_projects" inputMode="numeric" dir="ltr" defaultValue={pack.max_projects ?? 6} disabled={!canManage} className="ui-input" />
          </Field>
          <Field label={p.maxProjectPhotos}>
            <input id={`pk-projphotos-${pack.code}`} name="max_project_photos" inputMode="numeric" dir="ltr" defaultValue={pack.max_project_photos ?? 8} disabled={!canManage} className="ui-input" />
          </Field>
          <Field label={p.maxCollections}>
            <input id={`pk-collections-${pack.code}`} name="max_collections" inputMode="numeric" dir="ltr" defaultValue={pack.max_collections ?? 2} disabled={!canManage} className="ui-input" />
          </Field>
        </div>
      )}
      {!pack.is_free && !pack.is_trial && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Field label={o.welcomeLabel} hint={o.welcomeHint}>
            <input id={`pk-welcome-${pack.code}`} name="welcome_free_months" inputMode="numeric" dir="ltr" required defaultValue={pack.welcome_free_months ?? 0} disabled={!canManage} className="ui-input" />
          </Field>
          <Field label={o.freeCardsLabel} hint={o.freeCardsHint}>
            <input id={`pk-cards-${pack.code}`} name="free_cards" inputMode="numeric" dir="ltr" required defaultValue={pack.free_cards ?? 0} disabled={!canManage} className="ui-input" />
          </Field>
          {(pack.audience ?? 'supplier') !== 'architect' && (
            <>
              <Field label={o.branchesIncluded}>
                <input id={`pk-branches-${pack.code}`} name="branches_included" inputMode="numeric" dir="ltr" required defaultValue={pack.branches_included ?? 0} disabled={!canManage} className="ui-input" />
              </Field>
              <Field label={o.branchPrice} hint={o.branchPriceHint} optional={t.common.optional}>
                <input id={`pk-branch-price-${pack.code}`} name="branch_monthly_price" inputMode="decimal" dir="ltr" defaultValue={pack.branch_monthly_price == null ? '' : decimal(pack.branch_monthly_price)} disabled={!canManage} className="ui-input" />
              </Field>
            </>
          )}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={p.serviceAr} optional={t.common.optional}>
          <textarea id={`pk-service-ar-${pack.code}`} name="service_ar" rows={2} maxLength={400} defaultValue={pack.service_ar ?? ''} disabled={!canManage} className="ui-input" />
        </Field>
        <Field label={p.serviceFr} optional={t.common.optional}>
          <textarea id={`pk-service-fr-${pack.code}`} name="service_fr" dir="ltr" lang="fr" rows={2} maxLength={400} defaultValue={pack.service_fr ?? ''} disabled={!canManage} className="ui-input" />
        </Field>
      </div>
      {(
        [
          ['shows_phone', p.showsPhone, pack.shows_phone],
          ['featured', p.isFeatured, pack.featured],
          ...(pack.is_free || pack.is_trial ? [] : ([['has_banner', p.bBanner, pack.has_banner]] as const)),
          // the trial pack is never sold: no «active» switch (packs_trial_check)
          ...(pack.is_trial ? [] : ([['is_active', t.common.active, pack.is_active]] as const)),
        ] as const
      ).map(([name, label, on]) => (
        <label key={name} className="flex items-center gap-2 text-sm text-ink">
          <input id={`pk-${name}-${pack.code}`} type="checkbox" name={name} defaultChecked={on} disabled={!canManage} className="accent-brand" />
          {label}
        </label>
      ))}
      {canManage && (
        <button type="submit" className={btnPrimary}>
          {t.common.save}
        </button>
      )}
    </form>
  )

  return (
    <>
      {/* compact (owner 08/12/2026, «admin compact»): no lede; the pitch, the requests, the invoices and the public page behind
          «⋯»; the list beside the open panel (on a phone: the list, or the panel with a way back); the panel scrolls in its
          own box; the e-mails folded behind one line with their count */}
      <PageHead
        title={p.adminTitle}
        more={
          <>
            <MoreItem href={`/${locale}/admin/prospection/presentation`} ai="megaphone" label={t.admin3.commercial.openPitch} />
            {money ? <MoreItem href={`/${locale}/admin/abonnements`} ai="handshake" label={s.title} /> : null}
            {money ? <MoreItem href={`/${locale}/admin/factures`} ai="wallet" label={s.invTitle} /> : null}
            <MoreItem href={`/${locale}/packs`} ai="globe" label={p.packsTitle} />
          </>
        }
        moreLabel={t.v4admin.more}
        closeLabel={t.v4admin.close}
        moreId="packs-more"
      />
      {panel === 'none' && flash}
      <KeepFold />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {/* جمل البانيير الإشهاري: لا تظهر في الشريط قبل مصادقة الفريق. والشريط مخبّى (24/11/2026): لا شيء يُصادَق عليه */}
        {BANNER_STRIP_VISIBLE && slogans.length > 0 && (
          <div id="bannieres" className="scroll-mt-4">
            <Card title={p.slogansTitle}>
              <ul className="grid gap-2">
                {slogans.map((x) => (
                  <li key={x.id} className="grid gap-2 rounded-lg border border-line p-3 text-sm lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
                    <p className="min-w-0">
                      <Link href={`/${locale}/admin/fournisseurs/${x.id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                        {x.company_name}
                      </Link>{' '}
                      <span className="num text-xs text-muted">{ltr(x.ref)}</span>
                      <span className="mt-0.5 block text-ink">«{x.banner_text}»</span>
                    </p>
                    {canContent && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <form action={decideBannerSloganAction}>
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="supplier_id" value={x.id} />
                          <input type="hidden" name="decision" value="publish" />
                          <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
                            {p.sloganApprove}
                          </button>
                        </form>
                        <form action={decideBannerSloganAction} className="flex items-center gap-1.5">
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="supplier_id" value={x.id} />
                          <input type="hidden" name="decision" value="refuse" />
                          <input name="reason" required minLength={3} maxLength={200} aria-label={p.sloganReason} placeholder={p.sloganReason} className={`${inputCls} w-40`} />
                          <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                            {p.sloganRefuse}
                          </button>
                        </form>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        )}

        {/* «Offres & prix» متاع مزاد (03/12/2026): القائمة على جنب، واللوحة على الجنب الآخر */}
        {/* admin compact (09/12): the list and the open panel share one screen-tall box, each scrolling on its own */}
        <Fit className="aa-packs-fit">
        <div id="offres" data-panel={panel} className="aa-packs grid grid-cols-[minmax(0,1fr)] gap-3 @4xl:grid-cols-[19rem_minmax(0,1fr)] @4xl:items-start">
          <nav id="pack-list" aria-label={pp.list} className="rounded-xl border border-line bg-surface p-2 @4xl:sticky @4xl:top-4">
            <p className="flex items-center justify-between px-3 pb-1.5 pt-1 text-xs font-bold text-muted">
              {pp.list} <span className="num font-normal text-faint">{packs.length}</span>
            </p>
            <ul id="pack-levels" className="grid gap-0.5">
              {packs.map((pack) => {
                const on = panel === 'pack' && selected?.code === pack.code
                return (
                  <li key={pack.code}>
                    <Link id={`pick-${pack.code}`} href={panelHref(pack.code)} aria-current={on ? 'page' : undefined} className={rowCls(on)}>
                      <span className="flex items-baseline justify-between gap-3">
                        <span className={`min-w-0 break-words text-sm font-bold ${pack.is_active || pack.is_trial ? 'text-ink' : 'text-muted line-through'}`}>{nameOf(locale, pack)}</span>
                        {pack.is_trial ? (
                          <Pill tone="amber">{packOfferText(locale).trialTag}</Pill>
                        ) : pack.is_free ? (
                          <Pill tone="green">{p.freeTag}</Pill>
                        ) : (
                          <span className="shrink-0 text-sm">
                            <span className="num font-bold text-ink">{formatMoney(pack.monthly_price, locale)}</span> <span className="text-xs text-muted">{p.perMonth}</span>
                          </span>
                        )}
                      </span>
                      {!pack.is_free && !pack.is_trial && <AmountWords amount={pack.monthly_price} locale={locale} className="text-end text-[11px] leading-4 text-faint" />}
                      <span className="mt-0.5 block text-xs text-muted">
                        {pp.photos}: <span className="num">{limitText(pack.max_photos, pp.unlimited)}</span> · {pp.articles}: {isUnlimited(pack.max_articles) ? pp.unlimited : <span className="num">{pack.max_articles}</span>}
                        {!pack.is_active && !pack.is_trial && <> · {t.common.inactive}</>}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
            <div className="mt-2 grid gap-0.5 border-t border-line pt-2">
              {billing && (
              <Link id="pick-settings" href={panelHref('settings')} aria-current={panel === 'settings' ? 'page' : undefined} className={rowCls(panel === 'settings')}>
                <span className="block text-sm font-bold text-ink">{p.settingsTitle}</span>
                <span className="mt-0.5 block text-xs text-muted">
                  {p.launchUsed}: <span className="num">{formatQuantity(offer.used)}</span> / <span className="num">{formatQuantity(offer.slots)}</span>
                </span>
              </Link>
              )}
              {canManage && (
                <Link id="pick-new" href={panelHref('new')} aria-current={panel === 'new' ? 'page' : undefined} className={`${rowCls(panel === 'new')} text-sm font-bold text-brand`}>
                  + {p.newPackTitle}
                </Link>
              )}
            </div>
          </nav>

          {/* على البورتابل: اللوحة المحلولة قبل القائمة (الرجوع من الحفظ ما يحملش #pack-panel) */}
          <section id="pack-panel" aria-live="polite" className={`grid min-w-0 scroll-mt-4 content-start gap-3 ${panel === 'none' ? '' : 'order-first @4xl:order-none'}`}>
            {panel !== 'none' && flash}
            {panel !== 'none' && (
              <Link href={`/${locale}/admin/packs`} className="aa-panel-back">
                <span aria-hidden="true">{locale === 'ar' ? '→' : '←'}</span> {pp.list}
              </Link>
            )}
            <div className="aa-panel">
            {panel === 'pack' && selected && packForm(selected)}
            {panel === 'settings' && (
              <div id="reglages">
                <Card title={p.settingsTitle} hint={p.launchHint}>
                  <div className="mb-4">
                    <Banner tone={launchOpen(offer) ? 'ok' : 'info'}>
                      {p.launchUsed}: <span className="num font-bold">{formatQuantity(offer.used)}</span> / <span className="num">{formatQuantity(offer.slots)}</span>
                    </Banner>
                  </div>
                  <form action={savePackSettingsAction} className="grid gap-3 sm:grid-cols-2">
                    <input type="hidden" name="locale" value={locale} />
                    <Field label={p.launchSlots}>
                      <input id="ps-slots" name="launch_slots" inputMode="numeric" dir="ltr" required defaultValue={settings.launch_slots} disabled={!canManage} className="ui-input" />
                    </Field>
                    <Field label={p.launchDiscount}>
                      <input id="ps-discount" name="launch_discount_rate" inputMode="decimal" dir="ltr" required defaultValue={decimal(settings.launch_discount_rate)} disabled={!canManage} className="ui-input" />
                    </Field>
                    <Field label={p.launchDuration}>
                      <input id="ps-months" name="launch_months" inputMode="numeric" dir="ltr" required defaultValue={settings.launch_months} disabled={!canManage} className="ui-input" />
                    </Field>
                    <Field label={p.vatRate}>
                      <input id="ps-vat" name="vat_rate" inputMode="decimal" dir="ltr" required defaultValue={decimal(settings.vat_rate)} disabled={!canManage} className="ui-input" />
                    </Field>
                    <Field label={p.annualDiscount}>
                      <input id="ps-annual" name="annual_discount_rate" inputMode="decimal" dir="ltr" required defaultValue={decimal(settings.annual_discount_rate)} disabled={!canManage} className="ui-input" />
                    </Field>
                    <Field label={p.noticeDays}>
                      <input id="ps-notice" name="renewal_notice_days" inputMode="numeric" dir="ltr" required defaultValue={settings.renewal_notice_days} disabled={!canManage} className="ui-input" />
                    </Field>
                    {/* «خلّي عدد الاختيارات المجانية يتبدّل من الإدارة» (30/11/2026): كانو 3 و3 في الكود */}
                    <Field label={p.freeArticles} hint={p.freeHint}>
                      <input id="ps-free-articles" name="free_articles" inputMode="numeric" dir="ltr" required defaultValue={settings.free_articles} disabled={!canManage} className="ui-input" />
                    </Field>
                    <Field label={p.freePhotos}>
                      <input id="ps-free-photos" name="free_photos" inputMode="numeric" dir="ltr" required defaultValue={settings.free_photos} disabled={!canManage} className="ui-input" />
                    </Field>
                    <Field label={packOfferText(locale).trialMonthsLabel} hint={packOfferText(locale).trialMonthsHint}>
                      <input id="ps-trial" name="trial_months" inputMode="numeric" dir="ltr" required defaultValue={settings.trial_months} disabled={!canManage} className="ui-input" />
                    </Field>
                    <p className="text-xs leading-6 text-muted sm:col-span-2">{p.annualHint}</p>
                    {/* «فما حاجة احنا عندنا 1% نتاع التاج … زيدها» (04/12/2026): الخصم من المورد على الفاتورة */}
                    <Field label={p.withholdingRate} hint={p.withholdingHint}>
                      <input id="ps-withholding" name="withholding_rate" inputMode="decimal" dir="ltr" required defaultValue={decimal(settings.withholding_rate)} disabled={!canManage} className="ui-input" />
                    </Field>
                    <Field label={p.withholdingThreshold}>
                      <input id="ps-withholding-threshold" name="withholding_threshold" inputMode="decimal" dir="ltr" required defaultValue={decimal(settings.withholding_threshold)} disabled={!canManage} className="ui-input" />
                    </Field>
                    {/* الفروع: في كلّ باك وحدو من 10/12/2026 (صاحب المشروع)، موش هنا */}
                    <Field label={p.emTeam} hint={p.emTeamHint} optional={t.common.optional}>
                      <input id="ps-team-email" name="team_email" type="email" dir="ltr" maxLength={200} defaultValue={settings.team_email ?? ''} disabled={!canManage} className="ui-input" />
                    </Field>
                    <label className="flex items-center gap-2 self-end pb-2 text-sm text-ink">
                      <input id="ps-emails" type="checkbox" name="emails_enabled" defaultChecked={settings.emails_enabled} disabled={!canManage} className="accent-brand" />
                      {p.emEnabled}
                    </label>
                    <Field label={p.sellerName} hint={p.sellerDefault} optional={t.common.optional}>
                      <input id="ps-seller" name="seller_name" maxLength={120} defaultValue={settings.seller_name ?? ''} placeholder={COMPANY.legalName[locale]} disabled={!canManage} className="ui-input" />
                    </Field>
                    <Field label={p.sellerTaxId} optional={t.common.optional}>
                      <input id="ps-taxid" name="seller_tax_id" dir="ltr" maxLength={40} defaultValue={settings.seller_tax_id ?? ''} placeholder={COMPANY.rne} disabled={!canManage} className="ui-input" />
                    </Field>
                    <div className="sm:col-span-2">
                      <Field label={p.sellerAddress} optional={t.common.optional}>
                        <input id="ps-address" name="seller_address" maxLength={200} defaultValue={settings.seller_address ?? ''} placeholder={COMPANY.address[locale]} disabled={!canManage} className="ui-input" />
                      </Field>
                    </div>
                    {canManage && (
                      <div className="sm:col-span-2">
                        <button type="submit" className={btnPrimary}>
                          {t.common.save}
                        </button>
                      </div>
                    )}
                  </form>
                </Card>
              </div>
            )}
            {panel === 'new' && (
              <div id="nouveau-pack">
                <Card title={p.newPackTitle} hint={p.newPackHint}>
                  <form action={createPackAction} className="grid gap-3 sm:grid-cols-2">
                    <input type="hidden" name="locale" value={locale} />
                    <Field label={t.categories.nameAr}>
                      <input id="np-ar" name="name_ar" required minLength={2} maxLength={60} className="ui-input" />
                    </Field>
                    <Field label={t.categories.nameFr}>
                      <input id="np-fr" name="name_fr" dir="ltr" required minLength={2} maxLength={60} className="ui-input" />
                    </Field>
                    <Field label={p.monthlyPrice}>
                      <input id="np-price" name="monthly_price" inputMode="decimal" dir="ltr" required className="ui-input" />
                    </Field>
                    <Field label={s.annualPrice} optional={t.common.optional}>
                      <input id="np-annual" name="annual_price" inputMode="decimal" dir="ltr" className="ui-input" />
                    </Field>
                    <Field label={p.maxPhotos}>
                      <input id="np-photos" name="max_photos" inputMode="numeric" dir="ltr" required className="ui-input" />
                    </Field>
                    <Field label={p.maxArticles}>
                      <input id="np-articles" name="max_articles" inputMode="numeric" dir="ltr" required className="ui-input" />
                    </Field>
                    <Field label={p.packAudienceLabel}>
                      <select id="np-audience" name="audience" defaultValue="supplier" className="ui-input">
                        {PACK_AUDIENCE_GROUPS.map((g) => (
                          <option key={g} value={g}>
                            {p.packAudienceGroups[g]}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label={p.serviceAr} optional={t.common.optional}>
                      <input id="np-service-ar" name="service_ar" maxLength={400} className="ui-input" />
                    </Field>
                    <div className="flex flex-wrap gap-x-5 gap-y-2 sm:col-span-2">
                      {(
                        [
                          ['price_on_request', p.priceOnRequest, false],
                          ['sells_monthly', s.sellsMonthly, true],
                          ['sells_annual', s.sellsAnnual, true],
                          // تليفون الشريك يبان في الباكات الكلّ (صاحب المشروع، 21/11/2026: «خليه للباكيت الكل»)
                          ['shows_phone', p.showsPhone, true],
                          ['featured', p.isFeatured, false],
                          ['has_banner', p.bBanner, true],
                          ['is_active', t.common.active, true],
                        ] as const
                      ).map(([name, label, on]) => (
                        <label key={name} className="flex items-center gap-2 text-sm text-ink">
                          <input id={`np-${name}`} type="checkbox" name={name} defaultChecked={on} className="accent-brand" />
                          {label}
                        </label>
                      ))}
                    </div>
                    <div className="sm:col-span-2">
                      <button type="submit" className={btnPrimary}>
                        {p.addPack}
                      </button>
                    </div>
                  </form>
                </Card>
              </div>
            )}
            {panel === 'none' && (
              <div id="pack-pick" className="hidden min-h-72 place-items-center rounded-xl border border-dashed border-line-strong bg-surface p-8 text-center @4xl:grid">
                <p className="max-w-sm text-sm leading-7 text-muted">{pp.pick}</p>
              </div>
            )}
            </div>
          </section>
        </div>
        </Fit>

        {office && (
        <details id="emails" className="ak-fold scroll-mt-4">
          <summary>
            {p.emTitle} (<span className="num">{outbox.length}</span>)
          </summary>
          <div>
            <p className="mb-2 text-xs leading-5 text-muted">{p.emHint}</p>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <Banner tone={mailState === 'ready' ? 'ok' : 'warn'}>{mailState === 'ready' ? p.emReady : mailState === 'off' ? p.emOff : p.emNotConfigured}</Banner>
                {mailConfig && (
                  <p id="email-from" className="mt-1.5 text-xs text-muted">
                    {p.emFrom}: <span className="num font-semibold text-ink-soft">{ltr(mailConfig.from.email)}</span>
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {/* الإيميلات عندها شاشتها: كلّ دور وإيميلو، وتجربة لأيّ عنوان (21/11/2026) */}
                {session.permissions.has('users.manage') && (
                  <Link href={`/${locale}/admin/emails`} className={`${btnGhost} ${btnSmall}`}>
                    {t.mailbox.title}
                  </Link>
                )}
                {canEmail && (
                  <form action={sendTestEmailAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                      {p.emTest}
                    </button>
                  </form>
                )}
              </div>
            </div>
            {outbox.length === 0 ? (
              <Empty>{p.emEmpty}</Empty>
            ) : (
              <div className="table-wrap">
                <table id="email-outbox">
                  <thead>
                    <tr>
                      <th className="ui-th">{t.common.date}</th>
                      <th className="ui-th">{p.emTo}</th>
                      <th className="ui-th">{p.designation}</th>
                      <th className="ui-th">{t.common.status}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {outbox.map((m) => (
                      <tr key={m.id}>
                        <td className={`${tdCls} num text-xs`}>{formatDate(m.created_at)}</td>
                        <td className="ui-td">
                          {m.company_name ?? '—'}
                          <span className="num block text-xs text-muted">{ltr(m.to_email)}</span>
                        </td>
                        <td className="ui-td">
                          {emKinds[m.kind] ?? m.kind}
                          <span className="block text-xs text-muted">{m.subject}</span>
                        </td>
                        <td className="ui-td">
                          <Pill tone={mailTone[m.status as keyof typeof mailTone] ?? 'gray'}>{emStatus[m.status] ?? m.status}</Pill>
                          {m.status !== 'sent' && m.error && <span className="mt-0.5 block text-xs text-muted">{emReasons[m.error] ?? m.error}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </details>
        )}

      </div>
    </>
  )
}
