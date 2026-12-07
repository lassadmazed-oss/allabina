import Link from 'next/link'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import AmountWords from '@/components/AmountWords'
import CopyText from '@/components/CopyText'
import { NextBanner, StepBar, Tag } from '@/components/EspAdminParts'
import ProspectDirectoryCard from '@/components/ProspectDirectoryCard'
import { Card, Empty, Field, Flash, PageHeader, Pill, btnDanger, btnGhost, btnGold, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { addProspectBranchAction, addProspectContactAction, inviteProspectAction, linkProspectPartnerAction, removeProspectBranchAction, saveProspectCardAction, setProspectStageAction } from '@/lib/actions/prospects'
import { BRANCHES_MAX, BRANCH_ADDRESS_MAX, BRANCH_LABEL_MAX } from '@/lib/partner-profile'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { DECK_SLIDES, deckFor, deckHref, deckPdf, pitchMessage, pitchSteps } from '@/lib/esp-admin'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { fill } from '@/lib/lbina-text'
import { getPackSettings, getPacks } from '@/lib/partner-queries'
import { offeredPackOf } from '@/lib/esp-admin-queries'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { TRADES, isTrade, phoneLabel } from '@/lib/partners'
import { getDuplicateCandidates, getLinkedPartner, getPartnerQuoteRequests, getProspectBranches, getProspectByRef, getProspectContacts, getProspectOwners } from '@/lib/prospect-queries'
import {
  CONTACT_KINDS,
  CONTACT_OUTCOMES,
  ENDINGS,
  MAX_ATTEMPTS,
  PIPELINE,
  PROSPECT_EXTRA_TRADES,
  PROSPECT_LIMITS,
  STAGE_TONE,
  activationOf,
  canInvite,
  contactSegments,
  findDuplicates,
  isActivated,
  isOverdue,
  isProspectExtraTrade,
  isProspectStatus,
  prospectGroup,
  prospectHasBranches,
  whatsappNumber,
} from '@/lib/prospects'
import { getPartnerActivity, getProjectsForMissions } from '@/lib/mission-queries'
import { createRequestAction } from '@/lib/actions/purchases'
import { partnerSpaceOf } from '@/lib/partners'
import { getReferrer } from '@/lib/opening-queries'
import { activeReason } from '@/lib/missions'
import { getGovernorates } from '@/lib/queries'
import { getProspectDirectory } from '@/lib/hasiba-data'
import { tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string; ref: string }> }) {
  const { locale, ref } = await params
  return { title: `${getDict(toLocale(locale)).prospects.card.title} · ${ref}` }
}

/**
 * بطاقة الشريك (خطّة الشركاء، 25/11/2026): «اسم الشركة أو المكتب، جهة الاتصال المهنية، الولاية والتغطية، الأصناف
 * أو الاختصاصات، المصدر، المسؤول، آخر تواصل، والخطوة الجاية بتاريخ». تحتها المرحلة، سجلّ الاتصال، والتفعيل.
 * للفريق وحده.
 */
