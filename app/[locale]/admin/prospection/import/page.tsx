import ImportProspectsForm from '@/components/ImportProspectsForm'
import { PageHead } from '@/components/admin/kit'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { TRADES } from '@/lib/partners'
import { defaultBatchName } from '@/lib/prospect-import'
import { getProspectOwners } from '@/lib/prospect-queries'
import { PROSPECT_EXTRA_TRADES } from '@/lib/prospects'
import { getGovernorates } from '@/lib/queries'
import { tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).prospects.import.title }
}

/**
 * إدخال قائمة من Excel (الـCRM، الدفعة الثانية، 25/11/2026): «الفريق التجاري يحضّر أول قائمة صفاقس حسب الأصناف».
 * لمن يتابع الشركاء: لا شيء يتزاد قبل «ثبّت»، والمكرّر ما يتزادش.
 * Admin compact (owner 08/12/2026, part B): no lede; back to the partners board; the warning as one short line.
 */
export default async function ImportProspectsPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const p = t.prospects
  // speed (11/12/2026): the owners and the governorates need no session: they start with the session check (a refused
  // session drops them)
  const reads = started(Promise.all([getProspectOwners(), getGovernorates()]))
  const session = await requireStaff(locale, 'suppliers.followup')
  const [owners, governorates] = await reads

  return (
    <>
      <PageHead title={p.import.title} back={{ href: `/${locale}/admin/fournisseurs`, label: t.v4adminAreas.board.title }} />
      <p className="mb-2.5 rounded-lg bg-warn-soft px-3 py-1.5 text-xs leading-5 text-warn">{p.notPartners}</p>
      <div className="rounded-2xl border border-line bg-surface p-3 sm:p-4">
        <ImportProspectsForm
          locale={locale}
          trades={[...TRADES.map((code) => ({ code, name: t.partners.trades[code] })), ...PROSPECT_EXTRA_TRADES.map((code) => ({ code, name: p.extraTrades[code] }))]}
          governorates={governorates.map((g) => ({ code: g.code, name: nameOf(locale, g) }))}
          owners={owners}
          defaultOwner={owners.some((o) => o.id === session.userId) ? session.userId : ''}
          defaultBatch={defaultBatchName(tunisToday(), p.import.batchWord)}
          w={{
            text: p.import.text,
            textHint: p.import.textHint,
            defaults: p.import.defaults,
            trade: p.trade,
            governorate: p.card.governorate,
            batch: p.import.batch,
            batchHint: p.import.batchHint,
            owner: p.import.owner,
            noOwner: p.noOwner,
            any: p.filters.any,
            check: p.import.check,
            add: p.import.add,
            resultTitle: p.import.resultTitle,
            headerFound: p.import.headerFound,
            tooMany: p.import.tooMany,
            line: p.import.line,
            name: p.name,
            phone: p.phone,
            state: p.import.state,
            fresh: p.import.fresh,
            dupProspect: p.import.dupProspect,
            dupPartner: p.import.dupPartner,
            repeat: p.import.repeat,
            problems: p.import.problems,
            warnings: p.import.warnings,
            counts: p.import.counts,
            skipped: p.import.skipped,
            nothing: p.import.nothing,
            noTrade: p.noTrade,
          }}
          errors={t.err}
        />
      </div>
    </>
  )
}
