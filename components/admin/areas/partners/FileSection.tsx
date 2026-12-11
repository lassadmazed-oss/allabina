import MapPicker from '@/components/MapPicker'
import { MailHistory } from '@/components/MailHistory'
import PartnerPackCard from '@/components/PartnerPackCard'
import { seesPartnerMoney } from '@/lib/partner-office'
import ProspectDirectoryCard from '@/components/ProspectDirectoryCard'
import SupplierFields from '@/components/SupplierFields'
import SupplierScope from '@/components/SupplierScope'
import { PriceStatusPill, PriceTag } from '@/components/price'
import { Empty, Field, FormActions, FormGrid, Input, Pill, Select, Sheet, Submit, Table, Textarea } from '@/components/admin/kit'
import { saveSupplierCardAction } from '@/lib/actions/carte'
import { createRequestAction } from '@/lib/actions/purchases'
import { addProspectBranchAction, linkProspectPartnerAction, removeProspectBranchAction, saveProspectCardAction } from '@/lib/actions/prospects'
import { removeSupplierZoneAction, saveSupplierAction, saveSupplierShowcaseAction, saveSupplierZoneAction, setSupplierCategoriesAction } from '@/lib/actions/suppliers'
import type { Session } from '@/lib/auth'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { carteText } from '@/lib/i18n/carte'
import { CARD_TERMS_MAX } from '@/lib/carte'
import { getProspectDirectory } from '@/lib/hasiba-data'
import { getProjectsForMissions } from '@/lib/mission-queries'
import { BRANCHES_MAX, BRANCH_ADDRESS_MAX, BRANCH_LABEL_MAX } from '@/lib/partner-profile'
import { TRADES, phoneLabel } from '@/lib/partners'
import { getPartnerQuoteRequests, type LinkedPartner, type Prospect, type ProspectContact } from '@/lib/prospect-queries'
import { PROSPECT_EXTRA_TRADES, PROSPECT_LIMITS, STAGE_TONE, contactSegments, isProspectStatus } from '@/lib/prospects'
import { getCategories, getUnits, type Governorate } from '@/lib/queries'
import { getScope } from '@/lib/supplier-scope'
import { sb } from '@/lib/supabase'
import type { OpenSection } from './file'
import type { Account } from './file-data'

/**
 * V4 (agent 4), screen 2: the partner file's rare sections, one at a time in a sheet opened from "more"
 * (`?open=<section>`). Only the section asked is read and rendered; closing goes back to the file.
 * Every form here is the one the old pages had (same action, same fields, same rights).
 */

type Props = {
  open: OpenSection
  here: string
  locale: Locale
  t: Dict
  session: Session
  prospect: Prospect | null
  account: Account | null
  partner: LinkedPartner | null
  contacts: readonly ProspectContact[]
  owners: readonly { id: string; full_name: string }[]
  governorates: readonly Governorate[]
  prospectBranches: readonly { id: string; label: string; address: string | null; governorate_code: string | null }[]
  canFollow: boolean
}

const TONE = { gold: 'gold', blue: 'info', amber: 'warn', gray: 'dim', green: 'ok', red: 'bad' } as const

export default async function FileSection(props: Props) {
  const { open, here, locale, t, account, prospect } = props
  const w = t.v4adminAreas.file
  const title = open === 'log' ? w.blocks.log : open === 'pack' ? w.packAll : w.more[open]
  const wide = open === 'products' || open === 'prices' || open === 'pack' || open === 'scope' || open === 'quotes'
  return (
    <Sheet id={`open-${open}`} title={title} kicker={account?.company_name ?? prospect?.company_name} closeLabel={t.v4admin.close} defaultOpen closeHref={here} size={wide ? 'wide' : 'md'} lazy={false}>
      <Body {...props} />
    </Sheet>
  )
}

