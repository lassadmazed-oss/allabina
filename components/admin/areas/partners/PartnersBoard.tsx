import AddProspectForm from '@/components/AddProspectForm'
import SupplierFields from '@/components/SupplierFields'
import { BulkForm, Btn, Choice, Chips, Empty, Field, FormActions, FormGrid, MoreItem, Notice, PageHead, Pager, Pill, Search, Section, Select, Sheet, Stat, Stats, Submit, Table, Tabs, Textarea, withParam, type Row, type Tone } from '@/components/admin/kit'
import { assignProspectsAction } from '@/lib/actions/prospects'
import { saveSupplierAction } from '@/lib/actions/suppliers'
import { setProApplicationStatusAction } from '@/lib/actions/pros'
import type { Session } from '@/lib/auth'
import { countArticlesToDecide } from '@/lib/choice-queries'
import { fileImage } from '@/lib/file-image'
import { formatDate, ltr, yearsWord } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { getPacks } from '@/lib/partner-queries'
import { TRADES, isTrade, phoneLabel } from '@/lib/partners'
import { countNewProApplications, getProApplications } from '@/lib/pro-queries'
import { GROUP_TRADE, PROSPECT_EXTRA_TRADES, PROSPECT_GROUPS, PROSPECT_STATUSES, isProspectExtraTrade, isProspectGroup, isProspectStatus, prospectGroup, type ProspectGroup } from '@/lib/prospects'
import { PRO_STATUSES, isCraft, isProStatus } from '@/lib/pros'
import { getGovernorates } from '@/lib/queries'
import { tunisToday } from '@/lib/sites'
import { BOARD_TABS, addProspectErrors, boardView, extraFilters, fileHref, isBoardTab, isLate, isStale, isTodo, staleBefore, type BoardTab, type FlowRow } from './board'
import { getBoardOwners, getFlowRows, getLogos, getOwnerNames } from './data'
import FlowDots from './FlowDots'
import Fit from '@/components/admin/kit/Fit'
import '@/styles/v4/admin-compact-partners.css'

/**
 * V4 (agent 4), screen 1: the Partners board (/admin/fournisseurs). It replaces four lists that showed the same companies
 * (the CRM, the approval queue, the pack requests, the craftsmen applications): one list, its tabs are the 5 steps,
 * "to handle" tiles on top, one main action (add a company), the rest behind "more".
 */

export const PAGE_SIZE = 50

/** a family's 3D icon, when a company has no logo yet */
const GROUP_ICON: Record<ProspectGroup, string> = { societes: 'shop', architectes: 'blueprint', interieur: 'sofa', genie_civil: 'crane', topographes: 'compass' }

const STEP_TONE: Partial<Record<string, Tone>> = { pack_request: 'gold', invoice: 'warn' }

/** the board's address; `categorie`, `wilaya`, `responsable`, `source` and `statut` keep the CRM list's names, so its links still work */
export type BoardParams = {
  tab?: string
  todo?: string
  groupe?: string
  moi?: string
  q?: string
  page?: string
  open?: string
  ok?: string
  err?: string
  categorie?: string
  wilaya?: string
  responsable?: string
  source?: string
  statut?: string
  /** the applications' own filter (new, contacted, accepted, refused) */
  etat?: string
}

