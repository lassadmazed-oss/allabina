import Link from 'next/link'
import PartnerPackCard from '@/components/PartnerPackCard'
import { MailHistory, SheetActions, SheetMailResult } from '@/components/MailHistory'
import { notFound } from 'next/navigation'
import { PriceStatusPill, PriceTag } from '@/components/price'
import MapPicker from '@/components/MapPicker'
import SupplierFields from '@/components/SupplierFields'
import SupplierScope from '@/components/SupplierScope'
import { Card, Empty, Flash, PageHeader, Pill, btnDanger, btnGhost, btnPrimary, tdCls, type Tone } from '@/components/ui'
import {
  removeSupplierZoneAction,
  saveSupplierAction,
  saveSupplierShowcaseAction,
  saveSupplierZoneAction,
  setSupplierCategoriesAction,
  rejectSupplierAction,
  setSupplierStatusAction,
  verifySupplierAction,
} from '@/lib/actions/suppliers'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { countLeads, getPartnerBranches } from '@/lib/partner-queries'
import { getCategories, getGovernorates, getUnits } from '@/lib/queries'
import { getScope } from '@/lib/supplier-scope'
import { sb } from '@/lib/supabase'

// عنوان القسم، لا اسم الشركة: العنوان يُحسب قبل فحص الصلاحية
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).suppliers.title }
}

const STATUS_TONE: Record<string, Tone> = { pending: 'amber', active: 'green', suspended: 'red', rejected: 'gray' }

type Product = {
  id: string
  material_id: string
  availability: string
  lead_time_days: number | null
  supplier_ref: string | null
  materials: { ref: string; name_ar: string; name_fr: string } | null
}

type Price = {
  id: string
  material_id: string
  governorate_code: string | null
  unit_code: string
  amount: number
  tax_mode: string
  status: string
  proposed_at: string
  decision_note: string | null
  materials: { name_ar: string; name_fr: string } | null
}