export default async function ProspectCardPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; ref: string }>
  searchParams: Promise<{ ok?: string; err?: string; offre?: string }>
}) {
  const { locale: raw, ref } = await params
  const locale = toLocale(raw)
  const sp = await searchParams
  const t = getDict(locale)
  const p = t.prospects
  const session = await requireStaff(locale, 'suppliers.read')
  const canManage = session.permissions.has('suppliers.followup')
  // السرعة (25/11/2026): اللي ما يلزموش الشريك المحتمل يبدا معاه، والباقي كيف يوصل — كانت ثلاث رحلات متتابعة
  const prospectRead = getProspectByRef(decodeURIComponent(ref))
  const partnerRead = prospectRead.then((p) => (p?.supplier_id ? getLinkedPartner(p.supplier_id) : null))
  // طلبات الأسعار (الدفعة السادسة): لمن يشوف الشراءات، ومشاريع «اطلب منو سعر» لمن يحلّ مطلب شراء
  const canSeeQuotes = session.permissions.has('purchases.read')
  const canAskQuote = session.permissions.has('purchases.request')
  const [prospect, owners, governorates, candidates, contacts, partner, activity, referrer, quoteRequests, quoteProjects, branches, directory, packs, packSettings, offeredCode] = await Promise.all([
    prospectRead,
    getProspectOwners(),
    getGovernorates(),
    getDuplicateCandidates(),
    prospectRead.then((p) => (p ? getProspectContacts(p.id) : [])),
    partnerRead,
    // «نفرّقو بين شريك مفعّل وشريك نشط» (الدفعة الثالثة): جاوب على طلب سعر، ولّا تعامل مع مهمة فعلية
    partnerRead.then(async (x) => (x ? (await getPartnerActivity([x.id])).get(x.id) : undefined)),
    // الإحالة (الدفعة الرابعة): الشريك اللي عرّفنا بالجهة
    prospectRead.then((p) => (p?.referred_by ? getReferrer(p.referred_by) : null)),
    partnerRead.then((x) => (x && canSeeQuotes && partnerSpaceOf(x.trade) === 'supplier' ? getPartnerQuoteRequests(x.id) : [])),
    canAskQuote ? getProjectsForMissions() : Promise.resolve([]),
    // «عندك شي مقرّ آخر؟» (04/12/2026)
    prospectRead.then((p) => (p ? getProspectBranches(p.id) : [])),
    // «دليل الشركات» (05/12/2026)
    prospectRead.then((p) => (p ? getProspectDirectory(p.id) : null)),
    // «عرض الباك» (A2، 07/12/2026): الأسوام الحقيقية من القاعدة
    getPacks(true),
    getPackSettings(),
    prospectRead.then((p) => (p ? offeredPackOf(p.id) : null)),
  ])
  if (!prospect) notFound()
  const today = tunisToday()
  const stage = isProspectStatus(prospect.status) ? prospect.status : 'new'
  const items = partner ? activationOf(partner) : []
  const activated = isActivated(items)
  const reason = partner && activity ? activeReason(partner.trade, activity) : null
  const isArchitect = partner?.trade === 'architecte' || partner?.trade === 'architecteinterieur'
  const duplicates = findDuplicates({ name: prospect.company_name, phone: prospect.phone, email: prospect.email }, candidates, prospect.id).filter(
    (d) => d.id !== prospect.supplier_id
  )
  const owner = owners.find((o) => o.id === prospect.owner_id)
  const govName = (code: string | null) => governorates.find((g) => g.code === code) ?? null
  const tradeName = (code: string | null) => (code && isTrade(code) ? t.partners.trades[code] : code && isProspectExtraTrade(code) ? p.extraTrades[code] : p.noTrade)
  // محاولات بلا جواب من آخر مرّة جاوب فيها
  let attempts = 0
  for (const c of contacts) {
    if (c.kind === 'stage') continue
    if (c.outcome === 'reached') break
    if (c.outcome === 'no_answer') attempts++
  }
  const list = `/${locale}/admin/prospection`

  // نصّ المكالمة (كلامو في الخطّة): المزوّد والمعماري؛ المهندس المدني والطوبوغراف ما عندهمش فضاء
  const group = prospectGroup(prospect.trade)
  const script = group === 'societes' && prospect.trade !== 'banque' ? 'supplier' : group === 'architectes' || group === 'interieur' ? 'architect' : null
  // رابط الدعوة على نفس الموقع اللي الفريق خدّام عليه (allabina.site، ولّا الجهاز في التجربة)
  const h = await headers()
  const origin = `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('x-forwarded-host') ?? h.get('host') ?? 'www.allabina.site'}`
  const inviteLink = prospect.invite_token ? `${origin}/${locale}/fournisseur/inscription?invitation=${prospect.invite_token}` : null
  const inviteText = inviteLink ? p.invite.text.replace('{company}', prospect.company_name).replace('{link}', inviteLink) : ''
  const wa = whatsappNumber(prospect.phone)

  // ── A2 «استوديو التصميم»: شريط الخطوات الخمسة، والعرض بالباك المعروض وسومو من القاعدة ──
  const e = espAdmin(locale)
  const pt = e.pitch
  const card = `${list}/${encodeURIComponent(prospect.ref)}`
  const offered = packs.find((x) => x.code === offeredCode) ?? null
  const steps = pitchSteps({
    status: stage,
    offered_pack: offered?.code ?? null,
    reached: contacts.some((c) => c.outcome === 'reached'),
    invited: !!prospect.invited_at,
    linked: !!partner,
    activated,
  })
  const stepHref: Record<keyof typeof steps, string> = { stage: '#stage', pack: `${card}/pack`, contacts: '#contacts', invite: partner ? '#activation' : '#invite', activation: '#activation' }
  const deck = deckFor(prospect.trade)
  const deckUrl = `${origin}${deckHref(deck, locale)}`
  const packName = offered ? nameOf(locale, offered) : null
  const packPrice = offered && !offered.is_free && !offered.price_on_request ? formatMoney(offered.monthly_price, locale) : null
  const offeredLine = !offered
    ? pt.noPack
    : offered.price_on_request
      ? fill(pt.offeredOnRequest, { pack: packName ?? '' })
      : offered.is_free
        ? fill(pt.offeredFree, { pack: packName ?? '' })
        : fill(pt.offered, { pack: packName ?? '', price: packPrice ?? '' })
  const waPitch = pitchMessage(pt, { company: prospect.company_name, deck: deckUrl, pack: packName, price: packPrice, invite: inviteLink })
  const waHref = wa ? `https://wa.me/${wa}?text=${encodeURIComponent(waPitch)}` : null
  const annualRate = packSettings.annual_discount_rate
  const govLabel = govName(prospect.governorate_code)

  return (
    <>
      <PageHeader
        title={prospect.company_name}
        lede={`${ltr(prospect.ref)} · ${tradeName(prospect.trade)}`}
        action={
          <div className="flex flex-wrap gap-2">
            <Link href={list} className={btnGhost}>
              {p.title}
            </Link>
          </div>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      {/* ── A2 · شريط الخطوات: المرحلة ← عرض الباك ← الاتّصالات ← الدعوة ← التفعيل ── */}
      <StepBar
        id="prospect-steps"
        label={pt.stepsLabel}
        stateLabel={pt.stepState}
        steps={(Object.keys(steps) as (keyof typeof steps)[]).map((k) => ({ key: k, label: pt.steps[k], state: steps[k], href: stepHref[k] }))}
      />

      {sp.offre && (
        <p id="prospect-offer-saved" role="status" className="mb-3 rounded-[14px] border border-ok/30 bg-ok-soft px-4 py-2.5 text-sm font-semibold text-ok">
          {sp.offre === 'none' ? pt.packPage.cleared : pt.packPage.saved}
        </p>
      )}

      {/* ── العرض: الباك المعروض بسومو، وزرّ واحد يحلّ العرض ملء الشاشة + الـPDF + واتساب جاهز (رابط برك) ── */}
      <NextBanner
        id="prospect-pitch"
        title={
          <>
            <bdi>{prospect.company_name}</bdi>
            {govLabel && ` · ${nameOf(locale, govLabel)}`} <span className="num text-sm font-medium text-muted">({ltr(prospect.ref)})</span>
          </>
        }
        lead={
          <>
            <span id="prospect-offered">{offeredLine}</span>
            {offered && packPrice && <AmountWords amount={offered.monthly_price} locale={locale} className="block text-xs text-ink-soft" />}
          </>
        }
      >
        <a id="pitch-open" href={deckHref(deck, locale)} target="_blank" rel="noopener" className={`${btnGold} ${btnSmall}`}>
          {pt.openDeck}
        </a>
        {waHref ? (
          <a id="pitch-whatsapp" href={waHref} target="_blank" rel="noopener noreferrer" className={`${btnPrimary} ${btnSmall}`}>
            {pt.whatsapp}
          </a>
        ) : (
          <span className="self-center text-xs text-muted">{pt.whatsappNoPhone}</span>
        )}
        <a id="pitch-pdf" href={deckPdf(deck, locale)} download className={`${btnGhost} ${btnSmall}`}>
          {pt.pdf}
        </a>
        {canManage && (
          <Link id="pitch-pack" href={`${card}/pack`} className={`${btnGhost} ${btnSmall}`}>
            {offered ? pt.changePack : pt.choosePack}
          </Link>
        )}
      </NextBanner>

      <div id="pitch-cards" className="mb-4 grid gap-2.5 @2xl:grid-cols-3">
        <Link href={`${list}/presentation?ref=${encodeURIComponent(prospect.ref)}`} className="block rounded-[18px] border border-line bg-surface p-4 shadow-xs transition hover:border-ink">
          <strong className="display block text-ink">{pt.cards.deck}</strong>
          <span className="mt-1 mb-2 block text-xs leading-5 text-muted">{fill(pt.cards.deckBody, { s: DECK_SLIDES.fournisseurs, a: DECK_SLIDES.architectes, c: DECK_SLIDES.client })}</span>
          <Tag tone="gold">{pt.cards.deckBadge}</Tag>
        </Link>
        <Link href={`${card}/pack`} className="block rounded-[18px] border border-line bg-surface p-4 shadow-xs transition hover:border-ink">
          <strong className="display block text-ink">{pt.cards.packs}</strong>
          <span className="mt-1 mb-2 block text-xs leading-5 text-muted">{annualRate > 0 ? fill(pt.cards.packsBody, { rate: formatQuantity(annualRate) }) : pt.cards.packsBodyYear}</span>
          <Tag tone="ok">{pt.cards.packsBadge}</Tag>
        </Link>
        <a href={partner ? '#activation' : '#invite'} className="block rounded-[18px] border border-line bg-surface p-4 shadow-xs transition hover:border-ink">
          <strong className="display block text-ink">{pt.cards.invite}</strong>
          <span className="mt-1 mb-2 block text-xs leading-5 text-muted">{pt.cards.inviteBody}</span>
          <Tag tone={partner ? 'ok' : inviteLink ? 'gray' : 'warn'}>{partner ? pt.cards.inviteLinked : inviteLink ? pt.cards.inviteReady : pt.cards.inviteMake}</Tag>
        </a>
      </div>

      <div id="prospect-summary" className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Pill tone={STAGE_TONE[stage]}>{p.statuses[stage]}</Pill>
        <span className="text-muted">
          {p.stage.since} <span className="num">{formatDate(prospect.stage_changed_at)}</span>
        </span>
        <span className="text-muted">·</span>
        <span>
          {p.owner}: <strong>{owner?.full_name ?? p.noOwner}</strong>
        </span>
        <span className="text-muted">·</span>
        <span>
          {p.lastContact}: <strong className="num">{prospect.last_contact_at ? formatDate(prospect.last_contact_at) : p.never}</strong>
        </span>
        {prospect.next_step_on && (
          <>
            <span className="text-muted">·</span>
            <span className={isOverdue(prospect, today) ? 'font-semibold text-bad' : ''}>
              {p.nextStep}: {prospect.next_step ?? '—'} <span className="num">{formatDate(prospect.next_step_on)}</span>
            </span>
          </>
        )}
      </div>

      {referrer && (
        <p id="prospect-referrer" className="mb-4 rounded-lg border border-brand/20 bg-brand-soft px-4 py-2.5 text-sm text-brand">
          {p.referral.from}{' '}
          <Link href={`/${locale}/admin/fournisseurs/${referrer.id}`} className="font-semibold underline underline-offset-4">
            <bdi>{referrer.company_name}</bdi>
          </Link>{' '}
          <span className="num text-xs">{ltr(referrer.ref)}</span>
        </p>
      )}

      {duplicates.length > 0 && (
        <div id="prospect-duplicates" className="mb-4">
          <div role="status" className="rounded-lg border border-warn/25 bg-warn-soft px-4 py-2.5 text-sm font-medium text-warn">
            <p className="font-semibold">{p.duplicates.title}</p>
            <ul className="mt-1 grid gap-0.5 text-sm">
              {duplicates.map((d) => (
                <li key={d.id}>
                  {d.kind === 'prospect' ? (
                    <Link href={`${list}/${d.ref}`} className="underline underline-offset-4">
                      {d.name}
                    </Link>
                  ) : (
                    <Link href={`/${locale}/admin/fournisseurs/${d.id}`} className="underline underline-offset-4">
                      {d.name}
                    </Link>
                  )}{' '}
                  <span className="num text-xs">{ltr(d.ref)}</span> · {d.kind === 'prospect' ? p.duplicates.prospect : p.duplicates.partner}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2 lg:items-start">
        <div className="grid gap-5">
          {/* ── المرحلة والخطوة الجاية ── */}
          <section id="stage">
            <Card title={p.stage.title} hint={stage === 'active' || activated ? undefined : p.stage.activeHint}>
              {canManage ? (
                <form action={setProspectStageAction} className="grid gap-3 sm:grid-cols-2">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={prospect.id} />
                  <div className="sm:col-span-2">
                    <Field label={t.common.status}>
                      <select id="prospect-stage" name="status" defaultValue={stage} className="ui-input">
                        <optgroup label={p.pipelineLabel}>
                          {PIPELINE.map((s) => (
                            <option key={s} value={s}>
                              {p.statuses[s]}
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label={p.endingsLabel}>
                          {ENDINGS.map((s) => (
                            <option key={s} value={s}>
                              {p.statuses[s]}
                            </option>
                          ))}
                        </optgroup>
                      </select>
                    </Field>
                  </div>
                  <Field label={p.nextStep} optional={t.common.optional}>
                    <input name="next_step" maxLength={200} defaultValue={prospect.next_step ?? ''} className="ui-input" />
                  </Field>
                  <Field label={p.nextStepOn} optional={t.common.optional}>
                    <input name="next_step_on" type="date" dir="ltr" defaultValue={prospect.next_step_on ?? ''} className="ui-input" />
                  </Field>
                  <Field label={p.stage.postponedUntil} hint={p.statuses.postponed}>
                    <input name="postponed_until" type="date" dir="ltr" min={today} defaultValue={prospect.postponed_until ?? ''} className="ui-input" />
                  </Field>
                  <Field label={p.stage.refusalReason} hint={p.statuses.refused}>
                    <input name="refusal_reason" maxLength={300} defaultValue={prospect.refusal_reason ?? ''} className="ui-input" />
                  </Field>
                  <div className="sm:col-span-2">
                    <button type="submit" className={btnPrimary}>
                      {p.stage.save}
                    </button>
                  </div>
                </form>
              ) : (
                <p className="text-sm">
                  {prospect.next_step ?? p.noNextStep} {prospect.next_step_on && <span className="num">{formatDate(prospect.next_step_on)}</span>}
                </p>
              )}
              {stage === 'postponed' && prospect.postponed_until && (
                <p className="mt-2 text-sm text-ink-soft">
                  {p.stage.postponedUntil} <span className="num">{formatDate(prospect.postponed_until)}</span>
                </p>
              )}
              {stage === 'refused' && prospect.refusal_reason && <p className="mt-2 text-sm text-ink-soft">{prospect.refusal_reason}</p>}
            </Card>
          </section>

          {/* ── سجلّ الاتصال ── */}
          <section id="contacts">
            <Card title={p.contacts.title} hint={p.contacts.nextHint}>
              {attempts > 0 && (
                <p id="prospect-attempts" className={`mb-3 text-sm ${attempts >= MAX_ATTEMPTS ? 'font-semibold text-bad' : 'text-ink-soft'}`}>
                  <span className="num">{formatQuantity(attempts)}</span> {p.contacts.attempts}
                  {attempts >= MAX_ATTEMPTS && <> — {p.contacts.attemptsDone}</>}
                </p>
              )}
              {canManage && (
                <form action={addProspectContactAction} className="mb-4 grid gap-3 border-b border-line pb-4 sm:grid-cols-2">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={prospect.id} />
                  <Field label={p.contacts.kind}>
                    <select name="kind" defaultValue="call" className="ui-input">
                      {CONTACT_KINDS.map((k) => (
                        <option key={k} value={k}>
                          {p.contacts.kinds[k]}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <fieldset>
                    <legend className="mb-1 block text-xs font-semibold text-ink-soft">{p.contacts.outcome}</legend>
                    <div className="flex flex-wrap gap-3 pt-2 text-sm">
                      {CONTACT_OUTCOMES.map((o, i) => (
                        <label key={o} className="flex items-center gap-1.5">
                          <input type="radio" name="outcome" value={o} defaultChecked={i === 0} className="accent-brand" />
                          {p.contacts.outcomes[o]}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div className="sm:col-span-2">
                    <Field label={p.contacts.note} optional={t.common.optional}>
                      <input name="note" maxLength={500} className="ui-input" />
                    </Field>
                  </div>
                  <Field label={p.nextStep} optional={t.common.optional}>
                    <input name="next_step" maxLength={200} className="ui-input" />
                  </Field>
                  <Field label={p.nextStepOn} optional={t.common.optional}>
                    <input name="next_step_on" type="date" dir="ltr" min={today} className="ui-input" />
                  </Field>
                  <div className="sm:col-span-2">
                    <button type="submit" className={btnPrimary}>
                      {p.contacts.add}
                    </button>
                  </div>
                </form>
              )}
              {contacts.length === 0 ? (
                <Empty>{p.contacts.empty}</Empty>
              ) : (
                <ol id="prospect-contacts" className="grid gap-2 text-sm">
                  {contacts.map((c) => (
                    <li key={c.id} className="rounded-lg border border-line px-3 py-2">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <strong>{c.kind in p.contacts.kinds ? p.contacts.kinds[c.kind as keyof typeof p.contacts.kinds] : c.kind}</strong>
                        {c.kind === 'stage' && c.stage_to && isProspectStatus(c.stage_to) ? (
                          <>
                            {c.stage_from && isProspectStatus(c.stage_from) ? p.statuses[c.stage_from] : ''} ← <Pill tone={STAGE_TONE[c.stage_to]}>{p.statuses[c.stage_to]}</Pill>
                          </>
                        ) : (
                          c.outcome && <Pill tone={c.outcome === 'reached' ? 'green' : 'gray'}>{p.contacts.outcomes[c.outcome as 'reached' | 'no_answer']}</Pill>
                        )}
                        <span className="ms-auto text-xs text-muted">
                          <span className="num">{formatDate(c.created_at)}</span>
                          {c.author ? <> · {c.author}</> : c.kind === 'stage' && <> · {p.report.agents.signup}</>}
                        </span>
                      </p>
                      {c.note && <p className="mt-1 text-ink-soft">{c.note}</p>}
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </section>
        </div>

        <div className="grid gap-5">
          {/* ── نصّ المكالمة (الدفعة الثانية) ── */}
          {script && (
            <section id="script">
              <Card title={p.script.title} hint={p.script.flow}>
                <blockquote className="border-s-4 border-brand/30 ps-3 text-sm leading-relaxed text-ink" dir="auto">
                  «{script === 'supplier' ? p.script.supplier : p.script.architect}»
                </blockquote>
                <p className="mt-3 text-xs font-semibold text-ink-soft">{p.script.confirm}</p>
                <p className="mt-1 text-sm text-ink">{script === 'supplier' ? p.script.supplierChecks : p.script.architectChecks}</p>
                {script === 'architect' && <p className="mt-2 text-xs text-muted">{p.script.architectTerms}</p>}
                <p className="mt-2 text-xs font-semibold text-warn">{p.script.noPromise}</p>
              </Card>
            </section>
          )}

          {/* ── الدعوة للفضاء (الدفعة الثانية) ── */}
          {!partner && (
            <section id="invite">
              <Card title={p.invite.title} hint={p.invite.hint}>
                {!canInvite(prospect) ? (
                  <p className="text-sm text-ink-soft">{p.invite.closed}</p>
                ) : (
                  <>
                    {inviteLink && (
                      <div className="mb-3 grid gap-2">
                        {prospect.invited_at && (
                          <p className="text-xs text-muted">
                            {p.invite.preparedOn} <span className="num">{formatDate(prospect.invited_at)}</span>
                          </p>
                        )}
                        <p className="text-xs font-semibold text-ink-soft">{p.invite.link}</p>
                        <p id="invite-link" dir="ltr" className="break-all rounded-lg bg-surface-2 px-3 py-2 text-xs text-ink">
                          {inviteLink}
                        </p>
                        <p className="text-xs font-semibold text-ink-soft">{p.invite.message}</p>
                        <p id="invite-text" dir="auto" className="whitespace-pre-wrap rounded-lg bg-surface-2 px-3 py-2 text-sm text-ink">
                          {inviteText}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <CopyText text={inviteText} label={p.invite.copy} done={p.invite.copied} className={`${btnGhost} ${btnSmall}`} />
                          {wa ? (
                            <a id="invite-whatsapp" href={`https://wa.me/${wa}?text=${encodeURIComponent(inviteText)}`} target="_blank" rel="noopener noreferrer" className={`${btnGhost} ${btnSmall}`}>
                              {p.invite.whatsapp}
                            </a>
                          ) : (
                            <span className="text-xs text-muted">{p.invite.noPhone}</span>
                          )}
                          {prospect.email ? (
                            <a id="invite-email" href={`mailto:${prospect.email}?subject=${encodeURIComponent(p.invite.subject)}&body=${encodeURIComponent(inviteText)}`} className={`${btnGhost} ${btnSmall}`}>
                              {p.invite.email}
                            </a>
                          ) : (
                            <span className="text-xs text-muted">{p.invite.noEmail}</span>
                          )}
                        </div>
                      </div>
                    )}
                    {canManage && (
                      <form action={inviteProspectAction}>
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="id" value={prospect.id} />
                        <button id="invite-prepare" type="submit" className={inviteLink ? `${btnGhost} ${btnSmall}` : btnPrimary}>
                          {inviteLink ? p.invite.again : p.invite.prepare}
                        </button>
                      </form>
                    )}
                  </>
                )}
              </Card>
            </section>
          )}

          {/* ── التفعيل ── */}
          <section id="activation">
            <Card title={p.activation.title} hint={p.activation.hint}>
              {partner ? (
                <>
                  <p className="mb-3 text-sm">
                    <Link href={`/${locale}/admin/fournisseurs/${partner.id}`} className="font-semibold text-brand underline underline-offset-4">
                      {partner.company_name}
                    </Link>{' '}
                    <span className="num text-xs text-muted">{ltr(partner.ref)}</span>
                  </p>
                  <ul id="activation-items" className="grid gap-1.5 text-sm">
                    {items.map((i) => (
                      <li key={i.key} className="flex items-start gap-2" data-ok={i.ok ? 'yes' : 'no'}>
                        <span aria-hidden className={`mt-0.5 inline-grid size-5 shrink-0 place-items-center rounded-full text-xs font-bold ${i.ok ? 'bg-ok-soft text-ok' : 'bg-bad-soft text-bad'}`}>
                          {i.ok ? '✓' : '✗'}
                        </span>
                        <span>
                          {p.activation.items[i.key]}
                          {i.key === 'products' && (
                            <span className="ms-1 text-xs text-muted">
                              (<span className="num">{formatQuantity(partner.published_products)}</span> {p.activation.products})
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {activated && <p className="mt-3 text-sm font-semibold text-ok">{p.activation.done}</p>}
                  {reason ? (
                    <p id="partner-active" className="mt-2 text-sm font-semibold text-ok">
                      ✓ {p.activity.active}: {reason === 'quote' ? p.activity.quote : p.activity.mission}
                    </p>
                  ) : (
                    activated && <p id="partner-not-active" className="mt-2 text-sm text-warn">{p.activity.notYet}</p>
                  )}
                  {isArchitect && (
                    <p className="mt-3 flex flex-wrap gap-2">
                      {session.permissions.has('projects.missions') && partner.status === 'active' && (
                        <Link id="assign-mission" href={`/${locale}/admin/missions?architecte=${partner.id}#new-mission`} className={`${btnGhost} ${btnSmall}`}>
                          {p.activity.assign}
                        </Link>
                      )}
                      {session.permissions.has('projects.read') && (
                        <Link href={`/${locale}/admin/missions?architecte=${partner.id}`} className={`${btnGhost} ${btnSmall}`}>
                          {p.activity.missions}
                        </Link>
                      )}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm text-ink-soft">{p.activation.noPartner}</p>
              )}
              {canManage && (
                <form action={linkProspectPartnerAction} className="mt-4 flex flex-wrap items-end gap-2 border-t border-line pt-4">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={prospect.id} />
                  <Field label={p.activation.partnerRef}>
                    <input name="partner_ref" dir="ltr" defaultValue={partner?.ref ?? ''} placeholder="FRN-0000" className={`${inputCls} num w-40`} />
                  </Field>
                  <button type="submit" className={`${btnGhost} ${btnSmall} min-h-10`}>
                    {partner ? `${p.activation.link} / ${p.activation.unlink}` : p.activation.link}
                  </button>
                </form>
              )}
            </Card>
          </section>

          {/* ── طلبات الأسعار (الدفعة السادسة): «النشط جاوب على طلب سعر» ── */}
          {partner && partnerSpaceOf(partner.trade) === 'supplier' && (canSeeQuotes || canAskQuote) && (
            <section id="quotes">
              <Card title={p.quotes.title} hint={p.quotes.hint}>
                {canSeeQuotes &&
                  (quoteRequests.length === 0 ? (
                    <Empty>{p.quotes.none}</Empty>
                  ) : (
                    <ul id="quote-requests" className="grid gap-2 text-sm">
                      {quoteRequests.map((q) => (
                        <li key={q.id} className="rounded-lg border border-line px-3 py-2">
                          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <Link href={`/${locale}/admin/achats/${q.id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                              <span className="num">{ltr(q.ref)}</span>
                            </Link>
                            {q.project_ref && <span className="num text-xs text-muted">{ltr(q.project_ref)}</span>}
                            <span className="text-xs text-muted">· {t.purchases.requestStatus[q.status as keyof typeof t.purchases.requestStatus] ?? q.status}</span>
                            <span className="ms-auto">
                              {q.quote ? (
                                <Pill tone={q.quote.status === 'accepted' ? 'green' : q.quote.status === 'declined' ? 'gray' : 'blue'}>{p.quotes.answers[q.quote.status as keyof typeof p.quotes.answers] ?? q.quote.status}</Pill>
                              ) : (
                                <Pill tone="amber">{p.quotes.answers.none}</Pill>
                              )}
                            </span>
                          </p>
                          <p className="mt-1 text-xs text-ink-soft" dir="auto">
                            {q.reason}
                          </p>
                        </li>
                      ))}
                    </ul>
                  ))}
                {canAskQuote && partner.status === 'active' && (
                  <form id="ask-quote" action={createRequestAction} className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="supplier_id" value={partner.id} />
                    <input type="hidden" name="back" value={`/${locale}/admin/prospection/${prospect.ref}#quotes`} />
                    <p className="text-sm font-semibold text-ink sm:col-span-2">{p.quotes.newTitle}</p>
                    <Field label={p.quotes.project}>
                      <select id="ask-quote-project" name="project_id" required defaultValue="" className="ui-input">
                        <option value="">—</option>
                        {quoteProjects.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.ref} · {x.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label={t.purchases.neededBy} optional={t.common.optional}>
                      <input name="needed_by" type="date" dir="ltr" className="ui-input" />
                    </Field>
                    <div className="sm:col-span-2">
                      <Field label={t.purchases.reason}>
                        <input id="ask-quote-reason" name="reason" required minLength={3} maxLength={500} defaultValue={`${p.quotes.reasonDefault} ${partner.company_name}`} className="ui-input" />
                      </Field>
                    </div>
                    <p className="text-xs text-muted sm:col-span-2">{p.quotes.newHint}</p>
                    <div className="sm:col-span-2">
                      <button type="submit" className={btnPrimary}>
                        {p.quotes.submit}
                      </button>
                    </div>
                  </form>
                )}
              </Card>
            </section>
          )}

          {/* ── بطاقة الشريك ── */}
          <section id="card">
            <Card title={p.card.title}>
              {canManage ? (
                <form action={saveProspectCardAction} className="grid gap-3 sm:grid-cols-2">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={prospect.id} />
                  <div className="sm:col-span-2">
                    <Field label={p.name}>
                      <input name="company_name" required minLength={2} maxLength={PROSPECT_LIMITS.name} defaultValue={prospect.company_name} className="ui-input" />
                    </Field>
                  </div>
                  <Field label={p.card.contactName} optional={t.common.optional}>
                    <input name="contact_name" maxLength={120} defaultValue={prospect.contact_name ?? ''} className="ui-input" />
                  </Field>
                  <Field label={p.card.contactRole} optional={t.common.optional}>
                    <input name="contact_role" maxLength={80} defaultValue={prospect.contact_role ?? ''} className="ui-input" />
                  </Field>
                  <Field label={p.phone} optional={t.common.optional}>
                    <input name="phone" inputMode="tel" dir="ltr" defaultValue={prospect.phone ?? ''} className={`${inputCls} num`} />
                  </Field>
                  <Field label={p.card.email} optional={t.common.optional}>
                    <input name="email" type="email" dir="ltr" defaultValue={prospect.email ?? ''} className="ui-input" />
                  </Field>
                  <Field label={p.trade} optional={t.common.optional}>
                    <select name="trade" defaultValue={prospect.trade ?? ''} className="ui-input">
                      <option value="">—</option>
                      {TRADES.map((code) => (
                        <option key={code} value={code}>
                          {t.partners.trades[code]}
                        </option>
                      ))}
                      {PROSPECT_EXTRA_TRADES.map((code) => (
                        <option key={code} value={code}>
                          {p.extraTrades[code]}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={p.owner}>
                    <select name="owner_id" defaultValue={prospect.owner_id ?? ''} className="ui-input">
                      <option value="">{p.noOwner}</option>
                      {owners.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.full_name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={p.card.governorate} optional={t.common.optional}>
                    <select name="governorate" defaultValue={prospect.governorate_code ?? ''} className="ui-input">
                      <option value="">—</option>
                      {governorates.map((g) => (
                        <option key={g.code} value={g.code}>
                          {nameOf(locale, g)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={p.source} optional={t.common.optional}>
                    <input name="source" maxLength={160} defaultValue={prospect.source ?? ''} className="ui-input" />
                  </Field>
                  <fieldset className="sm:col-span-2">
                    <legend className="mb-1 block text-xs font-semibold text-ink-soft">{p.card.coverage}</legend>
                    <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-sm">
                      {governorates.map((g) => (
                        <label key={g.code} className="flex items-center gap-1.5">
                          <input type="checkbox" name="coverage" value={g.code} defaultChecked={prospect.coverage.includes(g.code)} className="accent-brand" />
                          {nameOf(locale, g)}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div className="sm:col-span-2">
                    <Field label={p.speciality} optional={t.common.optional}>
                      <input name="speciality" maxLength={PROSPECT_LIMITS.speciality} defaultValue={prospect.speciality ?? ''} className="ui-input" />
                    </Field>
                  </div>
                  <Field label={p.address} optional={t.common.optional}>
                    <input name="address" maxLength={PROSPECT_LIMITS.address} defaultValue={prospect.address ?? ''} className="ui-input" />
                  </Field>
                  <Field label={p.website} optional={t.common.optional}>
                    <input name="website" dir="ltr" maxLength={PROSPECT_LIMITS.website} defaultValue={prospect.website ?? ''} className="ui-input" />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label={p.note} optional={t.common.optional}>
                      <input name="note" maxLength={PROSPECT_LIMITS.note} defaultValue={prospect.note ?? ''} className="ui-input" />
                    </Field>
                  </div>
                  <div className="sm:col-span-2">
                    <button type="submit" className={btnPrimary}>
                      {p.card.save}
                    </button>
                  </div>
                </form>
              ) : (
                <dl className="grid gap-2 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-muted">{p.card.contactName}</dt>
                    <dd>{prospect.contact_name ?? '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{p.phone}</dt>
                    <dd className="num">{prospect.phone ? ltr(phoneLabel(prospect.phone)) : '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{p.card.governorate}</dt>
                    <dd>{govName(prospect.governorate_code) ? nameOf(locale, govName(prospect.governorate_code)!) : '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{p.card.coverage}</dt>
                    <dd>{prospect.coverage.map((c) => (govName(c) ? nameOf(locale, govName(c)!) : c)).join(' · ') || '—'}</dd>
                  </div>
                </dl>
              )}
              {prospect.source_contact && (
                <p className="mt-4 border-t border-line pt-3 text-sm" dir="ltr">
                  <span className="block text-xs text-muted" dir="auto">
                    {p.sourceContact}
                  </span>
                  {contactSegments(prospect.source_contact).map((s, i) =>
                    s.tel ? (
                      <a key={i} href={`tel:${s.tel}`} className="num font-semibold whitespace-nowrap text-brand underline underline-offset-4">
                        {s.text}
                      </a>
                    ) : (
                      <span key={i}>{s.text}</span>
                    )
                  )}
                </p>
              )}
              {prospect.market_note && (
                <p className="mt-3 text-xs text-ink-soft" dir="auto">
                  <span className="block text-muted">{p.marketNote}</span>
                  {prospect.market_note}
                </p>
              )}
            </Card>
          </section>

          {/* ── «دليل الشركات» (05/12/2026): يبان في /annuaire ولّا لا، بلا تليفون ولا سوم ── */}
          {directory && <ProspectDirectoryCard locale={locale} t={t} prospectRef={prospect.ref} data={directory} canManage={canManage} />}

          {/* ── «عندك شي مقرّ آخر؟» (04/12/2026): الشركات والبنوك برك ── */}
          {prospectHasBranches(prospect.trade) && (
            <section id="branches" className="scroll-mt-4">
              <Card title={p.branches.title} hint={p.branches.hint}>
                {branches.length === 0 ? (
                  <p className="text-sm text-muted">{p.branches.none}</p>
                ) : (
                  <ul id="prospect-branches" className="grid gap-2">
                    {branches.map((b) => (
                      <li key={b.id} className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-line p-3 text-sm">
                        <div className="min-w-0">
                          <p className="font-bold text-ink">{b.label}</p>
                          <p className="text-xs leading-6 text-ink-soft">
                            {[b.address, govName(b.governorate_code) ? nameOf(locale, govName(b.governorate_code)!) : null].filter(Boolean).join(' · ') || '—'}
                          </p>
                        </div>
                        {canManage && (
                          <form action={removeProspectBranchAction}>
                            <input type="hidden" name="locale" value={locale} />
                            <input type="hidden" name="id" value={prospect.id} />
                            <input type="hidden" name="branch_id" value={b.id} />
                            <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                              {p.branches.remove}
                            </button>
                          </form>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {canManage && branches.length < BRANCHES_MAX && (
                  <form id="prospect-branch-add" action={addProspectBranchAction} className="mt-4 grid gap-3 border-t border-line pt-4">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="id" value={prospect.id} />
                    <Field label={p.branches.label}>
                      <input id="pb-label" name="label" required minLength={2} maxLength={BRANCH_LABEL_MAX} className="ui-input" />
                    </Field>
                    <Field label={p.card.governorate} optional={t.common.optional}>
                      <select id="pb-gov" name="governorate_code" defaultValue="" className="ui-input">
                        <option value="">—</option>
                        {governorates.map((g) => (
                          <option key={g.code} value={g.code}>
                            {nameOf(locale, g)}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label={p.branches.address} optional={t.common.optional}>
                      <input id="pb-address" name="address" maxLength={BRANCH_ADDRESS_MAX} className="ui-input" />
                    </Field>
                    <div>
                      <button type="submit" className={btnPrimary}>
                        {p.branches.add}
                      </button>
                    </div>
                  </form>
                )}
              </Card>
            </section>
          )}
        </div>
      </div>
    </>
  )
}