export default async function PartnersBoard({ locale, t, session, sp }: { locale: Locale; t: Dict; session: Session; sp: BoardParams }) {
  const w = t.v4adminAreas.board
  const f = t.v4adminAreas.flow
  const v = t.v4admin
  const base = `/${locale}/admin`
  const path = `${base}/fournisseurs`
  const has = (p: string) => session.permissions.has(p)
  const canManage = session.permissions.has('suppliers.followup')
  /** opening a partner's account straight away (the old list's "new supplier" form), behind "more" */
  const canFile = session.permissions.has('suppliers.file')
  const today = tunisToday()

  const todo = isTodo(sp.todo) ? sp.todo : null
  const tab: BoardTab = isBoardTab(sp.tab) ? sp.tab : 'candidate'
  const group = sp.groupe && isProspectGroup(sp.groupe) ? sp.groupe : null
  const mine = sp.moi === '1' ? session.userId : null
  const q = (sp.q ?? '').slice(0, 80)
  const trade = sp.categorie?.slice(0, 40) || null
  const wilaya = sp.wilaya && /^\d{2}$/.test(sp.wilaya) ? sp.wilaya : null
  const owner = sp.responsable === 'aucun' ? 'none' : sp.responsable && /^[0-9a-f-]{36}$/.test(sp.responsable) ? sp.responsable : null
  const source = sp.source?.slice(0, 160) || null
  const stage = sp.statut && isProspectStatus(sp.statut) ? sp.statut : null
  const nFilters = extraFilters({ trade, wilaya, owner, source, stage })
  const params = sp as Record<string, string | undefined>
  /** what the search and the Filters sheet carry along, so one doesn't drop the other */
  const kept = (names: readonly (keyof BoardParams)[]) =>
    names.map((k) => (sp[k] ? <input key={k} type="hidden" name={k} value={sp[k]} /> : null))

  // speed (11/12/2026): the page shown is worked out as soon as the rows are there, and its logos and owner names are
  // read right then, without waiting for the counters and lists (one wave less). Same rows, same order, same page.
  const shownRead = getFlowRows().then((rows) => {
    const view = boardView(rows, { tab, todo: todo === 'applications' ? null : todo, group, mine, q, trade, wilaya, owner, source, stage }, today)
    // a page past the end opens the last one (the CRM list did the same)
    const pageCount = Math.max(1, Math.ceil(view.shown.length / PAGE_SIZE))
    const page = Math.min(pageCount, Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1))
    return { rows, view, pageCount, page, shown: view.shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) }
  })
  const picsRead = shownRead.then(({ shown }) =>
    Promise.all([
      getLogos(shown.map((r) => r.supplier_id).filter((x): x is string => !!x)),
      getOwnerNames(shown.map((r) => r.owner_id).filter((x): x is string => !!x)),
    ]),
  )
  const [{ rows, view, pageCount, page, shown }, [logos, ownerNames], governorates, articles, applicationsNew, owners, packs] = await Promise.all([
    shownRead,
    picsRead,
    getGovernorates(),
    has('suppliers.content') ? countArticlesToDecide() : Promise.resolve(0),
    countNewProApplications(),
    getBoardOwners(),
    getPacks(false),
  ])
  const packName = (code: string) => nameOf(locale, packs.find((x) => x.code === code)) || code
  const sources = [...new Set(rows.map((r) => r.source).filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b))
  const trades = [...new Set(rows.filter((r) => r.trade && (!group || prospectGroup(r.trade) === group)).map((r) => r.trade as string))]
  /** a stage or a "to handle" tile replaces the tabs */
  const focus = stage ? t.prospects.statuses[stage] : todo && todo !== 'applications' ? w.todo[todo] : null
  const showAllHref = stage ? withParam(path, params, 'statut', null) : path

  const govName = (code: string | null) => (code ? nameOf(locale, governorates.find((g) => g.code === code)) : '')
  const tradeName = (code: string | null) =>
    !code ? '' : isTrade(code) ? t.partners.trades[code] : isProspectExtraTrade(code) ? t.prospects.extraTrades[code] : code

  const company = (r: FlowRow) => {
    const logo = r.supplier_id ? logos.get(r.supplier_id) : undefined
    const icon = GROUP_ICON[prospectGroup(r.trade)]
    return (
      <span className="aa-co">
        <span className="aa-co-pic">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element -- the partner's own logo, small and lazy
            <img {...fileImage(`/api/files/partner/${logo}`, 'thumb')} width={38} height={38} alt="" loading="lazy" decoding="async" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- the design's 3D icon for the family
            <img className="aa-co-ic" src={`/ds/icons/ai/${icon}-64.webp`} width={28} height={28} alt="" loading="lazy" decoding="async" />
          )}
        </span>
        <span className="aa-co-txt">
          <b>{r.company_name}</b>
          <small className="num">{ltr(r.supplier_ref ?? r.prospect_ref ?? '')}</small>
        </span>
      </span>
    )
  }

  const before = staleBefore(today)
  const tableRows: Row[] = shown.map((r) => {
    const late = isLate(r, today)
    const stale = isStale(r, before)
    const tags = [
      r.waiting ? (
        <Pill key="w" tone={STEP_TONE[r.waiting] ?? 'dim'}>
          {/* the pack the company chose in "open your company" */}
          {r.waiting === 'pack_request' && r.requested_pack ? `${f.waiting.pack_request}: ${packName(r.requested_pack)}` : f.waiting[r.waiting]}
        </Pill>
      ) : null,
      r.email_unconfirmed ? (
        <Pill key="e" tone="warn">
          {t.suppliers.emailUnconfirmed}
        </Pill>
      ) : null,
      r.flow_step === 'live' && r.free ? (
        <Pill key="f" tone="dim">
          {f.free}
        </Pill>
      ) : null,
      r.renewal_on ? (
        <Pill key="r" tone="warn">
          {f.renewal.replace('{date}', formatDate(r.renewal_on))}
        </Pill>
      ) : null,
    ].filter(Boolean)
    return {
      key: r.prospect_id ?? r.supplier_id ?? r.company_name,
      href: fileHref(base, r),
      tone: late ? 'warn' : r.waiting === 'pack_request' ? 'gold' : undefined,
      select: canManage && r.prospect_id ? r.prospect_id : undefined,
      cells: {
        company: company(r),
        step: (
          <>
            <FlowDots step={r.flow_step} exit={r.flow_exit} words={f} />
            {tags.length ? <span className="aa-tags">{tags}</span> : null}
          </>
        ),
        next: (
          <span className={`aa-next${late ? ' aa-next--late' : ''}`}>
            <span>{r.next_step ?? w.noNext}</span>
            {r.next_step_on ? (
              <small className="num">
                {formatDate(r.next_step_on)}
                {late ? ` · ${w.lateTag}` : ''}
              </small>
            ) : null}
            {stale ? <small>{r.last_contact_at ? w.lastContact.replace('{date}', formatDate(r.last_contact_at)) : w.neverContacted}</small> : null}
          </span>
        ),
        owner: r.owner_id ? (ownerNames.get(r.owner_id) ?? '') : w.noOwner,
        where: [tradeName(r.trade), govName(r.governorate_code)].filter(Boolean).join(' · '),
      },
    }
  })

  const cols = [
    { key: 'company', label: w.cols.company, phone: 'title' as const },
    { key: 'step', label: w.cols.step, phone: 'sub' as const, width: '9rem' },
    { key: 'next', label: w.cols.next, phone: 'meta' as const },
    { key: 'owner', label: w.cols.owner, phone: 'meta' as const, width: '9rem' },
    { key: 'where', label: w.cols.where, phone: 'hide' as const },
  ]

  const tabLabel = (x: BoardTab) => (x === 'exits' ? w.exitsTab : f.steps[x])
  const groupChips = [
    { href: withParam(path, params, 'groupe', null), label: v.kit.all, on: !group },
    ...PROSPECT_GROUPS.map((g) => ({ href: withParam(path, params, 'groupe', g), label: t.prospects.groups[g], on: group === g })),
    { href: withParam(path, params, 'moi', mine ? null : '1'), label: w.mine, on: !!mine },
  ]

  // the list scrolls in its own box: the title, the filters and the counts above it stay put (admin compact, part B)
  const table = (
    <Fit className="ak-fit--card ak-fit--duo" label={focus ?? tabLabel(tab)} min={260}>
      <Table
        cols={cols}
        rows={tableRows}
        caption={focus ?? tabLabel(tab)}
        selectLabel={v.kit.select}
        empty={<Empty ai="handshake" title={w.empty} text={w.emptyHint} action={canManage ? <Btn sheet="new-company" kind="gold">{w.add}</Btn> : undefined} />}
      />
    </Fit>
  )

  return (
    <>
      <PageHead
        title={w.title}
        action={canManage ? <Btn sheet="new-company" kind="gold" ai="handshake">{w.add}</Btn> : undefined}
        more={
          <>
            <MoreItem href={`${base}/prospection/presentation`} ai="megaphone" label={w.more.pitch} hint={w.more.pitchHint} />
            <MoreItem href={`${base}/prospection/rapport`} ai="roadmap" label={w.more.report} hint={w.more.reportHint} />
            <MoreItem href={`${base}/prospection/ouverture`} ai="flag" label={t.opening.link} hint={w.more.openingHint} />
            {has('suppliers.content') ? <MoreItem href={`${base}/choix`} ai="shop" label={articles ? `${w.todo.articles} · ${articles}` : w.todo.articles} hint={w.todoHint.articles} /> : null}
            {canManage ? <MoreItem href={`${base}/prospection/import`} ai="upload" label={w.more.import} hint={w.more.importHint} /> : null}
            {canFile ? <MoreItem href={withParam(path, params, 'open', 'new-partner')} ai="key" label={w.more.direct} hint={w.more.directHint} /> : null}
            {has('projects.read') ? <MoreItem href={`${base}/prestataires`} ai="magnifier" label={w.more.labs} hint={w.more.labsHint} /> : null}
            {/* سلّة الشركاء (09/12/2026): تختار برشا شركاء وتحطّهم في السلّة */}
            {has('suppliers.delete') ? <MoreItem href={`${base}/fournisseurs/supprimer`} ai="toolbox" label={t.trash.partners.pickTitle} hint={t.trash.partners.deletePartnerHint} /> : null}
          </>
        }
        moreLabel={v.more}
        closeLabel={v.close}
      >
        {/* admin compact (owner 08/12/2026, part B): the search, the filters and the groups on ONE row */}
        <div className="ak-filterbar">
        <div className="aa-search">
          <Search
            action={path}
            q={q}
            placeholder={w.searchHint}
            label={w.search}
            keep={{
              groupe: group ?? undefined,
              moi: mine ? '1' : undefined,
              tab: sp.tab && isBoardTab(sp.tab) ? sp.tab : undefined,
              todo: sp.todo,
              categorie: sp.categorie,
              wilaya: sp.wilaya,
              responsable: sp.responsable,
              source: sp.source,
              statut: sp.statut,
            }}
          />
          <Btn sheet="filters" kind={nFilters ? 'primary' : 'quiet'} size="sm">
            {nFilters ? `${v.kit.filters} · ${nFilters}` : v.kit.filters}
          </Btn>
        </div>
        <Chips label={w.groupsLabel} items={groupChips} />
        </div>
      </PageHead>

      <Notice ok={sp.ok} err={sp.err} t={t} />

      <div className="akb-tiles">
      <Stats label={w.todoLabel}>
        <Stat value={view.todo.packs} label={w.todo.packs} hint={w.todoHint.packs} ai="handshake" tone={view.todo.packs ? 'gold' : undefined} href={withParam(path, {}, 'todo', 'packs')} />
        <Stat value={view.todo.late} label={w.todo.late} hint={w.todoHint.late} ai="stopwatch" tone={view.todo.late ? 'warn' : undefined} href={withParam(path, {}, 'todo', 'late')} />
        <Stat value={view.todo.stale} label={w.todo.stale} hint={w.todoHint.stale} ai="phone" tone={view.todo.stale ? 'warn' : undefined} href={withParam(path, {}, 'todo', 'stale')} />
        {/* owner 10/12/2026: «make the email necessary» — the accounts without one, to call */}
        <Stat value={view.todo.noemail} label={w.todo.noemail} hint={w.todoHint.noemail} ai="mail" tone={view.todo.noemail ? 'warn' : undefined} href={withParam(path, {}, 'todo', 'noemail')} />
        <Stat value={applicationsNew} label={w.todo.applications} hint={w.todoHint.applications} ai="hardhat" href={withParam(path, {}, 'todo', 'applications')} />
      </Stats>
      </div>

      {todo === 'applications' ? (
        <Applications locale={locale} t={t} canManage={canManage} path={path} sp={sp} />
      ) : (
        <>
          {focus ? null : (
            <Tabs
              label={w.tabsLabel}
              items={BOARD_TABS.map((x) => ({ href: withParam(path, params, 'tab', x === 'candidate' ? null : x), label: tabLabel(x), count: view.tabs[x], on: x === tab }))}
            />
          )}
          <Section title={focus ?? undefined} action={focus ? <Btn href={showAllHref} kind="quiet" size="sm">{w.showAll}</Btn> : undefined}>
          {canManage && tableRows.some((r) => r.select) ? (
            <BulkForm
              words={{ selected: v.kit.selected, clear: v.kit.clear, selectAll: v.kit.selectAll }}
              bar={
                <span className="aa-assign">
                  <Select name="owner_id" aria-label={w.assignTo} defaultValue={session.userId}>
                    <option value="">{w.noOwner}</option>
                    {owners.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.full_name}
                      </option>
                    ))}
                  </Select>
                  <Submit formAction={assignProspectsAction} size="sm" kind="gold" pending={v.kit.saving}>
                    {w.assign}
                  </Submit>
                </span>
              }
            >
              <input type="hidden" name="locale" value={locale} />
              {/* the CRM's action sends you back to its list, which opens this board with the same filters */}
              <input type="hidden" name="back" value={withParam(`${base}/prospection`, params, 'page', page > 1 ? String(page) : null)} />
              {table}
            </BulkForm>
          ) : (
            table
          )}
          </Section>
          <Pager page={page} hasNext={page < pageCount} hrefOf={(n) => withParam(path, params, 'page', n > 1 ? String(n) : null)} words={v.kit} />
        </>
      )}

      {canManage ? (
        <Sheet id="new-company" title={w.addTitle} kicker={w.title} closeLabel={v.close}>
          <p className="ak-sub">{w.addHint}</p>
          <AddProspectForm
            locale={locale}
            defaultTrade={GROUP_TRADE[group ?? 'societes']}
            trades={[...TRADES.map((code) => ({ code, name: t.partners.trades[code] })), ...PROSPECT_EXTRA_TRADES.map((code) => ({ code, name: t.prospects.extraTrades[code] }))]}
            governorates={governorates.map((g) => ({ code: g.code, name: nameOf(locale, g) }))}
            w={{
              name: t.prospects.name,
              trade: t.prospects.trade,
              phone: t.prospects.phone,
              email: t.prospects.card.email,
              contactName: t.prospects.card.contactName,
              governorate: t.prospects.card.governorate,
              source: t.prospects.source,
              speciality: t.prospects.speciality,
              note: t.prospects.note,
              optional: t.common.optional,
              add: t.prospects.add,
              dupTitle: t.prospects.duplicates.title,
              dupHint: t.prospects.duplicates.hint,
              dupProspect: t.prospects.duplicates.prospect,
              dupPartner: t.prospects.duplicates.partner,
              dupConfirm: t.prospects.duplicates.confirm,
            }}
            errors={addProspectErrors(t.err)}
          />
        </Sheet>
      ) : null}

      <Sheet id="filters" title={v.kit.filters} kicker={w.title} closeLabel={v.close}>
        <form action={path} role="search">
          {kept(['groupe', 'moi', 'q', 'tab', 'todo'])}
          <FormGrid>
            <Field label={t.v4adminAreas.file.stage} htmlFor="f-statut">
              <Select id="f-statut" name="statut" defaultValue={stage ?? ''}>
                <option value="">{t.prospects.filters.any}</option>
                {PROSPECT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t.prospects.statuses[s]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t.prospects.filters.trade} htmlFor="f-categorie">
              <Select id="f-categorie" name="categorie" defaultValue={trade ?? ''}>
                <option value="">{t.prospects.filters.any}</option>
                {trades.map((code) => (
                  <option key={code} value={code}>
                    {tradeName(code)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t.prospects.filters.governorate} htmlFor="f-wilaya">
              <Select id="f-wilaya" name="wilaya" defaultValue={wilaya ?? ''}>
                <option value="">{t.prospects.filters.any}</option>
                {governorates.map((g) => (
                  <option key={g.code} value={g.code}>
                    {nameOf(locale, g)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t.prospects.filters.owner} htmlFor="f-responsable">
              <Select id="f-responsable" name="responsable" defaultValue={owner === 'none' ? 'aucun' : (owner ?? '')}>
                <option value="">{t.prospects.filters.any}</option>
                <option value="aucun">{t.prospects.noOwner}</option>
                {owners.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.full_name}
                  </option>
                ))}
              </Select>
            </Field>
            {sources.length ? (
              <Field label={t.prospects.filters.source} htmlFor="f-source" wide>
                <Select id="f-source" name="source" defaultValue={source ?? ''}>
                  <option value="">{t.prospects.filters.any}</option>
                  {sources.map((x) => (
                    <option key={x} value={x}>
                      {x}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : null}
          </FormGrid>
          <FormActions>
            <Btn type="submit" kind="gold">
              {t.prospects.filters.apply}
            </Btn>
            {nFilters ? (
              <Btn href={withParam(path, { groupe: sp.groupe, moi: sp.moi, q: sp.q, tab: sp.tab, todo: sp.todo }, 'page', null)} kind="quiet">
                {t.prospects.filters.reset}
              </Btn>
            ) : null}
          </FormActions>
        </form>
      </Sheet>

      {canFile && sp.open === 'new-partner' && todo !== 'applications' ? (
        <Sheet id="new-partner" title={w.more.direct} kicker={w.title} closeLabel={v.close} defaultOpen closeHref={withParam(path, params, 'open', null)}>
          <p className="ak-sub">{w.more.directHint}</p>
          <form action={saveSupplierAction}>
            <input type="hidden" name="locale" value={locale} />
            <SupplierFields locale={locale} t={t} governorates={governorates} compact />
            <FormActions>
              <Submit kind="gold" pending={v.kit.saving}>
                {t.common.add}
              </Submit>
            </FormActions>
          </form>
        </Sheet>
      ) : null}
    </>
  )
}

/** the craftsmen's applications (today's /admin/candidatures), as one list; a row opens its decision in the sheet */
async function Applications({ locale, t, canManage, path, sp }: { locale: Locale; t: Dict; canManage: boolean; path: string; sp: BoardParams }) {
  const a = t.v4adminAreas.apps
  const p = t.pros
  const v = t.v4admin
  const only = sp.etat && isProStatus(sp.etat) ? sp.etat : undefined
  const params = { todo: 'applications', etat: only }
  const [apps, governorates] = await Promise.all([getProApplications({ status: only }), getGovernorates()])
  const tone = { new: 'gold', contacted: 'info', accepted: 'ok', refused: 'dim' } as const
  const craftOf = (x: (typeof apps)[number]) => (x.craft === 'autre' && x.craft_other ? x.craft_other : isCraft(x.craft) ? p.crafts[x.craft] : x.craft)
  const open = sp.open ? apps.find((x) => x.id === sp.open) : undefined

  return (
    <Section title={a.title} action={<Btn href={path} kind="quiet" size="sm">{t.v4adminAreas.board.showAll}</Btn>}>
      <Chips
        label={t.common.status}
        items={[
          { href: withParam(path, params, 'etat', null), label: v.kit.all, on: !only },
          ...PRO_STATUSES.map((s) => ({ href: withParam(path, params, 'etat', s), label: p.statuses[s], on: s === only })),
        ]}
      />
      <Fit className="ak-fit--card ak-fit--duo" label={a.title} min={260}>
      <Table
        cols={[
          { key: 'name', label: a.cols.name, phone: 'title' },
          { key: 'craft', label: a.cols.craft, phone: 'sub' },
          { key: 'where', label: a.cols.where, phone: 'meta' },
          { key: 'since', label: a.cols.since, phone: 'meta', num: true },
          { key: 'status', label: a.cols.status, phone: 'meta' },
        ]}
        rows={apps.slice(0, 100).map((x) => {
          const state = isProStatus(x.status) ? x.status : 'new'
          return {
            key: x.id,
            href: withParam(path, params, 'open', x.id),
            tone: state === 'new' ? 'gold' : undefined,
            cells: {
              name: x.full_name,
              craft: craftOf(x),
              where: x.governorate_code ? nameOf(locale, governorates.find((g) => g.code === x.governorate_code)) : '',
              since: formatDate(x.created_at),
              status: <Pill tone={tone[state]}>{p.statuses[state]}</Pill>,
            },
          }
        })}
        empty={<Empty ai="hardhat" title={a.empty} />}
      />
      </Fit>
      {open ? (
        <Sheet id="application" title={open.full_name} kicker={a.sheetTitle} closeLabel={v.close} defaultOpen closeHref={withParam(path, params, 'open', null)}>
          <p className="ak-sub">
            {craftOf(open)}
            {open.experience_years !== null ? ` · ${a.years.replace('{n}', String(open.experience_years)).replace('{unit}', yearsWord(locale, open.experience_years))}` : ''}
          </p>
          <p>
            <a href={`tel:${open.phone}`} className="num">
              {ltr(phoneLabel(open.phone))}
            </a>
            {open.email ? (
              <>
                {' · '}
                <a href={`mailto:${open.email}`} className="num">
                  {ltr(open.email)}
                </a>
              </>
            ) : null}
          </p>
          <p style={{ whiteSpace: 'pre-line' }}>{open.about}</p>
          {open.has_cv ? (
            <Btn href={`/api/files/candidature/${open.id}`} kind="line" size="sm">
              {a.cv}
            </Btn>
          ) : null}
          {canManage ? (
            <form action={setProApplicationStatusAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="id" value={open.id} />
              <FormGrid>
                <Field label={t.common.status} wide>
                  <Choice name="status" label={t.common.status} value={isProStatus(open.status) ? open.status : 'new'} options={PRO_STATUSES.map((s) => ({ value: s, label: p.statuses[s] }))} />
                </Field>
                <Field label={p.note} wide optional={t.common.optional}>
                  <Textarea name="note" maxLength={500} defaultValue={open.note ?? ''} />
                </Field>
              </FormGrid>
              <FormActions>
                <Submit kind="gold" pending={v.kit.saving}>
                  {a.decide}
                </Submit>
              </FormActions>
            </form>
          ) : null}
        </Sheet>
      ) : null}
    </Section>
  )
}