export default async function SupplierPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string; mail?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'suppliers.read')
  // بطاقة الشريك مفصّلة (25/11/2026): من يعدّل البطاقة ليس من يفعّل الحساب، ولا من يشترك له، ولا من يراسله
  const canManage = session.permissions.has('suppliers.file')
  const canApprove = session.permissions.has('suppliers.approve')
  const canPrices = session.permissions.has('prices.read')
  if (!isUuid(id)) notFound()

  const base = `/${locale}/admin/fournisseurs`
  const [{ data: supplier }, { data: productData }, { data: priceData }, governorates, units, categories, scope, leads, branches] = await Promise.all([
    sb().from('suppliers').select('*').eq('id', id).maybeSingle(),
    sb()
      .from('supplier_products')
      .select('id, material_id, availability, lead_time_days, supplier_ref, materials(ref, name_ar, name_fr)')
      .eq('supplier_id', id)
      .order('created_at', { ascending: false }),
    canPrices
      ? sb()
          .from('material_prices')
          .select('id, material_id, governorate_code, unit_code, amount, tax_mode, status, proposed_at, decision_note, materials(name_ar, name_fr)')
          .eq('supplier_id', id)
          .order('proposed_at', { ascending: false })
          .limit(200)
      : Promise.resolve({ data: [] }),
    getGovernorates(),
    getUnits(),
    getCategories(),
    getScope(id),
    countLeads(id),
    // الفروع (04/12/2026): الفريق يشوف شنوّة يتحسب في فاتورة الباك
    getPartnerBranches(id),
  ])
  if (!supplier) notFound()
  const families = categories.filter((c) => !c.parent_id && (c.is_active || scope.categoryIds.includes(c.id)))

  const products = (productData ?? []) as unknown as Product[]
  const prices = (priceData ?? []) as unknown as Price[]
  const status = supplier.status as string
  const govName = (code: string | null) =>
    code ? nameOf(locale, governorates.find((g) => g.code === code)) : t.common.national

  const StatusForm = ({ to, label, cls }: { to: string; label: string; cls: string }) => (
    <form action={setSupplierStatusAction}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="to" value={to} />
      <button type="submit" className={cls}>
        {label}
      </button>
    </form>
  )

  return (
    <>
      <PageHeader
        title={supplier.company_name}
        lede={supplier.ref}
        action={<SheetActions composeHref={`${base}/${id}/email`} backHref={base} canWrite={session.permissions.has('suppliers.email')} t={t} />}
      />
      <SheetMailResult mail={sp.mail} t={t} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Pill tone={STATUS_TONE[status] ?? 'gray'}>{(t.suppliers.status as Record<string, string>)[status] ?? status}</Pill>
        <Pill tone={supplier.coordinates_verified_at ? 'blue' : 'gray'}>
          {supplier.coordinates_verified_at ? t.suppliers.verified : t.suppliers.notVerified}
        </Pill>
        {supplier.user_id && !supplier.email_confirmed_at && (
          <Pill tone="amber">
            <span id="supplier-email-unconfirmed">{t.suppliers.emailUnconfirmed}</span>
          </Pill>
        )}
        <span className="text-xs text-muted">{supplier.user_id ? t.suppliers.hasAccount : t.suppliers.noAccount}</span>
        {/* الديفي مباشرة للشركة (04/12/2026): الطلبات تمشي للشركة، والإدارة تشوف العدد برك (للباكات) */}
        <span id="supplier-leads" className="text-xs text-muted">
          {t.suppliers.leadsCount}: <span className="num font-semibold text-ink">{formatNumber(leads.total)}</span> · {t.suppliers.leadsRecent}:{' '}
          <span className="num font-semibold text-ink">{formatNumber(leads.recent)}</span>
        </span>
        {branches.length > 0 && (
          <span id="supplier-branches" className="text-xs text-muted">
            {t.suppliers.branchesCount}: <span className="num font-semibold text-ink">{formatNumber(branches.length)}</span> (
            {branches.map((b) => [b.label, b.governorate_code ? nameOf(locale, governorates.find((g) => g.code === b.governorate_code)) : null].filter(Boolean).join(' · ')).join('، ')})
          </span>
        )}

        {canApprove && (
          <div className="ms-auto flex flex-wrap gap-2">
            {!supplier.coordinates_verified_at && (
              <form action={verifySupplierAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="id" value={id} />
                <button type="submit" className={btnGhost}>
                  {t.suppliers.verify}
                </button>
              </form>
            )}
            {status !== 'active' && <StatusForm to="active" label={t.suppliers.activate} cls={btnPrimary} />}
            {status === 'active' && <StatusForm to="suspended" label={t.suppliers.suspend} cls={btnDanger} />}
          </div>
        )}
      </div>

      {/* «ما اتقبلش» بسبب (على طريقة مزاد، 03/12/2026): الشريك يقرا السبب في فضاءو ويعاود يبعث كي يصلّح */}
      {status === 'rejected' && supplier.rejection_reason && (
        <p id="supplier-rejected" className="mb-4 rounded-xl border border-line bg-surface-2 px-4 py-3 text-sm leading-6 text-ink">
          <span className="font-semibold">{t.partnerQueue.rejectedOn} {supplier.rejected_at ? formatDate(supplier.rejected_at as string) : ''}:</span> {supplier.rejection_reason as string}
        </p>
      )}
      {canApprove && status === 'pending' && (
        <details id="reject" className="mb-4 rounded-xl border border-line bg-surface px-4 py-3">
          <summary className="cursor-pointer text-sm font-semibold text-bad">{t.partnerQueue.reject}</summary>
          <form action={rejectSupplierAction} className="mt-3 grid gap-2">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={id} />
            <label className="grid gap-1 text-xs font-semibold text-ink-soft">
              {t.partnerQueue.rejectReason}
              <textarea id="reject-reason" name="reason" required minLength={3} maxLength={300} rows={2} className="ui-input" />
            </label>
            <div>
              <button id="reject-submit" type="submit" className={btnDanger}>
                {t.partnerQueue.reject}
              </button>
            </div>
          </form>
        </details>
      )}

      <Card title={t.suppliers.identity}>
        <form action={saveSupplierAction} className="grid gap-3">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={id} />
          <fieldset disabled={!canManage}>
            <SupplierFields locale={locale} t={t} governorates={governorates} values={supplier} french />
          </fieldset>
          {canManage && (
            <div>
              <button type="submit" className={btnPrimary}>
                {t.common.save}
              </button>
            </div>
          )}
        </form>
      </Card>

      {/* «شركاء اللّبنة» (05/12/2026): الامتياز تكتبو الإدارة برك، والدبّوس الشريك يحطّو والفريق يصلّحو */}
      <Card title={t.shuraka.admin.title} className="mt-5">
        <form id="vitrine-admin" action={saveSupplierShowcaseAction} className="grid gap-4">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={id} />
          <p className="text-sm leading-6 text-muted">{t.shuraka.admin.lede}</p>
          <fieldset disabled={!canManage} className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-xs font-semibold text-ink-soft">
              {t.shuraka.admin.label}
              <input id="perk-label" name="perk_label" maxLength={60} defaultValue={(supplier.perk_label as string | null) ?? ''} className="ui-input" />
              <span className="font-normal text-muted">{t.shuraka.admin.labelHint}</span>
            </label>
            <label className="grid gap-1 text-xs font-semibold text-ink-soft">
              {t.shuraka.admin.labelFr}
              <input id="perk-label-fr" name="perk_label_fr" maxLength={60} dir="ltr" lang="fr" defaultValue={(supplier.perk_label_fr as string | null) ?? ''} className="ui-input" />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-ink-soft">
              {t.shuraka.admin.text}
              <textarea id="perk-text" name="perk_text" maxLength={400} rows={3} defaultValue={(supplier.perk_text as string | null) ?? ''} className="ui-input" />
              <span className="font-normal text-muted">{t.shuraka.admin.textHint}</span>
            </label>
            <label className="grid gap-1 text-xs font-semibold text-ink-soft">
              {t.shuraka.admin.textFr}
              <textarea id="perk-text-fr" name="perk_text_fr" maxLength={400} rows={3} dir="ltr" lang="fr" defaultValue={(supplier.perk_text_fr as string | null) ?? ''} className="ui-input" />
            </label>
          </fieldset>
          <div id="pin" className="grid gap-2">
            <p className="text-sm font-semibold text-ink">{t.shuraka.admin.pinTitle}</p>
            <MapPicker idPrefix="a-pin" lat={supplier.lat === null || supplier.lat === undefined ? null : Number(supplier.lat)} lng={supplier.lng === null || supplier.lng === undefined ? null : Number(supplier.lng)} labels={t.shuraka.pin} disabled={!canManage} />
          </div>
          {canManage && (
            <div>
              <button id="vitrine-admin-save" type="submit" className={btnPrimary}>
                {t.common.save}
              </button>
            </div>
          )}
        </form>
      </Card>

      <PartnerPackCard
        supplier={{ id, ref: supplier.ref, status: supplier.status, trade: supplier.trade ?? 'materiaux', requested_pack: supplier.requested_pack ?? null, requested_period: supplier.requested_period ?? null }}
        rights={{ trade: canApprove, subscribe: session.permissions.has('suppliers.subscribe'), followup: session.permissions.has('suppliers.followup') }}
        locale={locale}
        t={t}
      />

      <SupplierScope
        locale={locale}
        t={t}
        families={families}
        governorates={governorates}
        categoryIds={scope.categoryIds}
        zones={scope.zones}
        editable={canManage}
        supplierId={id}
        actions={{ saveCategories: setSupplierCategoriesAction, saveZone: saveSupplierZoneAction, removeZone: removeSupplierZoneAction }}
        labels={{
          categories: t.suppliers.categories,
          categoriesHint: t.suppliers.categoriesHint,
          zones: t.suppliers.zones,
          zonesHint: t.suppliers.zonesHint,
        }}
      />

      <Card title={t.suppliers.products} className="mt-5">
        {products.length === 0 ? (
          <Empty>{t.portal.emptyProducts}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className="ui-th">{t.prices.material}</th>
                  <th className="ui-th">{t.portal.availability}</th>
                  <th className="ui-th">{t.prices.leadTime}</th>
                  <th className="ui-th">{t.portal.myRef}</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className="ui-td">
                      <Link href={`/${locale}/admin/materiaux/${p.material_id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                        {nameOf(locale, p.materials)}
                      </Link>
                    </td>
                    <td className={`${tdCls} text-muted`}>{(t.prices.availability as Record<string, string>)[p.availability] ?? p.availability}</td>
                    <td className={`${tdCls} num text-muted`}>{p.lead_time_days !== null ? formatNumber(p.lead_time_days) : '—'}</td>
                    <td className={`${tdCls} text-xs text-muted`}>{p.supplier_ref ? ltr(p.supplier_ref) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {canPrices && (
        <Card title={t.suppliers.priceHistory} hint={t.prices.historyNote} className="mt-5">
          {prices.length === 0 ? (
            <Empty>{t.prices.historyEmpty}</Empty>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th className="ui-th">{t.common.date}</th>
                    <th className="ui-th">{t.prices.material}</th>
                    <th className="ui-th">{t.prices.amount}</th>
                    <th className="ui-th">{t.prices.zone}</th>
                    <th className="ui-th">{t.common.status}</th>
                    <th className="ui-th">{t.prices.decisionNote}</th>
                  </tr>
                </thead>
                <tbody>
                  {prices.map((p) => (
                    <tr key={p.id} className={p.status === 'superseded' || p.status === 'refused' ? 'text-muted' : ''}>
                      <td className={`${tdCls} text-xs`}>{formatDate(p.proposed_at)}</td>
                      <td className="ui-td">
                        <Link href={`/${locale}/admin/materiaux/${p.material_id}`} className="text-brand underline-offset-4 hover:underline">
                          {nameOf(locale, p.materials)}
                        </Link>
                      </td>
                      <td className="ui-td">
                        <PriceTag amount={p.amount} unit={p.unit_code} tax={p.tax_mode} locale={locale} units={units} />
                      </td>
                      <td className={`${tdCls} text-muted`}>{govName(p.governorate_code)}</td>
                      <td className="ui-td">
                        <PriceStatusPill status={p.status} t={t} />
                      </td>
                      <td className={`${tdCls} text-xs text-muted`}>{p.decision_note ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
      <MailHistory supplierId={id} t={t} />
    </>
  )
}
