import Link from 'next/link'
import DocumentLink from '@/components/DocumentLink'
import PhotoViewer from '@/components/PhotoViewer'
import FieldMessages from '@/components/admin/kit/FieldMessages'
import { Card, Empty, Field, Pill, btnDanger, btnGhost, btnPrimary, btnSmall, inputCls, tdCls } from '@/components/ui'
import { deleteSpecAction, saveSpecAction } from '@/lib/actions/catalog'
import {
  deleteMaterialDocumentAction,
  deleteMaterialPhotoAction,
  setPrimaryPhotoAction,
  uploadMaterialDocumentAction,
  uploadMaterialPhotoAction,
} from '@/lib/actions/media'
import { saveConversionAction, setConversionStatusAction } from '@/lib/actions/units'
import { formatDate, formatNumber, formatQuantity, ltr } from '@/lib/format'
import { POSITIVE_RULE } from '@/lib/input-rules'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { fileImage } from '@/lib/file-image'
import { photoLink } from '@/lib/photo-view'
import type { Unit } from '@/lib/queries'

/**
 * أقسام بطاقة المادّة (§3.3): الصور، الخصائص التقنية، البطاقات التقنية،
 * الوحدات الأخرى، المزوّدون المرتبطون. من لا يملك «إدارة الكاتالوج» يرى
 * المحتوى ولا يجد نموذجاً يُرسَل.
 */

type Common = { locale: Locale; t: Dict; materialId: string; canManage: boolean }

const Hidden = ({ locale, materialId }: { locale: string; materialId: string }) => (
  <>
    <input type="hidden" name="locale" value={locale} />
    <input type="hidden" name="material_id" value={materialId} />
  </>
)

const fileCls =
  'block w-full text-sm text-muted file:me-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-brand-soft file:px-3 file:py-2 file:text-sm file:font-semibold file:text-brand'

// ───────────────────────────────────────────────── الصور

export type Photo = { id: number; is_primary: boolean }

