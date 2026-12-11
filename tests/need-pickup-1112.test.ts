import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { COLLECT_MODES, PAYMENT_WAYS, compareQuotes, floatShortfall, isCollectMode, isPaymentWay, wayMethod } from '@/lib/need-lines'

// «اختار الشركة، وكيفاش نخلّصوها» — الشراءات، القطعة 3أ (11/12/2026، Saif: «نقولوا له تمشي تاخذ من عند الشركة هذه …
// مش نعطيوها فلوس ولا مش نخلصوهم بالفيرمون ولا بالشيك ولا بالكمبيال»، ثمّ «اي ابنيها بالاقتراحات هذي»).

const read = (p: string): string => readFileSync(p, 'utf8')

describe('مقارنة العروض', () => {
  const items = [
    { id: 'c', quantity: 10 },
    { id: 'b', quantity: 500 },
    { id: 'x', quantity: 6 },
  ]
  it('اللي تغطّي أكثر الأوّلين، ثمّ الأرخص؛ المجموع بالملّيم على السطور المسعّرة برك', () => {
    const r = compareQuotes(items, [
      { supplierId: 'cheap', deliveryDays: 1, prices: new Map([['c', 25.5], ['b', 0.62]]) },
      { supplierId: 'full', deliveryDays: 2, prices: new Map([['c', 27], ['b', 0.7], ['x', 4.5]]) },
    ])
    expect(r.map((o) => o.supplierId)).toEqual(['full', 'cheap'])
    expect(r[0]).toMatchObject({ total: 647, covered: 3, missing: [] })
    expect(r[1]).toMatchObject({ total: 565, covered: 2, missing: ['x'] })
  })
  it('نفس التغطية: الأرخص ثمّ الأسرع؛ سوم 0 ما يتحسبش', () => {
    const r = compareQuotes(items.slice(0, 1), [
      { supplierId: 'slow', deliveryDays: 5, prices: new Map([['c', 20]]) },
      { supplierId: 'fast', deliveryDays: 1, prices: new Map([['c', 20]]) },
      { supplierId: 'zero', deliveryDays: null, prices: new Map([['c', 0]]) },
    ])
    expect(r.map((o) => o.supplierId)).toEqual(['fast', 'slow', 'zero'])
    expect(r[2]).toMatchObject({ total: 0, covered: 0, missing: ['c'] })
  })
  it('الملّيمات ما تضيعش: 3 × 0,1 = 0,3', () => {
    expect(compareQuotes([{ id: 'a', quantity: 3 }], [{ supplierId: 's', deliveryDays: null, prices: new Map([['a', 0.1]]) }])[0].total).toBe(0.3)
  })
})

describe('كيفاش نخلّصو وكيفاش تجي السلعة', () => {
  it('الأربعة اللي قالهم، والزوز متاع السلعة', () => {
    expect(PAYMENT_WAYS).toEqual(['ahda', 'virement', 'cheque', 'traite'])
    expect(COLLECT_MODES).toEqual(['pickup', 'delivery'])
    expect(isPaymentWay('traite')).toBe(true)
    expect(isPaymentWay('especes')).toBe(false)
    expect(isCollectMode('delivery')).toBe(true)
    expect(isCollectMode('')).toBe(false)
  })
  it('شاشة الخلاص اللي موجودة: العهدة = كاش، والباقي كيما هو', () => {
    expect(wayMethod('ahda')).toBe('especes')
    expect(wayMethod('cheque')).toBe('cheque')
    expect(wayMethod('traite')).toBe('traite')
    expect(wayMethod('virement')).toBe('virement')
    expect(wayMethod(null)).toBe('virement')
  })
  it('العهدة: قدّاش ناقص، و0 كان تكفّي', () => {
    expect(floatShortfall(300, 565)).toBe(265)
    expect(floatShortfall(600, 565)).toBe(0)
    expect(floatShortfall(0.1, 0.3)).toBe(0.2)
  })
})

describe('الترحيلة 20270429090000', () => {
  const sql = read('supabase/migrations/20270429090000_achats_khlas.sql')
  it('الطلبية تحفظ كيفاش تتخلّص، تاريخ الكمبيالة، وكيفاش تجي', () => {
    expect(sql).toContain('add column if not exists payment_way text')
    expect(sql).toContain("check (payment_way is null or payment_way in ('ahda', 'virement', 'cheque', 'traite'))")
    expect(sql).toContain("check ((payment_way is not distinct from 'traite') = (traite_due is not null))")
    expect(sql).toContain("check (collect_mode is null or collect_mode in ('pickup', 'delivery'))")
  })
  it('بلا نوع إشعار جديد وبلا دالّة (ما نمسّوش القائمة متاع الجلسات الأخرى)', () => {
    expect(sql).not.toContain('notifications_kind_check')
    expect(sql).not.toMatch(/create (or replace )?function/i)
  })
})

