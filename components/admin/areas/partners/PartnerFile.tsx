import Link from 'next/link'
import { notFound } from 'next/navigation'
import CopyText from '@/components/CopyText'
import { SheetMailResult } from '@/components/MailHistory'
import { Btn, Card, Choice, Ic3d, btn, Facts, Field, FormActions, FormGrid, Grid, Input, MoreItem, Notice, PageHead, Pill, Select, Sheet, Steps, Submit, Textarea, type Tone } from '@/components/admin/kit'
import { addProspectContactAction, inviteProspectAction, setProspectStageAction } from '@/lib/actions/prospects'
import { restorePartnersAction } from '@/lib/actions/corbeille'
import { pinSupplierAction, rejectSupplierAction, setSupplierStatusAction, verifySupplierAction } from '@/lib/actions/suppliers'
import type { Session } from '@/lib/auth'
import AmountWords from '@/components/AmountWords'
import { siteUrl } from '@/lib/emails'
import { deckFor, deckHref, deckPdf, pitchMessage } from '@/lib/esp-admin'
import { fillText, formatDate, formatMoney, formatNumber, ltr } from '@/lib/format'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { fill } from '@/lib/lbina-text'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { activeReason } from '@/lib/missions'
import { getInvoices } from '@/lib/partner-queries'
import { isRunning, isTrade, isTrialCode, partnerSpaceOf, trialEligible } from '@/lib/partners'
import { startTrialAction } from '@/lib/actions/partners'
import { packOfferText } from '@/lib/i18n/v4/pack-offer'
import {
  CONTACT_KINDS,
  CONTACT_OUTCOMES,
  ENDINGS,
  MAX_ATTEMPTS,
  PIPELINE,
  STAGE_TONE,
  activationOf,
  canInvite,
  findDuplicates,
  isActivated,
  isOverdue,
  isProspectExtraTrade,
  isProspectStatus,
  prospectGroup,
  prospectHasBranches,
  whatsappNumber,
} from '@/lib/prospects'
import { tunisToday } from '@/lib/sites'
import ApproveSheet from './ApproveSheet'
import PartnerAccess from './PartnerAccess'
import { attemptsOf, boardHref, isOpenSection, mainActionOf, sectionsFor, stepStates, type OpenSection } from './file'
import { loadPartnerFile, type PartnerFileLoad } from './file-data'
import FileSection from './FileSection'
import { seesPartnerMoney } from '@/lib/partner-office'
import { prospectionBoardDict } from '@/lib/i18n/prospection-board'
import '@/styles/v4/admin-compact-partners.css'

/**
 * V4 (agent 4), screen 2: the partner file. ONE screen for /admin/fournisseurs/[id] (an account) and
 * /admin/prospection/[ref] (a CRM card): a company with only a card, only an account, or both reads the same way.
 * - head: name, references, where it is, the main action of its step; the rare things behind "more";
 * - the 5-step strip (the kit's <Steps>);
 * - 3 blocks: what happened with it, its pack and invoices, what it sells;
 * - sheets for the daily actions (call, stage, invite, approve the pack); the rest opens by `?open=<section>`.
 * Both addresses go back to the Partners board.
 */

/** the CRM stage colours, in the kit's tones */
const TONE: Record<string, Tone> = { gold: 'gold', blue: 'info', amber: 'warn', gray: 'dim', green: 'ok', red: 'bad' }
const ACCOUNT_TONE: Record<string, Tone> = { pending: 'gold', active: 'ok', suspended: 'bad', rejected: 'dim' }
const RECENT = 4

/** `offre`: the pack screen (/admin/prospection/[ref]/pack, origin/v1 A2) comes back with `ok` (pack saved) or `none` (cleared) */
export type FileParams = { ok?: string; err?: string; mail?: string; open?: string; offre?: string }

