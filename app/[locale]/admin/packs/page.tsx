import Link from 'next/link'
import { COMPANY } from '@/lib/company'
import { Banner, Card, Empty, Field, Flash, PageHeader, Pill, btnGhost, btnPrimary, btnSmall, inputCls, tdCls, thCls } from '@/components/ui'
import { addPartnerFollowupAction, createPackAction, decideBannerSloganAction, savePackAction, savePackSettingsAction, sendPartnerReminderAction, sendTestEmailAction } from '@/lib/actions/partners'
import { emailReady, getLastEmails, getOutbox } from '@/lib/emails'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { todayIso } from '@/lib/form'
import { getDict, nameOf, toLocale, type Dict } from '@/lib/i18n'
import { getInvoices, getLaunchOffer, getPackFollowup, getPackSettings, getPacks, getPendingSlogans, type FollowupRow } from '@/lib/partner-queries'
import { FOLLOWUP_KINDS, INVOICE_STATUSES, TRADES, daysBetween, isTrade, launchOpen, phoneLabel, type Pack } from '@/lib/partners'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).partners.adminTitle }
}

const decimal = (n: number) => String(n).replace('.', ',')

/** المهن التي يُعرض لها الباك: بلا اختيار = الكلّ */
function TradePicker({ id, picked, disabled, t }: { id: string; picked: readonly string[] | null; disabled: boolean; t: Dict }) {
  const p = t.partners
  return (
    <details className="rounded-lg border border-line px-3 py-2 text-sm">
      <summary className="cursor-pointer font-medium text-ink">
        {p.packTrades}
        <span className="ms-2 text-xs font-normal text-muted">{picked ? picked.map((x) => (isTrade(x) ? p.trades[x] : x)).join(' · ') : p.allTrades}</span>
      </summary>
      <p className="mt-2 text-xs text-muted">{p.packTradesHint}</p>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
        {TRADES.map((x) => (
          <label key={x} className="flex items-center gap-1.5 text-sm text-ink">
            <input id={`${id}-${x}`} type="checkbox" name="trades" value={x} defaultChecked={picked?.includes(x) ?? false} disabled={disabled} className="accent-brand" />
            {p.trades[x]}
          </label>
        ))}
      </div>
    </details>
  )
}

/**
 * الباكات والفواتير — «3 مستويات … من 59 حتّى لـ200 دينار كلّ شهر» و«أوّل 100 شركة عندهم أوفر»
 * (صاحب المشروع، 18/11/2026)، ثمّ «نزيدو نجتهدو أكثر في لي باك باش ما نضيّعو حدّ» (19/11/2026):
 * المتابعة في أوّل الصفحة، المستوى المجّاني، باكٌ لمهنة، مستوى جديد، وتخفيض الاشتراك السنوي.
 * كلّ ثمن وكلّ حدّ يُكتب هنا، لا في البرنامج.
 */
