import 'server-only'
import { cookies } from 'next/headers'
import { decodeBasket, encodeBasket } from '@/lib/basket'
import { boardLineAmount, boardTotals, BASKET_DEFAULTS, type BoardLine, type BoardTotals } from '@/lib/board'
import { getCatalogueByIds, getChoiceCategories } from '@/lib/choice-queries'
import { defaultQuantity, type ChoiceCategory } from '@/lib/choices'
import { pickMethod } from '@/lib/construction'
import { getConstructionMethods } from '@/lib/construction-queries'
import type { CarriedProject } from '@/lib/journey'
import { readCarried } from '@/lib/journey-carry'
import type { HousingType } from '@/lib/simulator'
import { getSimulatorConfig } from '@/lib/simulator-data'

/**
 * باني الزائر في متصفّحه (lib/basket.ts): كعكة httpOnly، تُقرأ في الخادم وحده.
 * تُكتب في عملية (server action) وحدها؛ الصفحات تقرأ ولا تكتب.
 */
export const BASKET_COOKIE = 'labina-panier'
const THIRTY_DAYS = 60 * 60 * 24 * 30

export async function readBasket(): Promise<string[]> {
  return decodeBasket((await cookies()).get(BASKET_COOKIE)?.value)
}

export async function writeBasket(ids: readonly string[]): Promise<void> {
  const jar = await cookies()
  if (ids.length === 0) jar.delete(BASKET_COOKIE)
  else jar.set(BASKET_COOKIE, encodeBasket(ids), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: THIRTY_DAYS })
}

export async function clearBasket(): Promise<void> {
  ;(await cookies()).delete(BASKET_COOKIE)
}

export type VisitorBoard = {
  /** داره كما حسبها في التقدير، إن مرّ به */
  carried: CarriedProject | null
  house: { housing_type: HousingType; area_m2: number; floors: number; work_kind: 'construction' | 'amenagement'; space_kind: string | null }
  lines: BoardLine[]
  totals: BoardTotals
  categories: ChoiceCategory[]
  tax_mode: 'ht' | 'ttc'
}

/**
 * «مشروعك» كما يراه الزائر: نفس حساب لوحة الحريف (boardTotals)، على داره إن حسبها، وإلّا على
 * المعطيات المقترحة (BASKET_DEFAULTS) — والصفحة تقول له ذلك. كلّ ثمن من الكاتالوج المنشور اليوم؛
 * قطعة لم تعد معروضة تسقط من العرض.
 */
export async function getVisitorBoard(): Promise<VisitorBoard> {
  const [ids, carried, categories, config, methods] = await Promise.all([readBasket(), readCarried(), getChoiceCategories(false), getSimulatorConfig(), getConstructionMethods()])
  const house = carried
    ? { housing_type: carried.housing_type as HousingType, area_m2: carried.area_m2, floors: carried.floors, work_kind: carried.work_kind, space_kind: carried.space_kind }
    : { ...BASKET_DEFAULTS, housing_type: BASKET_DEFAULTS.housing_type as HousingType, work_kind: 'construction' as const, space_kind: null }
  const listed = await getCatalogueByIds(ids)
  const byId = new Map(listed.map((a) => [a.article_id, a]))
  const lines: BoardLine[] = ids.flatMap((id): BoardLine[] => {
    const a = byId.get(id)
    if (!a) return []
    const quantity = defaultQuantity(a, house.area_m2)
    return [{ article_id: a.article_id, ref: a.ref, name: a.name, category_code: a.category_code, quantity_mode: a.quantity_mode, price: a.price, quantity, amount: boardLineAmount(a.price, quantity), partner_ref: a.partner_ref, company_name: a.company_name, cover: a.cover, available: true }]
  })
  const method = pickMethod(methods, carried?.construction_method ?? '')
  const totals = boardTotals(house, lines, {
    rates: config.rates,
    typeFactor: config.factors.find((f) => f.housing_type === house.housing_type)?.factor ?? 1,
    floorExtraRate: config.settings.floor_extra_rate,
    methodDiscountRate: method?.discount_rate ?? 0,
  })
  return { carried, house, lines, totals, categories, tax_mode: config.settings.tax_mode }
}