export function MaterialPhotos({ locale, t, materialId, canManage, photos }: Common & { photos: Photo[] }) {
  return (
    <Card title={t.materials.photos} hint={canManage ? t.materials.photosHint : undefined} className="mt-5">
      {photos.length === 0 ? (
        <Empty>{t.materials.noPhotos}</Empty>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" data-pv-group>
          {photos.map((p) => (
            <li key={p.id} className={`overflow-hidden rounded-lg border ${p.is_primary ? 'border-gold-light' : 'border-line'}`}>
              {/* manager 10/12/2026: the shared viewer over the page, not the file in a new tab */}
              <a {...photoLink(p.id, { kind: 'photo', meta: p.is_primary ? t.materials.primaryPhoto : null })} target="_blank" rel="noopener" className="block bg-surface-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img {...fileImage(`/api/files/photo/${p.id}`, 'small')} alt={t.materials.photoAlt} loading="lazy" className="aspect-square w-full object-cover" />
              </a>
              <div className="flex flex-wrap items-center justify-between gap-2 p-2">
                {p.is_primary ? <Pill tone="gold">{t.materials.primaryPhoto}</Pill> : <span />}
                {canManage && (
                  <form className="flex flex-wrap gap-1.5">
                    <Hidden locale={locale} materialId={materialId} />
                    <input type="hidden" name="image_id" value={p.id} />
                    {!p.is_primary && (
                      <button type="submit" formAction={setPrimaryPhotoAction} className={`${btnGhost} ${btnSmall}`}>
                        {t.materials.makePrimary}
                      </button>
                    )}
                    <button type="submit" formAction={deleteMaterialPhotoAction} className={`${btnDanger} ${btnSmall}`}>
                      {t.common.remove}
                    </button>
                  </form>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {canManage && (
        <form action={uploadMaterialPhotoAction} className="mt-4 flex flex-wrap items-end gap-3 border-t border-line pt-4">
          <Hidden locale={locale} materialId={materialId} />
          <div className="min-w-0 flex-1">
            <Field label={t.materials.addPhoto}>
              <input id="photo-file" type="file" name="file" required accept="image/jpeg,image/png,image/webp" className={fileCls} />
            </Field>
          </div>
          <button type="submit" className={btnPrimary}>
            {t.common.add}
          </button>
        </form>
      )}
      {photos.length > 0 && <PhotoViewer />}
    </Card>
  )
}

// ───────────────────────────────────────────────── الخصائص التقنية

export type Spec = { id: number; label_ar: string; label_fr: string; value: string }

export function MaterialSpecs({ locale, t, materialId, canManage, specs }: Common & { specs: Spec[] }) {
  const fields = (prefix: string, spec?: Spec) => (
    <>
      <input
        id={`${prefix}-ar`}
        name="label_ar"
        dir="rtl"
        required
        maxLength={80}
        defaultValue={spec?.label_ar ?? ''}
        aria-label={t.materials.specLabelAr}
        placeholder={t.materials.specLabelAr}
        className="ui-input"
      />
      <input
        id={`${prefix}-fr`}
        name="label_fr"
        dir="ltr"
        required
        maxLength={80}
        defaultValue={spec?.label_fr ?? ''}
        aria-label={t.materials.specLabelFr}
        placeholder={t.materials.specLabelFr}
        className="ui-input"
      />
      <input
        id={`${prefix}-value`}
        name="value"
        // «42,5 MPa» تُقرأ من اليسار، «أحمر» من اليمين: الاتّجاه يتبع أوّل حرف
        dir="auto"
        required
        maxLength={200}
        defaultValue={spec?.value ?? ''}
        aria-label={t.materials.specValue}
        placeholder={t.materials.specValue}
        className="ui-input"
      />
    </>
  )

  return (
    <Card title={t.materials.specs} hint={canManage ? t.materials.specsHint : undefined} className="mt-5">
      {specs.length === 0 && !canManage && <Empty>{t.materials.noSpecs}</Empty>}

      {!canManage && specs.length > 0 && (
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {specs.map((s) => (
            <div key={s.id} className="flex items-baseline justify-between gap-3 border-b border-line py-1.5">
              <dt className="text-sm text-muted">{locale === 'fr' ? s.label_fr : s.label_ar}</dt>
              <dd dir="auto" className="text-sm font-semibold">
                {s.value}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {canManage && (
        <div className="grid gap-2">
          {specs.map((s) => (
            <form key={s.id} className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-center">
              <Hidden locale={locale} materialId={materialId} />
              <input type="hidden" name="spec_id" value={s.id} />
              {fields(`spec-${s.id}`, s)}
              <div className="flex gap-1.5">
                <button type="submit" formAction={saveSpecAction} className={`${btnGhost} ${btnSmall}`}>
                  {t.common.save}
                </button>
                <button type="submit" formAction={deleteSpecAction} formNoValidate className={`${btnDanger} ${btnSmall}`}>
                  {t.common.remove}
                </button>
              </div>
            </form>
          ))}
          <form
            action={saveSpecAction}
            className={`grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-center ${specs.length > 0 ? 'mt-2 border-t border-line pt-4' : ''}`}
          >
            <Hidden locale={locale} materialId={materialId} />
            {fields('spec-new')}
            <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
              {t.common.add}
            </button>
          </form>
        </div>
      )}
    </Card>
  )
}

// ───────────────────────────────────────────────── البطاقات التقنية

export type Doc = {
  id: string
  title: string
  mime: string
  size_bytes: number
  created_at: string
  supplier_id: string | null
  suppliers: { company_name: string } | null
}

export function MaterialDocuments({ locale, t, materialId, canManage, documents }: Common & { documents: Doc[] }) {
  return (
    <Card title={t.materials.documents} hint={canManage ? t.materials.documentsHint : undefined} className="mt-5">
      {documents.length === 0 ? (
        <Empty>{t.materials.noDocuments}</Empty>
      ) : (
        <ul className="grid gap-2">
          {documents.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-2">
              <span className="min-w-0">
                <DocumentLink doc={d} />
                <span className="block text-xs text-muted">
                  {d.supplier_id ? `${t.materials.fromSupplier}: ${d.suppliers?.company_name ?? '—'}` : t.materials.fromCatalogue} · {formatDate(d.created_at)}
                </span>
              </span>
              {canManage && (
                <form action={deleteMaterialDocumentAction}>
                  <Hidden locale={locale} materialId={materialId} />
                  <input type="hidden" name="document_id" value={d.id} />
                  <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                    {t.common.remove}
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      {canManage && (
        <form action={uploadMaterialDocumentAction} className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Hidden locale={locale} materialId={materialId} />
          <Field label={t.materials.documentTitle} optional={t.common.optional}>
            <input id="doc-title" name="title" maxLength={120} className="ui-input" />
          </Field>
          <Field label={t.common.file}>
            <input id="doc-file" type="file" name="file" required accept="application/pdf,image/jpeg,image/png" className={fileCls} />
          </Field>
          <button type="submit" className={btnPrimary}>
            {t.materials.addDocument}
          </button>
        </form>
      )}
    </Card>
  )
}

// ───────────────────────────────────────────────── وحدات أخرى (تحويلات المادّة)

export type ConversionRow = {
  id: number
  material_id: string | null
  from_unit: string
  to_unit: string
  factor: number
  note: string | null
  validated_at: string | null
  validator: { full_name: string } | null
}

/** «1 كيس = 50 كيلوغرام» */
export function ConversionText({ c, locale, units }: { c: ConversionRow; locale: Locale; units: Unit[] }) {
  const name = (code: string) => {
    const u = units.find((x) => x.code === code)
    return u ? nameOf(locale, u) : code
  }
  return (
    <span className="font-semibold">
      {formatNumber(1)} {name(c.from_unit)} = {formatQuantity(Number(c.factor))} {name(c.to_unit)}
    </span>
  )
}

/** سطر تحويل: نصّه، حالته، ومن صادق عليه — ولصاحب الصلاحية: تعديل المعامل وإيقافه */
export function ConversionItem({
  c,
  locale,
  t,
  units,
  canManage,
  back,
  extra,
}: {
  c: ConversionRow
  locale: Locale
  t: Dict
  units: Unit[]
  canManage: boolean
  back: string
  extra?: React.ReactNode
}) {
  const valid = c.validated_at !== null
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-2">
      <span className="min-w-0">
        <ConversionText c={c} locale={locale} units={units} />
        <span className="ms-2">
          <Pill tone={valid ? 'green' : 'gray'}>{valid ? t.units.validated : t.units.suspended}</Pill>
        </span>
        <span className="block text-xs text-muted">
          {extra}
          {valid && c.validator && (
            <>
              {t.common.by} {c.validator.full_name} · {formatDate(c.validated_at)}
            </>
          )}
          {c.note && <span className="ms-2">{c.note}</span>}
        </span>
      </span>
      {canManage && (
        <div className="flex flex-wrap items-center gap-2">
          <form action={saveConversionAction} className="flex items-center gap-1.5">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="back" value={back} />
            <input type="hidden" name="id" value={c.id} />
            <FieldMessages messages={{}} fallback={t.err.factor_invalid} />
            <input
              id={`conv-${c.id}-factor`}
              name="factor"
              inputMode="decimal"
              dir="ltr"
              required
              pattern={POSITIVE_RULE}
              defaultValue={String(Number(c.factor)).replace('.', ',')}
              aria-label={t.units.factor}
              className={`${inputCls} w-28`}
            />
            <button type="submit" className={`${btnGhost} ${btnSmall}`}>
              {t.common.update}
            </button>
          </form>
          <form action={setConversionStatusAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="back" value={back} />
            <input type="hidden" name="id" value={c.id} />
            <input type="hidden" name="to" value={valid ? 'suspended' : 'validated'} />
            <button type="submit" className={`${valid ? btnDanger : btnPrimary} ${btnSmall}`}>
              {valid ? t.units.suspend : t.units.revalidate}
            </button>
          </form>
        </div>
      )}
    </li>
  )
}

export function MaterialConversions({
  locale,
  t,
  materialId,
  canManage,
  conversions,
  units,
  materialUnit,
  back,
}: Common & { conversions: ConversionRow[]; units: Unit[]; materialUnit: string; back: string }) {
  const used = new Set(conversions.flatMap((c) => [c.from_unit, c.to_unit]))
  const candidates = units.filter((u) => u.is_active && u.code !== materialUnit && !used.has(u.code))
  const own = units.find((u) => u.code === materialUnit)
  const unitName = own ? nameOf(locale, own) : materialUnit

  return (
    <Card title={t.materials.conversions} hint={t.materials.conversionsHint} className="mt-5">
      {conversions.length === 0 ? (
        <Empty>{t.materials.noConversions}</Empty>
      ) : (
        <ul className="grid gap-2">
          {conversions.map((c) => (
            <ConversionItem key={c.id} c={c} locale={locale} t={t} units={units} canManage={canManage} back={back} />
          ))}
        </ul>
      )}

      {canManage && candidates.length > 0 && (
        <form action={saveConversionAction} className="mt-4 grid gap-3 border-t border-line pt-4 @3xl:grid-cols-[auto_12rem_auto_8rem_auto_auto] sm:items-end">
          <Hidden locale={locale} materialId={materialId} />
          <input type="hidden" name="back" value={back} />
          <input type="hidden" name="to_unit" value={materialUnit} />
          <FieldMessages messages={{ factor: t.err.factor_invalid, from_unit: t.err.unit_required }} fallback={t.err.generic} />
          <span className="num pb-2 text-sm font-semibold">{formatNumber(1)}</span>
          <Field label={t.units.from}>
            <select id="mconv-from" name="from_unit" required defaultValue="" className="ui-input">
              <option value="" disabled>
                —
              </option>
              {candidates.map((u) => (
                <option key={u.code} value={u.code}>
                  {nameOf(locale, u)}
                </option>
              ))}
            </select>
          </Field>
          <span className="pb-2 text-sm font-semibold">=</span>
          <Field label={t.units.factor}>
            <input id="mconv-factor" name="factor" inputMode="decimal" dir="ltr" required pattern={POSITIVE_RULE} placeholder="50" className="ui-input" />
          </Field>
          <span className="pb-2 text-sm font-semibold">{unitName}</span>
          <button type="submit" className={btnPrimary}>
            {t.common.add}
          </button>
        </form>
      )}
    </Card>
  )
}

// ───────────────────────────────────────────────── المزوّدون المرتبطون

export type Seller = {
  supplier_id: string
  availability: string
  lead_time_days: number | null
  suppliers: { company_name: string; ref: string; status: string; governorate_code: string | null } | null
}

export function MaterialSuppliers({
  locale,
  t,
  sellers,
  governorateName,
}: {
  locale: Locale
  t: Dict
  sellers: Seller[]
  governorateName: (code: string | null) => string
}) {
  return (
    <Card title={t.materials.associatedSuppliers} className="mt-5">
      {sellers.length === 0 ? (
        <Empty>{t.materials.noSuppliers}</Empty>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th className="ui-th">{t.prices.supplier}</th>
                <th className="ui-th">{t.suppliers.governorate}</th>
                <th className="ui-th">{t.portal.availability}</th>
                <th className="ui-th">{t.prices.leadTime}</th>
                <th className="ui-th">{t.common.status}</th>
              </tr>
            </thead>
            <tbody>
              {sellers.map((s) => (
                <tr key={s.supplier_id}>
                  <td className="ui-td">
                    <Link href={`/${locale}/admin/fournisseurs/${s.supplier_id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                      {s.suppliers?.company_name ?? '—'}
                    </Link>
                    {s.suppliers && <span className="ms-2 text-xs text-faint">{ltr(s.suppliers.ref)}</span>}
                  </td>
                  <td className={`${tdCls} text-muted`}>{s.suppliers?.governorate_code ? governorateName(s.suppliers.governorate_code) : '—'}</td>
                  <td className={`${tdCls} text-muted`}>{(t.prices.availability as Record<string, string>)[s.availability] ?? s.availability}</td>
                  <td className={`${tdCls} num text-muted`}>{s.lead_time_days !== null ? formatNumber(s.lead_time_days) : '—'}</td>
                  <td className="ui-td">
                    <Pill tone={s.suppliers?.status === 'active' ? 'green' : s.suppliers?.status === 'suspended' ? 'red' : 'amber'}>
                      {(t.suppliers.status as Record<string, string>)[s.suppliers?.status ?? ''] ?? '—'}
                    </Pill>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}