export default async function PacksAdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string; statut?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'suppliers.read')
  const canManage = session.permissions.has('suppliers.manage')
  const p = t.partners
  const status = (INVOICE_STATUSES as readonly string[]).includes(sp.statut ?? '') ? sp.statut : undefined

  const [packs, settings, offer, invoices] = await Promise.all([getPacks(false), getPackSettings(), getLaunchOffer(), getInvoices({ status })])
  const [followup, outbox, lastEmails, slogans] = await Promise.all([getPackFollowup(settings.renewal_notice_days), getOutbox({ limit: 30 }), getLastEmails(), getPendingSlogans()])
  // الإيميل: مهيّأ (مفتاح المزوّد في البيئة)؟ ومشغَّل من الإعدادات؟
  const mailConfig = emailReady()
  const mailState = !settings.emails_enabled ? 'off' : mailConfig ? 'ready' : 'missing'
  const emKinds = p.emKinds as Record<string, string>
  const emStatus = p.emStatus as Record<string, string>
  const emReasons = p.emReasons as Record<string, string>
  const mailTone = { queued: 'amber', sent: 'green', failed: 'red', skipped: 'gray' } as const
  const packName = (code: string | null) => (code ? nameOf(locale, packs.find((x) => x.code === code)) || code : '')
  const tone = { issued: 'amber', paid: 'green', cancelled: 'red' } as const
  const today = todayIso()
  const since = (iso: string | null) => {
    const days = iso ? daysBetween(iso.slice(0, 10), today) : 0
    return days <= 0 ? (
      p.fuToday
    ) : (
      <>
        {p.fuSince}: <span className="num font-bold">{formatQuantity(days)}</span>
      </>
    )
  }
  const detail = (r: FollowupRow) => {
    if (r.kind === 'requested')
      return (
        <>
          {p.wantsPack} «{packName(r.requested_pack)}» · {since(r.pack_requested_at)}
        </>
      )
    if (r.kind === 'ending')
      return (
        <>
          {packName(r.pack_code)} · {p.fuEndsOn} <span className="num">{formatDate(r.date)}</span> · {p.renewDaysLeft}: <span className="num font-bold">{formatQuantity(r.date ? Math.max(0, daysBetween(today, r.date)) : 0)}</span>
        </>
      )
    if (r.kind === 'ended')
      return (
        <>
          {p.fuEndedOn} <span className="num">{formatDate(r.date)}</span>
        </>
      )
    return since(r.created_at)
  }
  const kindTone = { requested: 'gold', ending: 'amber', pending: 'blue', ended: 'red', never: 'gray' } as const

  const packForm = (pack: Pack) => (
    <form key={pack.code} action={savePackAction} className={`grid content-start gap-3 rounded-xl border bg-surface p-4 ${pack.is_free ? 'border-ok' : 'border-line'}`}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="code" value={pack.code} />
      <h2 className="display flex flex-wrap items-center gap-2 text-base font-bold text-brand">
        {nameOf(locale, pack)}
        {pack.is_free && <Pill tone="green">{p.freeTag}</Pill>}
        {!pack.is_active && <Pill tone="gray">{t.common.inactive}</Pill>}
      </h2>
      {pack.is_free && <p className="text-xs leading-6 text-ink-soft">{p.freeLevelHint}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t.categories.nameAr}>
          <input id={`pk-ar-${pack.code}`} name="name_ar" required defaultValue={pack.name_ar} disabled={!canManage} className={inputCls} />
        </Field>
        <Field label={t.categories.nameFr}>
          <input id={`pk-fr-${pack.code}`} name="name_fr" dir="ltr" required defaultValue={pack.name_fr} disabled={!canManage} className={inputCls} />
        </Field>
      </div>
      {pack.is_free ? (
        <input type="hidden" name="monthly_price" value="0" />
      ) : (
        <Field label={p.monthlyPrice}>
          <input id={`pk-price-${pack.code}`} name="monthly_price" inputMode="decimal" dir="ltr" required defaultValue={decimal(pack.monthly_price)} disabled={!canManage} className={inputCls} />
        </Field>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={p.maxPhotos}>
          <input id={`pk-photos-${pack.code}`} name="max_photos" inputMode="numeric" dir="ltr" required defaultValue={pack.max_photos} disabled={!canManage} className={inputCls} />
        </Field>
        <Field label={p.maxArticles} hint={p.unlimitedHint}>
          <input id={`pk-articles-${pack.code}`} name="max_articles" inputMode="numeric" dir="ltr" required defaultValue={pack.max_articles} disabled={!canManage} className={inputCls} />
        </Field>
      </div>
      {(
        [
          ['shows_phone', p.showsPhone, pack.shows_phone],
          ['featured', p.isFeatured, pack.featured],
          ...(pack.is_free ? [] : ([['has_banner', p.bBanner, pack.has_banner]] as const)),
          ['is_active', t.common.active, pack.is_active],
        ] as const
      ).map(([name, label, on]) => (
        <label key={name} className="flex items-center gap-2 text-sm text-ink">
          <input id={`pk-${name}-${pack.code}`} type="checkbox" name={name} defaultChecked={on} disabled={!canManage} className="accent-brand" />
          {label}
        </label>
      ))}
      <TradePicker id={`pk-trade-${pack.code}`} picked={pack.trades} disabled={!canManage} t={t} />
      {canManage && (
        <button type="submit" className={btnPrimary}>
          {t.common.save}
        </button>
      )}
    </form>
  )

  return (
    <>
      <PageHeader
        title={p.adminTitle}
        lede={p.adminLede}
        action={
          <Link href={`/${locale}/packs`} className={btnGhost}>
            {p.packsTitle}
          </Link>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <div id="suivi" className="scroll-mt-4">
          <Card title={p.fuTitle} hint={p.fuHint}>
            {followup.length === 0 ? (
              <Empty>{p.fuEmpty}</Empty>
            ) : (
              <>
                <div className="mb-4 flex flex-wrap gap-2">
                  {FOLLOWUP_KINDS.map((kind) => {
                    const count = followup.filter((r) => r.kind === kind).length
                    return count === 0 ? null : (
                      <a key={kind} href={`#suivi-${kind}`} className={`${btnGhost} ${btnSmall}`}>
                        {p.fuKinds[kind]} <span className="num ms-1.5 font-bold">{formatQuantity(count)}</span>
                      </a>
                    )
                  })}
                </div>
                {FOLLOWUP_KINDS.map((kind) => {
                  const rows = followup.filter((r) => r.kind === kind)
                  if (rows.length === 0) return null
                  return (
                    <section key={kind} id={`suivi-${kind}`} className="mb-5 scroll-mt-4 last:mb-0">
                      <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-ink">
                        <Pill tone={kindTone[kind]}>{p.fuKinds[kind]}</Pill>
                        <span className="num text-xs text-muted">{formatQuantity(rows.length)}</span>
                      </h3>
                      {/* حسب عرض الصفحة لا عرض الشاشة: القائمة تتكبّر وتتصغّر (21/11/2026) */}
                      <ul id={kind === 'requested' ? 'pack-requests' : undefined} className="@container grid gap-2">
                        {rows.map((r) => (
                          <li key={r.id} className="grid gap-2 rounded-lg border border-line p-3 text-sm @2xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] @2xl:items-center">
                            <div className="min-w-0">
                              <p>
                                <Link href={`/${locale}/admin/fournisseurs/${r.id}#pack`} className="font-semibold text-brand underline-offset-4 hover:underline">
                                  {r.company_name}
                                </Link>{' '}
                                <span className="num text-xs text-muted">{ltr(r.ref)}</span>
                                <span className="ms-2 text-xs text-ink-soft">{isTrade(r.trade) ? p.trades[r.trade] : r.trade}</span>
                                {r.phone && (
                                  <a href={`tel:${r.phone}`} className="num ms-2 text-xs font-semibold text-brand underline underline-offset-4">
                                    {ltr(phoneLabel(r.phone))}
                                  </a>
                                )}
                              </p>
                              <p className="mt-0.5 text-ink-soft">{detail(r)}</p>
                              <p className="mt-0.5 text-xs text-muted">
                                {r.lastNote ? (
                                  <>
                                    {p.fuLast}: <span className="num">{formatDate(r.lastNote.created_at)}</span> — <span className="text-ink-soft">{r.lastNote.note}</span>
                                  </>
                                ) : (
                                  p.fuNone
                                )}
                              </p>
                              {lastEmails.get(r.id) && (
                                <p className="mt-0.5 text-xs text-muted">
                                  {p.emLast}: <span className="num">{formatDate(lastEmails.get(r.id)!.created_at)}</span> — {emKinds[lastEmails.get(r.id)!.kind] ?? lastEmails.get(r.id)!.kind} ·{' '}
                                  {emStatus[lastEmails.get(r.id)!.status] ?? lastEmails.get(r.id)!.status}
                                </p>
                              )}
                            </div>
                            {canManage && (
                              <div className="grid gap-1.5">
                                <form action={addPartnerFollowupAction} className="flex items-center gap-1.5">
                                  <input type="hidden" name="locale" value={locale} />
                                  <input type="hidden" name="supplier_id" value={r.id} />
                                  <input type="hidden" name="from" value="packs" />
                                  <input name="note" required minLength={2} maxLength={500} aria-label={p.fuNote} placeholder={p.fuNote} className={`${inputCls} min-w-0 flex-1`} />
                                  <button type="submit" className={`${btnPrimary} ${btnSmall} shrink-0`}>
                                    {p.fuSave}
                                  </button>
                                </form>
                                {/* الميل مع الهاتف: لمن سجّل وما أخذ باكاً، لمن انتهى، ولمن يقرب من نهايته */}
                                {(r.kind === 'never' || r.kind === 'ended' || r.kind === 'ending') && (
                                  <form action={sendPartnerReminderAction}>
                                    <input type="hidden" name="locale" value={locale} />
                                    <input type="hidden" name="supplier_id" value={r.id} />
                                    <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                                      {p.emSend}
                                    </button>
                                  </form>
                                )}
                              </div>
                            )}
                          </li>
                        ))}
                      </ul>
                    </section>
                  )
                })}
              </>
            )}
          </Card>
        </div>

        {/* جمل البانيير الإشهاري: لا تظهر في الشريط قبل مصادقة الفريق */}
        {slogans.length > 0 && (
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
                    {canManage && (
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

        <div id="pack-levels" className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
          {packs.map(packForm)}
        </div>

        {canManage && (
          <details id="nouveau-pack" className="scroll-mt-4 rounded-xl border border-dashed border-line-strong bg-surface p-4">
            <summary className="display cursor-pointer text-base font-bold text-brand">{p.newPackTitle}</summary>
            <p className="mt-1 text-xs leading-6 text-muted">{p.newPackHint}</p>
            <form action={createPackAction} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <input type="hidden" name="locale" value={locale} />
              <Field label={t.categories.nameAr}>
                <input id="np-ar" name="name_ar" required minLength={2} maxLength={60} className={inputCls} />
              </Field>
              <Field label={t.categories.nameFr}>
                <input id="np-fr" name="name_fr" dir="ltr" required minLength={2} maxLength={60} className={inputCls} />
              </Field>
              <Field label={p.monthlyPrice}>
                <input id="np-price" name="monthly_price" inputMode="decimal" dir="ltr" required className={inputCls} />
              </Field>
              <Field label={p.maxPhotos}>
                <input id="np-photos" name="max_photos" inputMode="numeric" dir="ltr" required className={inputCls} />
              </Field>
              <Field label={p.maxArticles}>
                <input id="np-articles" name="max_articles" inputMode="numeric" dir="ltr" required className={inputCls} />
              </Field>
              <div className="flex flex-wrap gap-x-5 gap-y-2 sm:col-span-2 lg:col-span-5">
                {(
                  [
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
              <div className="sm:col-span-2 lg:col-span-5">
                <TradePicker id="np-trade" picked={null} disabled={false} t={t} />
              </div>
              <div className="sm:col-span-2 lg:col-span-5">
                <button type="submit" className={btnPrimary}>
                  {p.addPack}
                </button>
              </div>
            </form>
          </details>
        )}

        <Card title={p.settingsTitle} hint={p.launchHint}>
          <div className="mb-4">
            <Banner tone={launchOpen(offer) ? 'ok' : 'info'}>
              {p.launchUsed}: <span className="num font-bold">{formatQuantity(offer.used)}</span> / <span className="num">{formatQuantity(offer.slots)}</span>
            </Banner>
          </div>
          <form action={savePackSettingsAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input type="hidden" name="locale" value={locale} />
            <Field label={p.launchSlots}>
              <input id="ps-slots" name="launch_slots" inputMode="numeric" dir="ltr" required defaultValue={settings.launch_slots} disabled={!canManage} className={inputCls} />
            </Field>
            <Field label={p.launchDiscount}>
              <input id="ps-discount" name="launch_discount_rate" inputMode="decimal" dir="ltr" required defaultValue={decimal(settings.launch_discount_rate)} disabled={!canManage} className={inputCls} />
            </Field>
            <Field label={p.launchDuration}>
              <input id="ps-months" name="launch_months" inputMode="numeric" dir="ltr" required defaultValue={settings.launch_months} disabled={!canManage} className={inputCls} />
            </Field>
            <Field label={p.vatRate}>
              <input id="ps-vat" name="vat_rate" inputMode="decimal" dir="ltr" required defaultValue={decimal(settings.vat_rate)} disabled={!canManage} className={inputCls} />
            </Field>
            <Field label={p.annualDiscount}>
              <input id="ps-annual" name="annual_discount_rate" inputMode="decimal" dir="ltr" required defaultValue={decimal(settings.annual_discount_rate)} disabled={!canManage} className={inputCls} />
            </Field>
            <Field label={p.noticeDays}>
              <input id="ps-notice" name="renewal_notice_days" inputMode="numeric" dir="ltr" required defaultValue={settings.renewal_notice_days} disabled={!canManage} className={inputCls} />
            </Field>
            <p className="self-end text-xs leading-6 text-muted sm:col-span-2">{p.annualHint}</p>
            <Field label={p.emTeam} hint={p.emTeamHint} optional={t.common.optional}>
              <input id="ps-team-email" name="team_email" type="email" dir="ltr" maxLength={200} defaultValue={settings.team_email ?? ''} disabled={!canManage} className={inputCls} />
            </Field>
            <label className="flex items-center gap-2 self-end pb-2 text-sm text-ink">
              <input id="ps-emails" type="checkbox" name="emails_enabled" defaultChecked={settings.emails_enabled} disabled={!canManage} className="accent-brand" />
              {p.emEnabled}
            </label>
            <Field label={p.sellerName} hint={p.sellerDefault} optional={t.common.optional}>
              <input id="ps-seller" name="seller_name" maxLength={120} defaultValue={settings.seller_name ?? ''} placeholder={COMPANY.legalName[locale]} disabled={!canManage} className={inputCls} />
            </Field>
            <Field label={p.sellerTaxId} optional={t.common.optional}>
              <input id="ps-taxid" name="seller_tax_id" dir="ltr" maxLength={40} defaultValue={settings.seller_tax_id ?? ''} placeholder={COMPANY.rne} disabled={!canManage} className={inputCls} />
            </Field>
            <div className="sm:col-span-2">
              <Field label={p.sellerAddress} optional={t.common.optional}>
                <input id="ps-address" name="seller_address" maxLength={200} defaultValue={settings.seller_address ?? ''} placeholder={COMPANY.address[locale]} disabled={!canManage} className={inputCls} />
              </Field>
            </div>
            {canManage && (
              <div className="sm:col-span-2 lg:col-span-4">
                <button type="submit" className={btnPrimary}>
                  {t.common.save}
                </button>
              </div>
            )}
          </form>
        </Card>

        <div id="emails" className="scroll-mt-4">
          <Card title={p.emTitle} hint={p.emHint}>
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
                {canManage && (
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
                      <th className={thCls}>{t.common.date}</th>
                      <th className={thCls}>{p.emTo}</th>
                      <th className={thCls}>{p.designation}</th>
                      <th className={thCls}>{t.common.status}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {outbox.map((m) => (
                      <tr key={m.id}>
                        <td className={`${tdCls} num text-xs`}>{formatDate(m.created_at)}</td>
                        <td className={tdCls}>
                          {m.company_name ?? '—'}
                          <span className="num block text-xs text-muted">{ltr(m.to_email)}</span>
                        </td>
                        <td className={tdCls}>
                          {emKinds[m.kind] ?? m.kind}
                          <span className="block text-xs text-muted">{m.subject}</span>
                        </td>
                        <td className={tdCls}>
                          <Pill tone={mailTone[m.status as keyof typeof mailTone] ?? 'gray'}>{emStatus[m.status] ?? m.status}</Pill>
                          {m.status !== 'sent' && m.error && <span className="mt-0.5 block text-xs text-muted">{emReasons[m.error] ?? m.error}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        <Card title={p.invoices}>
          <div className="mb-3 flex flex-wrap gap-2">
            <Link href={`/${locale}/admin/packs`} className={`${btnGhost} ${btnSmall}`}>
              {t.estimates.anyStatus}
            </Link>
            {INVOICE_STATUSES.map((s) => (
              <Link key={s} href={`/${locale}/admin/packs?statut=${s}`} className={`${s === status ? btnPrimary : btnGhost} ${btnSmall}`}>
                {p.statuses[s]}
              </Link>
            ))}
          </div>
          {invoices.length === 0 ? (
            <Empty>{p.noInvoices}</Empty>
          ) : (
            <div className="table-wrap">
              <table id="pack-invoices">
                <thead>
                  <tr>
                    <th className={thCls}>{p.invoice}</th>
                    <th className={thCls}>{p.client}</th>
                    <th className={thCls}>{p.pack}</th>
                    <th className={thCls}>{p.totalHT}</th>
                    <th className={thCls}>{p.totalTTC}</th>
                    <th className={thCls}>{t.common.status}</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((i) => (
                    <tr key={i.id}>
                      <td className={tdCls}>
                        <Link href={`/${locale}/admin/packs/factures/${i.id}`} className="num font-semibold text-brand underline-offset-4 hover:underline">
                          {ltr(i.ref)}
                        </Link>
                        <span className="block text-xs text-muted">{formatDate(i.issued_on)}</span>
                      </td>
                      <td className={tdCls}>{i.suppliers?.company_name ?? '—'}</td>
                      <td className={tdCls}>
                        {locale === 'ar' ? i.pack_name_ar : i.pack_name_fr}
                        <span className="num block text-xs text-muted">
                          {formatQuantity(i.months)} {p.monthsUnit}
                        </span>
                      </td>
                      <td className={`${tdCls} num`}>{formatMoney(i.amount_ht, locale)}</td>
                      <td className={`${tdCls} num font-semibold`}>{formatMoney(i.amount_ttc, locale)}</td>
                      <td className={tdCls}>
                        <Pill tone={tone[i.status]}>{p.statuses[i.status]}</Pill>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  )
}