describe('الأكشن «اختار الشركة هذي»', () => {
  const src = read('lib/actions/need-quotes.ts')
  const fn = src.slice(src.indexOf('export async function chooseNeedSupplierAction'))
  it('يعمل الطلبيات؛ والمطلب اللي يستنّى يحتاج اللي يصادق', () => {
    expect(fn).toContain("requireStaff(locale, 'purchases.order')")
    expect(fn).toContain("request.status === 'submitted' && !actor.permissions.has('purchases.validate')")
  })
  it('عرض الشركة لازم يكون مازال مفتوح، والكمبيالة بتاريخ من اليوم', () => {
    expect(fn).toContain(".eq('supplier_id', supplierId).eq('status', 'submitted')")
    expect(fn).toContain("way === 'traite' && (!DATE.test(due) || due < tunisToday())")
  })
  it('السطر بلا سوم يتنحّى، والطلبية تتبعث بطريقة الخلاص', () => {
    expect(fn).toContain(".delete().eq('order_id', order).lte('unit_price', 0)")
    expect(fn).toContain("payment_way: way, traite_due: way === 'traite' ? due : null, collect_mode: collect, status: 'sent'")
  })
  it('الشيف يتبلّغ بنفس النوع، على بطاقة الشركة', () => {
    expect(fn).toContain("'site_need_decided'")
    expect(fn).toContain("status: collect === 'pickup' ? 'pickup' : 'coming'")
    expect(fn).toContain('#pickup`')
  })
})

describe('الإشعار والشاشات', () => {
  it('نصّ الإشعار باسم الشركة، والرابط يقعد على البطاقة', () => {
    expect(read('lib/notifications.ts')).toContain("p.status === 'pickup' ? k.site_need_pickup : k.site_need_coming")
    expect(read('lib/notification-queries.ts')).toContain('link: pickup ? `${link}#pickup` : link')
  })
  it('الشيف ما يشوفش الأسوام: العروض للمكتب برك، والمبلغ كان من العهدة', () => {
    const page = read('app/[locale]/admin/chantiers/[id]/besoin/[need]/page.tsx')
    // 3ب-2 زادت «الشركات اللي طلبنا منها» في نفس الضربة: للمكتب برك زادة
    // السرعة (11/12/2026): نفس الشرط، القرايات تبدا بكري — للمكتب برك، وعلى طلب ديفي مازال يخدم برك
    expect(page).toContain('const openQuote = quoteRead.then((q) => (q && isQuoteOpen(q.status) ? q : null))')
    expect(page).toContain('const offersRead = started(buyer ? openQuote.then((q) => (q ? needOffers(q.id) : null)) : Promise.resolve(null))')
    expect(page).toContain('const askedRead = started(buyer ? openQuote.then((q) => (q ? needAsked(q.id) : null)) : Promise.resolve(null))')
    expect(page).toContain('const sourcingRead = started(buyer ? needSourcing(id, linesRead) : Promise.resolve(null))')
    expect(page).toContain('const linesRead = buyer ? linesEarly : Promise.resolve([])')
    expect(page).toContain("showAmount={buyer || order.paymentWay === 'ahda'}")
    expect(page).toContain("has('expenses.advance')")
  })
  it('الطلبية: الطريقة في الراس، وشاشة الخلاص تبدا بيها؛ القائمة تقول «تستنّى الخلاص»', () => {
    const order = read('app/[locale]/admin/commandes/[id]/page.tsx')
    expect(order).toContain('defaultValue={wayMethod(order.payment_way)}')
    expect(order).toContain('t.chantier.needs.pickup.ways[order.payment_way')
    expect(read('app/[locale]/admin/achats/page.tsx')).toContain('t.chantier.needs.pickup.toPay')
  })
  it('الهاتف والخريطة: بلا قلب الأرقام، والرابط من «شركاء اللّبنة»', () => {
    const ui = read('components/NeedPickup.tsx')
    expect(ui).toContain('<bdi dir="ltr" className="num">')
    expect(read('lib/need-sourcing-queries.ts')).toContain('directionsHref({ maps_url: s.maps_url')
  })
})

describe('النصوص AR + FR', () => {
  const ar = read('lib/i18n/ar.ts')
  const fr = read('lib/i18n/fr.ts')
  it('كلّ مفتاح في الزوز', () => {
    for (const k of ['titlePickup', 'titleDelivery', 'floatShort', 'floatGive', 'toPay', 'wayTitle', 'collectTitle', 'traiteDue', 'need_supplier_chosen', 'need_choose_quote', 'need_choose_done', 'need_choose_validate', 'need_pay_way', 'need_traite_due', 'site_need_pickup', 'site_need_coming', "'purchase.order_from_need'"]) {
      expect(ar, k).toContain(`${k}:`)
      expect(fr, k).toContain(`${k}:`)
    }
  })
  it('الطرق الأربعة بالزوز لغات، والفرنسي بفراغ رفيع قبل «:» و«?»', () => {
    expect(ar).toContain("ways: { ahda: 'من عهدة الشيف', virement: 'فيرمون', cheque: 'شيك', traite: 'كمبيالة' }")
    expect(fr).toContain('Comment payer l’entreprise ?')
    expect(fr).toContain('Montant TTC :')
  })
})
