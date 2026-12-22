import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import KeepAnswers from '@/components/KeepAnswers'
import ProductFields from '@/components/admin/ProductFields'
import { Chips, Empty, FormActions, Notice, PageHead, Pager, Pill, Sheet, SheetButton, Submit, Table, withParam, type Tone } from '@/components/admin/kit'
import { pick } from '@/components/ds/parts'
import { addTeamProductAction } from '@/lib/actions/team-products'
import { coversOf, getChoiceCategories, getMyArticles } from '@/lib/choice-queries'
import { fileImage } from '@/lib/file-image'
import { formatDate, formatMoney, ltr } from '@/lib/format'
import { requireHouseTeam } from '@/lib/house-team'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { ep, withEspMessages } from '@/lib/i18n/esp-partenaire'

const title = (locale: 'ar' | 'fr'): string => pick(locale)('منتوجات اللَّبنة', 'Produits Al Labina')

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: title(toLocale((await params).locale)) }
}

const STATES = ['pending', 'published', 'refused', 'archived', 'draft'] as const
const TONE: Record<(typeof STATES)[number], Tone> = { pending: 'warn', published: 'ok', refused: 'bad', archived: 'dim', draft: 'dim' }
const STEP = 50

/**
 * منتوجات «اللَّبنة» في وسط الإدارة (سيف، 22/12/2026): عضو الفريق يهبّطهم من هنا، بنفس حسابو، ولو عندو شركتو هو.
 * القائمة مشتركة بين اللي يهبّطو الكلّ: نفس المنتوج ما يتهبّطش مرّتين.
 */
export default async function TeamProductsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string; open?: string; etat?: string; page?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const { houseId } = await requireHouseTeam(locale)
  const t = withEspMessages(getDict(locale), locale)
  const L = pick(locale)
  const v = t.v4admin
  const here = `/${locale}/admin/produits`
  const states = ep(locale).items.states

  const [all, categories] = await Promise.all([getMyArticles(houseId), getChoiceCategories(true)])
  const state = STATES.find((s) => s === sp.etat) ?? null
  const items = state ? all.filter((a) => a.status === state) : all
  const pages = Math.max(1, Math.ceil(items.length / STEP))
  const page = Math.min(pages, Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1))
  const shown = items.slice((page - 1) * STEP, page * STEP)
  const covers = await coversOf(shown.map((a) => a.id))
  const adding = sp.open === 'new'
  const notice = <Notice ok={sp.ok} err={sp.err} t={t} />

  return (
    <>
      <PageHead
        title={title(locale)}
        sub={L('بلا حدّ. كلّ منتوج يستنّى المصادقة قبل ما يشوفو الحريف.', 'Sans limite. Chaque produit attend la validation avant d’être visible.')}
        action={
          <SheetButton target="new" id="new-product" className="ak-btn ak-btn--gold">
            {L('زيد منتوج', 'Ajouter un produit')}
          </SheetButton>
        }
      />
      {!adding && notice}
      <Chips
        label={title(locale)}
        items={[
          { href: here, label: L('الكلّ', 'Tous'), count: all.length, on: state === null },
          ...STATES.filter((s) => all.some((a) => a.status === s)).map((s) => ({ href: withParam(here, {}, 'etat', s), label: states[s], count: all.filter((a) => a.status === s).length, on: state === s })),
        ]}
      />
      <Table
        caption={title(locale)}
        empty={<Empty ai="shop" title={L('ما فمّا حتى منتوج', 'Aucun produit')} />}
        cols={[
          { key: 'name', label: L('المنتوج', 'Produit'), phone: 'title' },
          { key: 'kind', label: L('الصنف', 'Type') },
          { key: 'price', label: t.choices.price, num: true },
          { key: 'date', label: L('التاريخ', 'Date'), num: true },
          { key: 'state', label: L('الحالة', 'État') },
        ]}
        rows={shown.map((a) => {
          const cat = categories.find((x) => x.code === a.category_code)
          const cover = covers.get(a.id)
          return {
            key: a.id,
            cells: {
              name: (
                <Link href={`${here}/${a.id}`} className="flex items-center gap-2.5 font-semibold text-brand hover:underline">
                  <span className="block size-11 shrink-0 overflow-hidden rounded-lg bg-surface-2">
                    {cover && (
                      // eslint-disable-next-line @next/next/no-img-element -- /api/files checks who may see it
                      <img {...fileImage(`/api/files/partner/${cover}`, 'small')} alt="" loading="lazy" className="h-full w-full object-cover" />
                    )}
                  </span>
                  <span className="min-w-0">
                    {a.name} <span className="num block text-xs font-normal text-muted">{ltr(a.ref)}</span>
                  </span>
                </Link>
              ),
              kind: nameOf(locale, cat),
              price: (
                <>
                  {formatMoney(a.price, locale)}
                  <AmountWords amount={a.price} locale={locale} />
                </>
              ),
              date: formatDate(a.created_at),
              state: <Pill tone={TONE[a.status]}>{states[a.status]}</Pill>,
            },
          }
        })}
      />
      {pages > 1 && <Pager page={page} hasNext={page < pages} hrefOf={(n) => withParam(here, { etat: state ?? undefined }, 'page', String(n))} words={v.kit} />}

      <Sheet id="new" title={L('زيد منتوج', 'Ajouter un produit')} closeLabel={v.close} defaultOpen={adding} closeHref={adding ? here : undefined} notice={adding ? notice : undefined}>
        <form id="new-product-form" action={addTeamProductAction}>
          <input type="hidden" name="locale" value={locale} />
          <ProductFields locale={locale} categories={categories} photo />
          <FormActions>
            <Submit kind="gold" name="then" value="more">
              {L('سجّل وزيد آخر', 'Enregistrer et continuer')}
            </Submit>
            <Submit kind="line" name="then" value="list">
              {L('سجّل وسكّر', 'Enregistrer et fermer')}
            </Submit>
          </FormActions>
        </form>
        <KeepAnswers formId="new-product-form" screen={`${here}#new`} />
      </Sheet>
    </>
  )
}