async function Body({ open, here, locale, t, session, prospect, account, partner, contacts, owners, governorates, prospectBranches, canFollow }: Props) {
  const p = t.prospects
  const v = t.v4admin
  const id = account?.id ?? null
  const supplier = account
  const canManage = session.permissions.has('suppliers.file')
  const canApprove = session.permissions.has('suppliers.approve')
  const govName = (code: string | null) => (code ? nameOf(locale, governorates.find((g) => g.code === code)) : t.common.national)
  const hidden = (name: string, value: string) => <input type="hidden" name={name} value={value} />

  switch (open) {
    // ── the whole log (the file shows the last 4) ──
    case 'log':
      return contacts.length === 0 ? (
        <Empty ai="phone" title={t.v4adminAreas.file.logEmpty} />
      ) : (
        <ol className="aa-log">
          {contacts.map((c) => (
            <li key={c.id}>
              <b>{c.kind in p.contacts.kinds ? p.contacts.kinds[c.kind as keyof typeof p.contacts.kinds] : c.kind}</b>
              {c.kind === 'stage' && c.stage_to && isProspectStatus(c.stage_to) ? (
                <Pill tone={TONE[STAGE_TONE[c.stage_to]]}>{p.statuses[c.stage_to]}</Pill>
              ) : c.outcome ? (
                <Pill tone={c.outcome === 'reached' ? 'ok' : 'dim'}>{p.contacts.outcomes[c.outcome as 'reached' | 'no_answer']}</Pill>
              ) : null}
              <small>
                <span className="num">{formatDate(c.created_at)}</span>
                {c.author ? ` · ${c.author}` : c.kind === 'stage' ? ` · ${p.report.agents.signup}` : ''}
              </small>
              {c.note ? <span className="aa-log-note">{c.note}</span> : null}
            </li>
          ))}
        </ol>
      )

    // ── pack, subscriptions, invoices, notes: each by its own right ──
    case 'pack':
      return id && account ? (
        <PartnerPackCard
          supplier={{ id, ref: account.ref, status: account.status, trade: account.trade ?? 'materiaux', requested_pack: account.requested_pack ?? null, requested_period: account.requested_period ?? null }}
          rights={{ trade: canApprove, subscribe: session.permissions.has('suppliers.subscribe'), followup: session.permissions.has('suppliers.followup'), money: seesPartnerMoney(session.permissions) }}
          locale={locale}
          t={t}
        />
      ) : null

    // ── the account's details (who edits the file is not who opens the account) ──
    case 'identity':
      return id && supplier ? (
        <form action={saveSupplierAction}>
          {hidden('locale', locale)}
          {hidden('id', id)}
          <fieldset disabled={!canManage} className="aa-fieldset">
            <SupplierFields locale={locale} t={t} governorates={[...governorates]} values={supplier} french />
          </fieldset>
          {canManage ? (
            <FormActions>
              <Submit kind="gold" pending={v.kit.saving}>
                {t.common.save}
              </Submit>
            </FormActions>
          ) : null}
        </form>
      ) : null

    // ── the CRM card ──
    case 'card':
      return prospect ? (
        <section id="card">
          {canFollow ? (
            <form action={saveProspectCardAction}>
              {hidden('locale', locale)}
              {hidden('id', prospect.id)}
              <FormGrid>
                <Field label={p.name} wide htmlFor="pc-name">
                  <Input id="pc-name" name="company_name" required minLength={2} maxLength={PROSPECT_LIMITS.name} defaultValue={prospect.company_name} />
                </Field>
                <Field label={p.card.contactName} optional={t.common.optional} htmlFor="pc-contact">
                  <Input id="pc-contact" name="contact_name" maxLength={120} defaultValue={prospect.contact_name ?? ''} />
                </Field>
                <Field label={p.card.contactRole} optional={t.common.optional} htmlFor="pc-role">
                  <Input id="pc-role" name="contact_role" maxLength={80} defaultValue={prospect.contact_role ?? ''} />
                </Field>
                <Field label={p.phone} optional={t.common.optional} htmlFor="pc-phone">
                  <Input id="pc-phone" name="phone" inputMode="tel" dir="ltr" className="num" defaultValue={prospect.phone ?? ''} />
                </Field>
                <Field label={p.card.email} optional={t.common.optional} htmlFor="pc-email">
                  <Input id="pc-email" name="email" type="email" dir="ltr" defaultValue={prospect.email ?? ''} />
                </Field>
                <Field label={p.trade} optional={t.common.optional} htmlFor="pc-trade">
                  <Select id="pc-trade" name="trade" defaultValue={prospect.trade ?? ''}>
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
                  </Select>
                </Field>
                <Field label={p.owner} htmlFor="pc-owner">
                  <Select id="pc-owner" name="owner_id" defaultValue={prospect.owner_id ?? ''}>
                    <option value="">{p.noOwner}</option>
                    {owners.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.full_name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={p.card.governorate} optional={t.common.optional} htmlFor="pc-gov">
                  <Select id="pc-gov" name="governorate" defaultValue={prospect.governorate_code ?? ''}>
                    <option value="">—</option>
                    {governorates.map((g) => (
                      <option key={g.code} value={g.code}>
                        {nameOf(locale, g)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={p.source} optional={t.common.optional} htmlFor="pc-source">
                  <Input id="pc-source" name="source" maxLength={160} defaultValue={prospect.source ?? ''} />
                </Field>
                <Field label={p.card.coverage} optional={t.common.optional} wide>
                  <span className="aa-checkgrid">
                    {governorates.map((g) => (
                      <label key={g.code}>
                        <input type="checkbox" name="coverage" value={g.code} defaultChecked={prospect.coverage.includes(g.code)} />
                        {nameOf(locale, g)}
                      </label>
                    ))}
                  </span>
                </Field>
                <Field label={p.speciality} optional={t.common.optional} wide htmlFor="pc-speciality">
                  <Input id="pc-speciality" name="speciality" maxLength={PROSPECT_LIMITS.speciality} defaultValue={prospect.speciality ?? ''} />
                </Field>
                <Field label={p.address} optional={t.common.optional} htmlFor="pc-address">
                  <Input id="pc-address" name="address" maxLength={PROSPECT_LIMITS.address} defaultValue={prospect.address ?? ''} />
                </Field>
                <Field label={p.website} optional={t.common.optional} htmlFor="pc-website">
                  {/* a web address reads left to right, even in the Arabic form */}
                  <Input id="pc-website" name="website" dir="ltr" maxLength={PROSPECT_LIMITS.website} defaultValue={prospect.website ?? ''} />
                </Field>
                <Field label={p.note} optional={t.common.optional} wide htmlFor="pc-note">
                  <Textarea id="pc-note" name="note" maxLength={PROSPECT_LIMITS.note} rows={2} defaultValue={prospect.note ?? ''} />
                </Field>
              </FormGrid>
              <FormActions>
                <Submit kind="gold" pending={v.kit.saving}>
                  {p.card.save}
                </Submit>
              </FormActions>
            </form>
          ) : (
            <dl className="ak-facts">
              <div>
                <dt>{p.card.contactName}</dt>
                <dd>{prospect.contact_name ?? '—'}</dd>
              </div>
              <div>
                <dt>{p.phone}</dt>
                <dd className="num">{prospect.phone ? ltr(phoneLabel(prospect.phone)) : '—'}</dd>
              </div>
              <div>
                <dt>{p.card.governorate}</dt>
                <dd>{prospect.governorate_code ? govName(prospect.governorate_code) : '—'}</dd>
              </div>
              <div>
                <dt>{p.card.coverage}</dt>
                <dd>{prospect.coverage.map((c) => govName(c)).join(' · ') || '—'}</dd>
              </div>
            </dl>
          )}
          {/* the phone numbers the list came with: each one a call button, read left to right */}
          {prospect.source_contact ? (
            <p className="aa-source" dir="ltr">
              <small dir="auto">{p.sourceContact}</small>
              {contactSegments(prospect.source_contact).map((s, i) =>
                s.tel ? (
                  <a key={i} href={`tel:${s.tel}`} className="num">
                    {s.text}
                  </a>
                ) : (
                  <span key={i}>{s.text}</span>
                )
              )}
            </p>
          ) : null}
          {prospect.market_note ? (
            <p className="aa-source" dir="auto">
              <small>{p.marketNote}</small>
              {prospect.market_note}
            </p>
          ) : null}
        </section>
      ) : null

    // ── what it sells and where it delivers ──
    case 'scope': {
      if (!id) return null
      const [categories, scope] = await Promise.all([getCategories(), getScope(id)])
      const families = categories.filter((c) => !c.parent_id && (c.is_active || scope.categoryIds.includes(c.id)))
      return (
        <SupplierScope
          locale={locale}
          t={t}
          families={families}
          governorates={[...governorates]}
          categoryIds={scope.categoryIds}
          zones={scope.zones}
          editable={canManage}
          supplierId={id}
          actions={{ saveCategories: setSupplierCategoriesAction, saveZone: saveSupplierZoneAction, removeZone: removeSupplierZoneAction }}
          labels={{ categories: t.suppliers.categories, categoriesHint: t.suppliers.categoriesHint, zones: t.suppliers.zones, zonesHint: t.suppliers.zonesHint }}
        />
      )
    }

    // ── «شركاء اللّبنة»: the perk only the team writes, and the pin the partner sets and the team corrects ──
    case 'showcase':
      return id && supplier ? (
        <>
          <form id="vitrine-admin" action={saveSupplierShowcaseAction}>
            {hidden('locale', locale)}
            {hidden('id', id)}
            <p className="ak-sub">{t.shuraka.admin.lede}</p>
            <fieldset disabled={!canManage} className="aa-fieldset">
              <FormGrid>
                <Field label={t.shuraka.admin.label} hint={t.shuraka.admin.labelHint} htmlFor="perk-label">
                  <Input id="perk-label" name="perk_label" maxLength={60} defaultValue={(supplier.perk_label as string | null) ?? ''} />
                </Field>
                <Field label={t.shuraka.admin.labelFr} htmlFor="perk-label-fr">
                  <Input id="perk-label-fr" name="perk_label_fr" maxLength={60} dir="ltr" lang="fr" defaultValue={(supplier.perk_label_fr as string | null) ?? ''} />
                </Field>
                <Field label={t.shuraka.admin.text} hint={t.shuraka.admin.textHint} htmlFor="perk-text">
                  <Textarea id="perk-text" name="perk_text" maxLength={400} rows={3} defaultValue={(supplier.perk_text as string | null) ?? ''} />
                </Field>
                <Field label={t.shuraka.admin.textFr} htmlFor="perk-text-fr">
                  <Textarea id="perk-text-fr" name="perk_text_fr" maxLength={400} rows={3} dir="ltr" lang="fr" defaultValue={(supplier.perk_text_fr as string | null) ?? ''} />
                </Field>
              </FormGrid>
            </fieldset>
            <div id="pin" className="aa-pin">
              <b>{t.shuraka.admin.pinTitle}</b>
              <MapPicker idPrefix="a-pin" lat={supplier.lat === null || supplier.lat === undefined ? null : Number(supplier.lat)} lng={supplier.lng === null || supplier.lng === undefined ? null : Number(supplier.lng)} labels={t.shuraka.pin} disabled={!canManage} />
            </div>
            {canManage ? (
              <FormActions>
                <Submit kind="gold" pending={v.kit.saving}>
                  {t.common.save}
                </Submit>
              </FormActions>
            ) : null}
          </form>
          {/* «بطاقة اللّبنة» (11/12/2026): الشريك يحطّ تخفيضو من فضاءو، والفريق يصلّحو ولّا ينحّيه هنا (فارغ = ما يشاركش) */}
          <form id="card-admin" action={saveSupplierCardAction} className="aa-pin">
            {hidden('locale', locale)}
            {hidden('id', id)}
            <b>{carteText(locale).admin.file.title}</b>
            <p className="ak-sub">{carteText(locale).admin.file.hint}</p>
            <fieldset disabled={!canManage} className="aa-fieldset">
              <FormGrid>
                <Field label={carteText(locale).partner.discount} hint={carteText(locale).partner.discountHint} htmlFor="card-discount-admin">
                  <Input id="card-discount-admin" name="card_discount" inputMode="decimal" dir="ltr" maxLength={5} defaultValue={supplier.card_discount === null || supplier.card_discount === undefined ? '' : String(supplier.card_discount)} />
                </Field>
                <Field label={carteText(locale).partner.terms} htmlFor="card-terms-admin">
                  <Input id="card-terms-admin" name="card_terms" maxLength={CARD_TERMS_MAX} defaultValue={(supplier.card_terms as string | null) ?? ''} />
                </Field>
                <Field label={carteText(locale).partner.termsFr} htmlFor="card-terms-fr-admin">
                  <Input id="card-terms-fr-admin" name="card_terms_fr" maxLength={CARD_TERMS_MAX} dir="ltr" lang="fr" defaultValue={(supplier.card_terms_fr as string | null) ?? ''} />
                </Field>
              </FormGrid>
            </fieldset>
            {canManage ? (
              <FormActions>
                <Submit kind="gold" pending={v.kit.saving}>
                  {t.common.save}
                </Submit>
              </FormActions>
            ) : null}
          </form>
        </>
      ) : null

    // ── «عندك شي مقرّ آخر؟»: the CRM card's other addresses (companies and banks only) ──
    case 'branches':
      return prospect ? (
        <section id="branches">
          <p className="ak-sub">{p.branches.hint}</p>
          {prospectBranches.length === 0 ? (
            <p>{p.branches.none}</p>
          ) : (
            <ul id="prospect-branches" className="aa-log">
              {prospectBranches.map((b) => (
                <li key={b.id}>
                  <b>{b.label}</b>
                  <small>{[b.address, b.governorate_code ? govName(b.governorate_code) : null].filter(Boolean).join(' · ') || '—'}</small>
                  {canFollow ? (
                    <form action={removeProspectBranchAction}>
                      {hidden('locale', locale)}
                      {hidden('id', prospect.id)}
                      {hidden('branch_id', b.id)}
                      <Submit kind="danger" size="sm" pending={v.kit.saving}>
                        {p.branches.remove}
                      </Submit>
                    </form>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {canFollow && prospectBranches.length < BRANCHES_MAX ? (
            <form id="prospect-branch-add" action={addProspectBranchAction}>
              {hidden('locale', locale)}
              {hidden('id', prospect.id)}
              <FormGrid>
                <Field label={p.branches.label} htmlFor="pb-label">
                  <Input id="pb-label" name="label" required minLength={2} maxLength={BRANCH_LABEL_MAX} />
                </Field>
                <Field label={p.card.governorate} optional={t.common.optional} htmlFor="pb-gov">
                  <Select id="pb-gov" name="governorate_code" defaultValue="">
                    <option value="">—</option>
                    {governorates.map((g) => (
                      <option key={g.code} value={g.code}>
                        {nameOf(locale, g)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={p.branches.address} optional={t.common.optional} wide htmlFor="pb-address">
                  <Input id="pb-address" name="address" maxLength={BRANCH_ADDRESS_MAX} />
                </Field>
              </FormGrid>
              <FormActions>
                <Submit kind="gold" pending={v.kit.saving}>
                  {p.branches.add}
                </Submit>
              </FormActions>
            </form>
          ) : null}
        </section>
      ) : null

    // ── the catalogue materials it sells ──
    case 'products': {
      if (!id) return null
      type Product = { id: string; material_id: string; availability: string; lead_time_days: number | null; supplier_ref: string | null; materials: { ref: string; name_ar: string; name_fr: string } | null }
      const { data } = await sb()
        .from('supplier_products')
        .select('id, material_id, availability, lead_time_days, supplier_ref, materials(ref, name_ar, name_fr)')
        .eq('supplier_id', id)
        .order('created_at', { ascending: false })
        .limit(300)
      const rows = (data ?? []) as unknown as Product[]
      return (
        <Table
          cols={[
            { key: 'material', label: t.prices.material, phone: 'title' },
            { key: 'availability', label: t.portal.availability, phone: 'sub' },
            { key: 'lead', label: t.prices.leadTime, phone: 'meta', num: true },
            { key: 'ref', label: t.portal.myRef, phone: 'meta' },
          ]}
          rows={rows.map((x) => ({
            key: x.id,
            href: `/${locale}/admin/materiaux/${x.material_id}`,
            cells: {
              material: nameOf(locale, x.materials),
              availability: (t.prices.availability as Record<string, string>)[x.availability] ?? x.availability,
              lead: x.lead_time_days !== null ? formatNumber(x.lead_time_days) : '—',
              ref: x.supplier_ref ? ltr(x.supplier_ref) : '—',
            },
          }))}
          empty={<Empty ai="bricks" title={t.portal.emptyProducts} />}
        />
      )
    }

    // ── the prices it sent, and what was decided ──
    case 'prices': {
      if (!id || !session.permissions.has('prices.read')) return null
      type Price = { id: string; material_id: string; governorate_code: string | null; unit_code: string; amount: number; tax_mode: string; status: string; proposed_at: string; decision_note: string | null; materials: { name_ar: string; name_fr: string } | null }
      const [{ data }, units] = await Promise.all([
        sb()
          .from('material_prices')
          .select('id, material_id, governorate_code, unit_code, amount, tax_mode, status, proposed_at, decision_note, materials(name_ar, name_fr)')
          .eq('supplier_id', id)
          .order('proposed_at', { ascending: false })
          .limit(200),
        getUnits(),
      ])
      const rows = (data ?? []) as unknown as Price[]
      return (
        <>
          <p className="ak-sub">{t.prices.historyNote}</p>
          <Table
            cols={[
              { key: 'date', label: t.common.date, phone: 'meta', num: true },
              { key: 'material', label: t.prices.material, phone: 'title' },
              { key: 'amount', label: t.prices.amount, phone: 'sub' },
              { key: 'zone', label: t.prices.zone, phone: 'hide' },
              { key: 'status', label: t.common.status, phone: 'meta' },
              { key: 'note', label: t.prices.decisionNote, phone: 'hide' },
            ]}
            rows={rows.map((x) => ({
              key: x.id,
              href: `/${locale}/admin/materiaux/${x.material_id}`,
              tone: x.status === 'superseded' || x.status === 'refused' ? ('dim' as const) : undefined,
              cells: {
                date: formatDate(x.proposed_at),
                material: nameOf(locale, x.materials),
                amount: <PriceTag amount={x.amount} unit={x.unit_code} tax={x.tax_mode} locale={locale} units={units} />,
                zone: govName(x.governorate_code),
                status: <PriceStatusPill status={x.status} t={t} />,
                note: x.decision_note ?? '',
              },
            }))}
            empty={<Empty ai="pricetag" title={t.prices.historyEmpty} />}
          />
        </>
      )
    }

    // ── the e-mails sent to it from the platform ──
    case 'emails':
      return id ? <MailHistory supplierId={id} t={t} /> : null

    // ── price requests: «النشط جاوب على طلب سعر» ──
    case 'quotes': {
      if (!partner) return null
      const canSeeQuotes = session.permissions.has('purchases.read')
      const canAskQuote = session.permissions.has('purchases.request')
      const [quoteRequests, quoteProjects] = await Promise.all([canSeeQuotes ? getPartnerQuoteRequests(partner.id) : Promise.resolve([]), canAskQuote ? getProjectsForMissions() : Promise.resolve([])])
      return (
        <section id="quotes">
          <p className="ak-sub">{p.quotes.hint}</p>
          {canSeeQuotes ? (
            quoteRequests.length === 0 ? (
              <p>{p.quotes.none}</p>
            ) : (
              <ul id="quote-requests" className="aa-log">
                {quoteRequests.map((q) => (
                  <li key={q.id}>
                    <a href={`/${locale}/admin/achats/${q.id}`} className="num">
                      {ltr(q.ref)}
                    </a>
                    {q.project_ref ? <small className="num">{ltr(q.project_ref)}</small> : null}
                    <small>{t.purchases.requestStatus[q.status as keyof typeof t.purchases.requestStatus] ?? q.status}</small>
                    {q.quote ? (
                      <Pill tone={q.quote.status === 'accepted' ? 'ok' : q.quote.status === 'declined' ? 'dim' : 'info'}>{p.quotes.answers[q.quote.status as keyof typeof p.quotes.answers] ?? q.quote.status}</Pill>
                    ) : (
                      <Pill tone="warn">{p.quotes.answers.none}</Pill>
                    )}
                    <span className="aa-log-note" dir="auto">
                      {q.reason}
                    </span>
                  </li>
                ))}
              </ul>
            )
          ) : null}
          {canAskQuote && partner.status === 'active' && (
            <form id="ask-quote" action={createRequestAction}>
              {hidden('locale', locale)}
              <input type="hidden" name="supplier_id" value={partner.id} />
              <input type="hidden" name="back" value={`${here}?open=quotes`} />
              <b>{p.quotes.newTitle}</b>
              <FormGrid>
                <Field label={p.quotes.project} htmlFor="ask-quote-project">
                  <Select id="ask-quote-project" name="project_id" required defaultValue="">
                    <option value="">—</option>
                    {quoteProjects.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.ref} · {x.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={t.purchases.neededBy} optional={t.common.optional} htmlFor="ask-quote-needed">
                  <Input id="ask-quote-needed" name="needed_by" type="date" dir="ltr" />
                </Field>
                <Field label={t.purchases.reason} wide hint={p.quotes.newHint} htmlFor="ask-quote-reason">
                  <Input id="ask-quote-reason" name="reason" required minLength={3} maxLength={500} defaultValue={`${p.quotes.reasonDefault} ${partner.company_name}`} />
                </Field>
              </FormGrid>
              <FormActions>
                <Submit kind="gold" pending={v.kit.saving}>
                  {p.quotes.submit}
                </Submit>
              </FormActions>
            </form>
          )}
        </section>
      )
    }

    // ── «دليل الشركات»: shown in /annuaire or not, never with a phone or a price ──
    case 'directory': {
      if (!prospect) return null
      const directory = await getProspectDirectory(prospect.id)
      return directory ? <ProspectDirectoryCard locale={locale} t={t} prospectRef={prospect.ref} data={directory} canManage={canFollow} /> : null
    }

    // ── link the card to an account that signed up alone (FRN-…) ──
    case 'link':
      return prospect ? (
        <form action={linkProspectPartnerAction}>
          {hidden('locale', locale)}
          {hidden('id', prospect.id)}
          <p className="ak-sub">{t.v4adminAreas.file.more.linkHint}</p>
          <FormGrid>
            <Field label={p.activation.partnerRef} htmlFor="link-ref">
              <Input id="link-ref" name="partner_ref" dir="ltr" className="num" defaultValue={partner?.ref ?? ''} placeholder="FRN-0000" disabled={!canFollow} />
            </Field>
          </FormGrid>
          {canFollow ? (
            <FormActions>
              <Submit kind="gold" pending={v.kit.saving}>
                {partner ? `${p.activation.link} / ${p.activation.unlink}` : p.activation.link}
              </Submit>
            </FormActions>
          ) : null}
        </form>
      ) : null
  }
}