export default async function PartnerFile({
  by,
  load,
  here,
  locale,
  t,
  session,
  sp,
}: {
  by: { supplierId: string } | { prospectRef: string }
  /** the file's reads, started by the page together with its session check (file-data.ts, speed 11/12/2026) */
  load?: PartnerFileLoad
  /** this address, without its query (the sheets close back to it) */
  here: string
  locale: Locale
  t: Dict
  session: Session
  sp: FileParams
}) {
  const l = load ?? loadPartnerFile(by)
  // the sales agent sees the pack, not the invoices (lib/partner-office.ts, 11/12/2026): after the session, by its rights
  const invoicesRead = seesPartnerMoney(session.permissions) ? l.accountId.then((id) => (id ? getInvoices({ supplierId: id }) : [])) : Promise.resolve([])
  invoicesRead.catch(() => {})
  const file = await l.file
  if (!file) notFound()
  const { prospect, account, flow } = file
  const has = (perm: string) => session.permissions.has(perm)
  const canFollow = session.permissions.has('suppliers.followup')
  const canApprove = session.permissions.has('suppliers.approve')
  const canSubscribe = has('suppliers.subscribe')
  const canSeeQuotes = session.permissions.has('purchases.read')
  const canAskQuote = session.permissions.has('purchases.request')
  const w = t.v4adminAreas.file
  const f = t.v4adminAreas.flow
  const v = t.v4admin
  const p = t.prospects
  const base = `/${locale}/admin`
  const today = tunisToday()
  const id = account?.id ?? null

  // the same reads and conditions as before (file-data.ts loadPartnerFile): the card's reads give their empty value
  // when there is no card, the account's when there is no account
  const [governorates, owners, contacts, referrer, candidates, linked, activityMap, leads, branches, subs, invoices, packs, products, prospectBranches] = await Promise.all([
    l.governorates,
    prospect ? l.owners : Promise.resolve([] as { id: string; full_name: string }[]),
    l.contacts,
    l.referrer,
    prospect ? l.candidates : Promise.resolve([]),
    l.linked,
    l.activity,
    l.leads,
    l.branches,
    l.subs,
    invoicesRead,
    l.packs,
    l.products,
    l.prospectBranches,
  ])

  const name = account?.company_name ?? prospect?.company_name ?? ''
  const trade = account?.trade ?? prospect?.trade ?? null
  const gov = account?.governorate_code ?? prospect?.governorate_code ?? null
  const govName = (code: string | null) => (code ? nameOf(locale, governorates.find((g) => g.code === code)) : '')
  const tradeName = !trade ? '' : isTrade(trade) ? t.partners.trades[trade] : isProspectExtraTrade(trade) ? p.extraTrades[trade] : trade
  const packName = (code: string | null) => (code ? nameOf(locale, packs.find((x) => x.code === code)) || code : '')
  const status = account?.status ?? null
  const stage = prospect && isProspectStatus(prospect.status) ? prospect.status : null
  const owner = prospect ? owners.find((o) => o.id === prospect.owner_id) : undefined
  const running = subs.find((s) => isRunning(s, today)) ?? null
  const unpaid = invoices.filter((i) => i.status === 'issued')
  const activity = id ? activityMap?.get(id) : undefined
  const partner = linked
  const items = partner ? activationOf(partner) : []
  const activated = isActivated(items)
  const reason = partner && activity ? activeReason(partner.trade, activity) : null
  const isArchitect = partner?.trade === 'architecte' || partner?.trade === 'architecteinterieur'
  const duplicates = prospect ? findDuplicates({ name: prospect.company_name, phone: prospect.phone, email: prospect.email }, candidates, prospect.id).filter((d) => d.id !== prospect.supplier_id) : []
  const attempts = attemptsOf(contacts)
  const late = prospect ? isOverdue(prospect, today) : false
  const fileHas = { card: !!prospect, account: !!account }
  const pitchHref = `${base}/prospection/presentation${prospect ? `?ref=${encodeURIComponent(prospect.ref)}` : ''}`
  // admin compact (manager 09/12/2026): on a phone the 2nd and 3rd blocks fold under one line each, its state
  // the sales agent sees the pack he sells, not the invoices (11/12/2026)
  const packTitle = seesPartnerMoney(session.permissions) ? w.blocks.pack : w.blocks.packOnly
  const packState = account
    ? running
      ? w.packRunning.replace('{name}', packName(running.pack_code)).replace('{date}', formatDate(running.ends_on))
      : w.noPack
    : flow?.offered_pack && flow.offered_at
      ? w.packShown.replace('{name}', packName(flow.offered_pack)).replace('{date}', formatDate(flow.offered_at))
      : w.packNotShown
  const sellsState =
    account && partner ? (
      <>
        {products ? fillText(w.products, { n: formatNumber(products) }) : w.sellsNone} ·{' '}
        <span className="num" dir="ltr">
          {formatNumber(items.filter((i) => i.ok).length)}/{formatNumber(items.length)}
        </span>
      </>
    ) : (
      p.activation.noPartner
    )

  // ── the main action of its step ──
  const action = mainActionOf(
    { step: flow?.flow_step ?? (account ? null : 'candidate'), exit: flow?.flow_exit ?? null, waiting: flow?.waiting ?? null, renewal: !!flow?.renewal_on, accountStatus: status },
    fileHas,
    { follow: canFollow, approve: canApprove, subscribe: canSubscribe, invoices: has('suppliers.invoices') }
  )
  // «جرّب 3 شهور ببلاش» (Saif 19/12/2026: «the only thing we need to hit is approve»): a company that asked for the
  // trial gets one gold button, no sheet: the account opens (pending) and the trial starts today (startTrialAction)
  const askedTrial =
    !!account && isTrialCode(account.requested_pack) && (status === 'active' || (status === 'pending' && canApprove)) && trialEligible(account.trade, subs, 1)
  const statusForm = (to: string, label: string, kind: 'gold' | 'line' | 'danger' = 'gold') =>
    id ? (
      <form action={setSupplierStatusAction}>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="to" value={to} />
        <Submit kind={kind} pending={v.kit.saving}>
          {label}
        </Submit>
      </form>
    ) : null
  const main =
    action === 'call' ? (
      <Btn sheet="call" kind="gold" ai="phone">
        {w.main.call}
      </Btn>
    ) : action === 'resume-card' ? (
      <Btn sheet="stage" kind="gold">
        {w.main.resume}
      </Btn>
    ) : action === 'invite' ? (
      <Btn sheet="invite" kind="gold" ai="mail">
        {w.main.invite}
      </Btn>
    ) : action === 'approve' && askedTrial && id ? (
      <form action={startTrialAction} id={`trial-approve-${id}`}>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="supplier_id" value={id} />
        <input type="hidden" name="back" value={`${base}/fournisseurs/${id}`} />
        <Submit kind="gold" pending={v.kit.saving}>
          {status === 'pending' ? packOfferText(locale).trialActivateStart : packOfferText(locale).trialStart}
        </Submit>
      </form>
    ) : action === 'approve' ? (
      <Btn sheet="approve" kind="gold" ai="handshake">
        {w.main.approve}
      </Btn>
    ) : action === 'activate' ? (
      statusForm('active', w.main.activate)
    ) : action === 'resume-account' ? (
      statusForm('active', w.main.resume)
    ) : action === 'paid' && unpaid[0] ? (
      <Btn href={`${base}/factures/${unpaid[0].id}`} kind="gold" ai="coins">
        {w.main.paid}
      </Btn>
    ) : action === 'renew' ? (
      <Btn href={`${here}?open=pack`} kind="gold" ai="handshake">
        {w.main.renew}
      </Btn>
    ) : undefined

  // ── "more": the rare sections, each in its sheet ──
  const sections = sectionsFor(fileHas, {
    branches: !!prospect && prospectHasBranches(prospect.trade),
    quotes: !!partner && partnerSpaceOf(partner.trade) === 'supplier' && (canSeeQuotes || canAskQuote),
    prices: has('prices.read'),
    directory: !!prospect,
  })
  const sectionIcon: Record<OpenSection, string> = {
    log: 'phone',
    pack: 'handshake',
    identity: 'addressbook',
    card: 'addressbook',
    scope: 'pin',
    showcase: 'medal',
    branches: 'house',
    products: 'bricks',
    prices: 'pricetag',
    emails: 'mail',
    quotes: 'calculator',
    directory: 'globe',
    link: 'key',
  }
  const label = (s: OpenSection) => (s === 'log' ? w.blocks.log : s === 'pack' ? w.packAll : w.more[s])
  const hint = (s: OpenSection) => (s === 'log' || s === 'pack' ? undefined : w.more[`${s}Hint` as const])
  const more = (
    <>
      {sections
        .filter((s) => s !== 'log' && s !== 'pack')
        .map((s) => (
        <MoreItem key={s} href={`${here}?open=${s}`} ai={sectionIcon[s]} label={label(s)} hint={hint(s)} />
      ))}
      {id && session.permissions.has('suppliers.email') ? <MoreItem href={`${base}/fournisseurs/${id}/email`} ai="mail" label={w.more.write} hint={w.more.writeHint} /> : null}
      {account ? <MoreItem href={pitchHref} ai="megaphone" label={t.admin3.commercial.openPitch} /> : null}
      {/* مهمّة من الإدارة (11/12/2026): ابعث عون للشركة هذي، بنهار وساعة وكلمة */}
      {prospect && has('suppliers.followup') ? (
        <MoreItem href={`${base}/prospection/mission?p=${prospect.id}`} ai="megaphone" label={prospectionBoardDict(locale).mission.title} hint={prospectionBoardDict(locale).mission.notice} />
      ) : null}
      {/* سلّة الشركاء (09/12/2026): «احذف الشريك» يحلّ شاشة التأكيد بيه وحدو */}
      {id && account && !account.deleted_at && has('suppliers.delete') ? (
        <MoreItem href={`${base}/fournisseurs/supprimer?ids=${id}`} ai="toolbox" label={t.trash.partners.deletePartner} hint={t.trash.partners.deletePartnerHint} />
      ) : null}
      {/* the account's controls: confirm its details, suspend it, or refuse it with a reason */}
      {canApprove && id ? (
        <MoreItem label={w.account}>
          <div className="aa-file-ctl">
            <b>{w.account}</b>
            {!account?.coordinates_verified_at ? (
              <form action={verifySupplierAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="id" value={id} />
                <Submit kind="line" size="sm" pending={v.kit.saving}>
                  {w.more.verify}
                </Submit>
              </form>
            ) : null}
            {/* «شريك اللَّبنة» (24/12/2026): ثبّتو في الفوق ولّا نحّيه */}
            {status === 'active' ? (
              <form action={pinSupplierAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="pin" value={account?.pinned_at ? '0' : '1'} />
                <Submit kind="line" size="sm" pending={v.kit.saving}>
                  {account?.pinned_at ? w.more.unpin : w.more.pin}
                </Submit>
              </form>
            ) : null}
            {status === 'active' ? statusForm('suspended', w.more.suspend, 'danger') : null}
            {canApprove && status === 'pending' && (
              <form id="reject" action={rejectSupplierAction} className="aa-file-reject">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="id" value={id} />
                <Field label={t.partnerQueue.rejectReason} htmlFor="reject-reason" hint={w.more.rejectHint}>
                  <Textarea id="reject-reason" name="reason" required minLength={3} maxLength={300} rows={2} />
                </Field>
                <Submit kind="danger" size="sm" pending={v.kit.saving}>
                  {t.partnerQueue.reject}
                </Submit>
              </form>
            )}
          </div>
        </MoreItem>
      ) : null}
    </>
  )

  // ── the 5 steps ──
  const nowHint: Record<string, string | undefined> = {
    candidate: w.created.replace('{date}', formatDate(prospect?.created_at ?? (account?.created_at as string | undefined) ?? today)),
    contacted: prospect?.last_contact_at ? `${p.lastContact}: ${formatDate(prospect.last_contact_at)}` : undefined,
    shown: account?.requested_pack ? w.requested.replace('{name}', packName(account.requested_pack)) : flow?.offered_pack ? packName(flow.offered_pack) : undefined,
    paying: unpaid.length ? w.invoiceDue : undefined,
    live: running ? w.packRunning.replace('{name}', packName(running.pack_code)).replace('{date}', formatDate(running.ends_on)) : flow?.free ? f.free : undefined,
  }
  const steps = stepStates(flow?.flow_step ?? null, flow?.flow_exit ?? null).map((x) => ({ label: f.steps[x.step], state: x.state, hint: x.state === 'now' ? nowHint[x.step] : undefined }))

  // ── the invitation (a card not signed up yet) ──
  let invite: { link: string | null; text: string; wa: string | null } | null = null
  // ── the pitch of a card not signed up yet («استوديو التصميم» A2, origin/v1): the pack shown with its price from the
  //    database, the deck full screen, its PDF, and a WhatsApp message ready (a link only: the platform sends nothing) ──
  let pitch: { line: string; price: number | null; deck: string; pdf: string; wa: string | null; pack: string } | null = null
  if (prospect && !account) {
    // the site's own address (lib/emails siteUrl), not the host the admin happens to browse: the partner gets www.allabina.site
    const origin = siteUrl()
    const link = prospect.invite_token ? `${origin}/${locale}/fournisseur/inscription?invitation=${prospect.invite_token}` : null
    invite = { link, text: link ? p.invite.text.replace('{company}', prospect.company_name).replace('{link}', link) : '', wa: whatsappNumber(prospect.phone) }

    const pt = espAdmin(locale).pitch
    const offered = packs.find((x) => x.code === flow?.offered_pack) ?? null
    const offeredName = offered ? nameOf(locale, offered) : null
    const price = offered && !offered.is_free && !offered.price_on_request ? formatMoney(offered.monthly_price, locale) : null
    const deck = deckFor(prospect.trade)
    const message = pitchMessage(pt, { company: prospect.company_name, deck: `${origin}${deckHref(deck, locale)}`, pack: offeredName, price, invite: link })
    pitch = {
      line: !offered
        ? pt.noPack
        : offered.price_on_request
          ? fill(pt.offeredOnRequest, { pack: offeredName ?? '' })
          : offered.is_free
            ? fill(pt.offeredFree, { pack: offeredName ?? '' })
            : fill(pt.offered, { pack: offeredName ?? '', price: price ?? '' }),
      price: offered && price ? offered.monthly_price : null,
      deck: deckHref(deck, locale),
      pdf: deckPdf(deck, locale),
      wa: invite.wa ? `https://wa.me/${invite.wa}?text=${encodeURIComponent(message)}` : null,
      pack: `${base}/prospection/${encodeURIComponent(prospect.ref)}/pack`,
    }
  }
  const group = prospect ? prospectGroup(prospect.trade) : null
  const script = !prospect ? null : group === 'societes' && prospect.trade !== 'banque' ? 'supplier' : group === 'architectes' || group === 'interieur' ? 'architect' : null
  const open = isOpenSection(sp.open) && sections.includes(sp.open) ? sp.open : null

  return (
    <>
      <PageHead
        title={name}
        sub={[...[account?.ref, prospect?.ref].filter(Boolean).map((r) => ltr(r as string)), tradeName, govName(gov)].filter(Boolean).join(' · ')}
        back={{ href: boardHref(locale), label: w.back }}
        action={account?.deleted_at ? undefined : main}
        more={more}
        moreLabel={v.more}
        closeLabel={v.close}
      >
        <span className="aa-tags">
          {status ? <Pill tone={ACCOUNT_TONE[status] ?? 'dim'}>{(t.suppliers.status as Record<string, string>)[status] ?? status}</Pill> : <Pill tone="dim">{w.noAccount}</Pill>}
          {stage ? <Pill tone={TONE[STAGE_TONE[stage]] ?? 'dim'}>{p.statuses[stage]}</Pill> : null}
          {account?.pinned_at ? <Pill tone="info">{w.more.pinned}</Pill> : null}
          {account ? <Pill tone={account.coordinates_verified_at ? 'info' : 'dim'}>{account.coordinates_verified_at ? t.suppliers.verified : t.suppliers.notVerified}</Pill> : null}
          {account?.user_id && !account.email_confirmed_at && (
            <Pill tone="warn">
              <span id="supplier-email-unconfirmed">{t.suppliers.emailUnconfirmed}</span>
            </Pill>
          )}
          {flow?.renewal_on ? <Pill tone="warn">{f.renewal.replace('{date}', formatDate(flow.renewal_on))}</Pill> : null}
        </span>
      </PageHead>

      <SheetMailResult mail={sp.mail} t={t} />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      {/* في السلّة (09/12/2026): «رجّع»، و«امسح نهائيًا…» من «المحذوفات» */}
      {id && typeof account?.deleted_at === 'string' ? (
        <div id="partner-in-trash" className="ak-notice ak-notice--bad">
          {t.trash.partners.inTrash} <span className="num">{formatDate(account.deleted_at)}</span>
          {has('suppliers.delete') ? (
            <form action={restorePartnersAction} className="mt-2 flex flex-wrap gap-2">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="ids" value={id} />
              <button id="partner-restore" type="submit" className={btn('line', 'sm')}>
                <span>{t.trash.restore}</span>
              </button>
              <Link href={`${base}/corbeille/partenaires?ids=${id}`} className={btn('danger', 'sm')}>
                <span>{t.trash.purge}</span>
              </Link>
            </form>
          ) : null}
        </div>
      ) : null}

      <Steps steps={steps} label={f.label} words={v.kit} />

      {/* استرجاع الدخول لشريك يدخل بالإيميل (تكملة #5، 11/12/2026): لمن يقبل الشركاء، ولملفٍّ له حساب فعّال */}
      {canApprove && account && account.user_id && !account.deleted_at ? (
        <PartnerAccess locale={locale} t={t} supplierId={account.id} userId={account.user_id} phone={(account.phone as string | null) ?? null} />
      ) : null}

      {/* «ما اتقبلش» بسبب: the partner reads it in its space and sends again once fixed */}
      {status === 'rejected' && account?.rejection_reason ? (
        <p id="supplier-rejected" className="aa-note aa-note--dim">
          <b>
            {t.partnerQueue.rejectedOn} {account.rejected_at ? formatDate(account.rejected_at) : ''}:
          </b>{' '}
          {account.rejection_reason}
        </p>
      ) : null}
      {referrer ? (
        <p id="prospect-referrer" className="aa-note">
          {p.referral.from}{' '}
          <a href={`${base}/fournisseurs/${referrer.id}`}>
            <bdi>{referrer.company_name}</bdi>
          </a>{' '}
          <small className="num">{ltr(referrer.ref)}</small>
        </p>
      ) : null}
      {duplicates.length ? (
        <div id="prospect-duplicates" className="aa-note aa-note--warn" role="status">
          <b>{p.duplicates.title}</b>
          <ul>
            {duplicates.map((d) => (
              <li key={d.id}>
                <a href={d.kind === 'prospect' ? `${base}/prospection/${encodeURIComponent(d.ref)}` : `${base}/fournisseurs/${d.id}`}>{d.name}</a> <small className="num">{ltr(d.ref)}</small> · {d.kind === 'prospect' ? p.duplicates.prospect : p.duplicates.partner}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <Grid kind="three">
        {/* ── 1. what happened with it ── */}
        <Card id="contacts" title={w.blocks.log} ai="phone">
          {prospect ? (
            <>
              <Facts
                items={[
                  { label: w.stage, value: stage ? `${p.statuses[stage]} · ${formatDate(prospect.stage_changed_at)}` : '—' },
                  { label: p.owner, value: owner?.full_name ?? p.noOwner },
                  { label: p.lastContact, value: <span className="num">{prospect.last_contact_at ? formatDate(prospect.last_contact_at) : p.never}</span> },
                  {
                    label: w.next,
                    value: prospect.next_step_on ? (
                      <span className={late ? 'aa-late' : undefined}>
                        {prospect.next_step ?? '—'} · <span className="num">{formatDate(prospect.next_step_on)}</span>
                      </span>
                    ) : (
                      (prospect.next_step ?? w.nextNone)
                    ),
                  },
                ]}
              />
              {attempts > 0 ? (
                <p id="prospect-attempts" className={attempts >= MAX_ATTEMPTS ? 'aa-late' : 'ak-sub'}>
                  <span className="num">{formatNumber(attempts)}</span> {p.contacts.attempts}
                  {attempts >= MAX_ATTEMPTS ? <> — {p.contacts.attemptsDone}</> : null}
                </p>
              ) : null}
              {contacts.length === 0 ? (
                <p className="ak-sub">{w.logEmpty}</p>
              ) : (
                <ol id="prospect-contacts" className="aa-log">
                  {contacts.slice(0, RECENT).map((c) => (
                    <li key={c.id}>
                      <b>{c.kind in p.contacts.kinds ? p.contacts.kinds[c.kind as keyof typeof p.contacts.kinds] : c.kind}</b>
                      {c.kind === 'stage' && c.stage_to && isProspectStatus(c.stage_to) ? (
                        <Pill tone={TONE[STAGE_TONE[c.stage_to]] ?? 'dim'}>{p.statuses[c.stage_to]}</Pill>
                      ) : c.outcome ? (
                        <Pill tone={c.outcome === 'reached' ? 'ok' : 'dim'}>{p.contacts.outcomes[c.outcome as 'reached' | 'no_answer']}</Pill>
                      ) : null}
                      <small>
                        <span className="num">{formatDate(c.created_at)}</span>
                        {c.author ? ` · ${c.author}` : ''}
                      </small>
                      {c.note ? <span className="aa-log-note">{c.note}</span> : null}
                    </li>
                  ))}
                </ol>
              )}
              <span className="aa-row">
                {canFollow && action !== 'resume-card' ? (
                  <Btn sheet="stage" kind="line" size="sm">
                    {w.setNext}
                  </Btn>
                ) : null}
                {contacts.length > RECENT ? (
                  <Btn href={`${here}?open=log`} kind="quiet" size="sm">
                    {w.seeAll.replace('{n}', formatNumber(contacts.length))}
                  </Btn>
                ) : null}
              </span>
            </>
          ) : (
            <>
              <p className="ak-sub">{w.noCard}</p>
              <Btn href={`${here}?open=pack`} kind="line" size="sm">
                {w.packAll}
              </Btn>
            </>
          )}
        </Card>

        {/* ── 2. its pack and invoices ── */}
        <PhoneFold id="pack-fold" title={packTitle} state={packState} ai="handshake">
        <Card id="pack-block" title={packTitle} ai="handshake">
          {account ? (
            <>
              <p>{running ? w.packRunning.replace('{name}', packName(running.pack_code)).replace('{date}', formatDate(running.ends_on)) : w.noPack}</p>
              <span className="aa-tags">
                {account.requested_pack ? <Pill tone="gold">{w.requested.replace('{name}', packName(account.requested_pack))}</Pill> : null}
                {flow?.free ? <Pill tone="dim">{f.free}</Pill> : null}
              </span>
              {unpaid.length ? (
                <ul className="aa-log">
                  {unpaid.map((i) => (
                    <li key={i.id}>
                      <a href={`${base}/factures/${i.id}`} className="num">
                        {ltr(i.ref)}
                      </a>
                      <Pill tone="warn">{w.invoiceDue}</Pill>
                      <small className="num">{formatDate(i.issued_on)}</small>
                      <span className="num">{formatNumber(i.amount_ttc)}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
              <Btn href={`${here}?open=pack`} kind="line" size="sm">
                {w.packAll}
              </Btn>
            </>
          ) : (
            <>
              <p>{flow?.offered_pack && flow.offered_at ? w.packShown.replace('{name}', packName(flow.offered_pack)).replace('{date}', formatDate(flow.offered_at)) : w.packNotShown}</p>
              {pitch ? (
                <div id="prospect-pitch" className="aa-pitch">
                  {sp.offre ? (
                    <p id="prospect-offer-saved" role="status" className="ak-notice ak-notice--ok">
                      {sp.offre === 'none' ? espAdmin(locale).pitch.packPage.cleared : espAdmin(locale).pitch.packPage.saved}
                    </p>
                  ) : null}
                  <p id="prospect-offered">
                    {pitch.line}
                    {pitch.price !== null ? <AmountWords amount={pitch.price} locale={locale} className="ak-words" /> : null}
                  </p>
                  <span className="aa-tags">
                    <a id="pitch-open" href={pitch.deck} target="_blank" rel="noopener" className={btn('gold', 'sm')}>
                      <span>{espAdmin(locale).pitch.openDeck}</span>
                    </a>
                    {pitch.wa ? (
                      <a id="pitch-whatsapp" href={pitch.wa} target="_blank" rel="noopener noreferrer" className={btn('line', 'sm')}>
                        <span>{espAdmin(locale).pitch.whatsapp}</span>
                      </a>
                    ) : null}
                    <a id="pitch-pdf" href={pitch.pdf} download className={btn('line', 'sm')}>
                      <span>{espAdmin(locale).pitch.pdf}</span>
                    </a>
                    {canFollow ? (
                      <a id="pitch-pack" href={pitch.pack} className={btn('line', 'sm')}>
                        <span>{flow?.offered_pack ? espAdmin(locale).pitch.changePack : espAdmin(locale).pitch.choosePack}</span>
                      </a>
                    ) : null}
                  </span>
                </div>
              ) : null}
              <a id="prospect-card-pitch" href={pitchHref} className={btn('line', 'sm')}>
                <Ic3d name="megaphone" size={18} />
                <span>{t.admin3.commercial.openPitch}</span>
              </a>
            </>
          )}
        </Card>

        </PhoneFold>

        {/* ── 3. what it sells, and whether its space is ready ── */}
        <PhoneFold id="sells-fold" title={w.blocks.sells} state={sellsState} ai="shop">
        <Card id="activation" title={w.blocks.sells} ai="shop">
          {account && partner ? (
            <>
              <Facts
                items={[
                  { label: w.more.products, value: products ? fillText(w.products, { n: formatNumber(products) }) : w.sellsNone, href: `${here}?open=products` },
                  {
                    label: t.suppliers.leadsCount,
                    value: leads ? (
                      <span id="supplier-leads" className="num">
                        {formatNumber(leads.total)} · {t.suppliers.leadsRecent}: {formatNumber(leads.recent)}
                      </span>
                    ) : (
                      '—'
                    ),
                  },
                  ...(branches.length ? [{ label: t.suppliers.branchesCount, value: <span id="supplier-branches">{branches.map((b) => [b.label, govName(b.governorate_code)].filter(Boolean).join(' · ')).join('، ')}</span> }] : []),
                ]}
              />
              <ul id="activation-items" className="aa-checks">
                {items.map((i) => (
                  <li key={i.key} data-ok={i.ok ? 'yes' : 'no'}>
                    <Pill tone={i.ok ? 'ok' : 'bad'}>{i.ok ? t.common.yes : t.common.no}</Pill> {p.activation.items[i.key]}
                    {i.key === 'products' ? <small className="num"> ({formatNumber(partner.published_products)})</small> : null}
                  </li>
                ))}
              </ul>
              {activated ? <p className="aa-ok">{p.activation.done}</p> : null}
              {reason ? (
                <p id="partner-active" className="aa-ok">
                  {p.activity.active}: {reason === 'quote' ? p.activity.quote : p.activity.mission}
                </p>
              ) : activated ? (
                <p id="partner-not-active" className="ak-sub">
                  {p.activity.notYet}
                </p>
              ) : null}
              {isArchitect ? (
                <span className="aa-row">
                  {session.permissions.has('projects.missions') && partner.status === 'active' ? (
                    <a id="assign-mission" href={`${base}/missions?architecte=${partner.id}#new-mission`} className={btn('line', 'sm')}>
                      {p.activity.assign}
                    </a>
                  ) : null}
                  {has('projects.read') ? (
                    <Btn href={`${base}/missions?architecte=${partner.id}`} kind="quiet" size="sm">
                      {p.activity.missions}
                    </Btn>
                  ) : null}
                </span>
              ) : null}
            </>
          ) : (
            <>
              <p className="ak-sub">{p.activation.noPartner}</p>
              {invite && canFollow && action !== 'invite' ? (
                <Btn sheet="invite" kind="line" size="sm" ai="mail">
                  {w.main.invite}
                </Btn>
              ) : null}
            </>
          )}
        </Card>
        </PhoneFold>
      </Grid>

      {/* ── the daily sheets ── */}
      {prospect && canFollow ? (
        <Sheet id="call" title={w.sheets.call} kicker={name} closeLabel={v.close}>
          {script ? (
            <section id="script" className="aa-script">
              <blockquote dir="auto">«{script === 'supplier' ? p.script.supplier : p.script.architect}»</blockquote>
              <p className="ak-sub">
                <b>{p.script.confirm}</b> {script === 'supplier' ? p.script.supplierChecks : p.script.architectChecks}
              </p>
              {script === 'architect' ? <p className="ak-sub">{p.script.architectTerms}</p> : null}
              <p className="aa-late">{p.script.noPromise}</p>
            </section>
          ) : null}
          <form action={addProspectContactAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={prospect.id} />
            <FormGrid>
              <Field label={p.contacts.kind} wide>
                <Choice name="kind" label={p.contacts.kind} value="call" options={CONTACT_KINDS.map((k) => ({ value: k, label: p.contacts.kinds[k] }))} />
              </Field>
              <Field label={p.contacts.outcome} wide>
                <Choice name="outcome" label={p.contacts.outcome} value="reached" options={CONTACT_OUTCOMES.map((o) => ({ value: o, label: p.contacts.outcomes[o] }))} />
              </Field>
              <Field label={p.contacts.note} optional={t.common.optional} wide htmlFor="call-note">
                <Textarea id="call-note" name="note" maxLength={500} rows={2} />
              </Field>
              <Field label={p.nextStep} optional={t.common.optional} htmlFor="call-next">
                <Input id="call-next" name="next_step" maxLength={200} />
              </Field>
              <Field label={p.nextStepOn} optional={t.common.optional} htmlFor="call-next-on">
                <Input id="call-next-on" name="next_step_on" type="date" dir="ltr" min={today} />
              </Field>
            </FormGrid>
            <FormActions>
              <Submit kind="gold" pending={v.kit.saving}>
                {p.contacts.add}
              </Submit>
            </FormActions>
          </form>
        </Sheet>
      ) : null}

      {prospect && canFollow ? (
        <Sheet id="stage" title={w.sheets.stage} kicker={name} closeLabel={v.close}>
          <form action={setProspectStageAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={prospect.id} />
            <FormGrid>
              <Field label={t.common.status} wide htmlFor="prospect-stage">
                <Select id="prospect-stage" name="status" defaultValue={stage ?? 'new'}>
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
                </Select>
              </Field>
              <Field label={p.nextStep} optional={t.common.optional} htmlFor="stage-next">
                <Input id="stage-next" name="next_step" maxLength={200} defaultValue={prospect.next_step ?? ''} />
              </Field>
              <Field label={p.nextStepOn} optional={t.common.optional} htmlFor="stage-next-on">
                <Input id="stage-next-on" name="next_step_on" type="date" dir="ltr" defaultValue={prospect.next_step_on ?? ''} />
              </Field>
              <Field label={p.stage.postponedUntil} hint={p.statuses.postponed} htmlFor="stage-postponed">
                <Input id="stage-postponed" name="postponed_until" type="date" dir="ltr" min={today} defaultValue={prospect.postponed_until ?? ''} />
              </Field>
              <Field label={p.stage.refusalReason} hint={p.statuses.refused} htmlFor="stage-refusal">
                <Input id="stage-refusal" name="refusal_reason" maxLength={300} defaultValue={prospect.refusal_reason ?? ''} />
              </Field>
            </FormGrid>
            <FormActions>
              <Submit kind="gold" pending={v.kit.saving}>
                {p.stage.save}
              </Submit>
            </FormActions>
          </form>
        </Sheet>
      ) : null}

      {/* the invitation to its space: only a card that has no account yet */}
      {prospect && invite ? (
        <Sheet id="invite" title={w.sheets.invite} kicker={name} closeLabel={v.close}>
          <p className="ak-sub">{p.invite.hint}</p>
          {!canInvite(prospect) ? (
            <p>{p.invite.closed}</p>
          ) : (
            <>
              {invite.link ? (
                <div className="aa-invite">
                  {prospect.invited_at ? (
                    <small>
                      {p.invite.preparedOn} <span className="num">{formatDate(prospect.invited_at)}</span>
                    </small>
                  ) : null}
                  <b>{p.invite.message}</b>
                  <p id="invite-text" dir="auto">
                    {invite.text}
                  </p>
                  <p id="invite-link" dir="ltr" className="num">
                    {invite.link}
                  </p>
                  <span className="aa-row">
                    <CopyText text={invite.text} label={p.invite.copy} done={p.invite.copied} className={btn('line', 'sm')} />
                    {invite.wa ? (
                      <a id="invite-whatsapp" href={`https://wa.me/${invite.wa}?text=${encodeURIComponent(invite.text)}`} target="_blank" rel="noopener noreferrer" className={btn('line', 'sm')}>
                        {p.invite.whatsapp}
                      </a>
                    ) : (
                      <small>{p.invite.noPhone}</small>
                    )}
                    {prospect.email ? (
                      <a id="invite-email" href={`mailto:${prospect.email}?subject=${encodeURIComponent(p.invite.subject)}&body=${encodeURIComponent(invite.text)}`} className={btn('line', 'sm')}>
                        {p.invite.email}
                      </a>
                    ) : (
                      <small>{p.invite.noEmail}</small>
                    )}
                  </span>
                </div>
              ) : null}
              {canFollow ? (
                <form action={inviteProspectAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={prospect.id} />
                  <Submit kind={invite.link ? 'line' : 'gold'} size={invite.link ? 'sm' : 'md'} pending={v.kit.saving}>
                    {invite.link ? p.invite.again : p.invite.prepare}
                  </Submit>
                </form>
              ) : null}
            </>
          )}
        </Sheet>
      ) : null}

      {/* approve the pack it asked for: the account opens, the pack starts, the invoice goes out */}
      {account && flow?.waiting === 'pack_request' && canSubscribe ? <ApproveSheet locale={locale} t={t} account={account} subs={subs} packs={packs} /> : null}

      {open ? (
        <FileSection
          open={open}
          here={here}
          locale={locale}
          t={t}
          session={session}
          prospect={prospect}
          account={account}
          partner={partner}
          contacts={contacts}
          owners={owners}
          governorates={governorates}
          prospectBranches={prospectBranches}
          canFollow={canFollow}
        />
      ) : null}
    </>
  )
}

/**
 * Admin compact (manager 09/12/2026): a block folded on a phone under one line (its title and its state), and the plain
 * card as before once the cards sit side by side (styles/v4/admin-compact-partners.css, `.akp-pfold`). A link to an id
 * inside it opens it (the browser opens a closed <details> for its target).
 */
function PhoneFold({ id, title, state, ai, children }: { id: string; title: string; state: React.ReactNode; ai: string; children: React.ReactNode }) {
  return (
    <details id={id} className="akp-pfold">
      <summary>
        <Ic3d name={ai} size={22} />
        <b>{title}</b>
        <span>{state}</span>
      </summary>
      {children}
    </details>
  )
}
