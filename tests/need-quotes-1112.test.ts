import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { QUOTE_MAX_SUPPLIERS, QUOTE_PRESELECT, lineMaterial, pickedSuppliers, preselectSuppliers } from '@/lib/need-lines'

// «اطلب ديفي» من طلب الشيف — القطعة 2 من الشراءات (11/12/2026، Saif: «الدوفي نطلبوه من برشا شركات … تظهر لنا اقرب
// شركه للشانتي»، ثمّ «اي ابنيها بالاقتراحات هذي»: المكتوب باليد يتبعث كيما هو، 3 مختارين، يوافق على الطلب، التليفون
// للشركة اللي ما عندهاش فضاء).

const read = (p: string): string => readFileSync(p, 'utf8')
const isId = (v: string): boolean => /^[0-9a-f-]{36}$/.test(v)
const id = (n: number): string => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`

describe('الشركات المختارة من الأوّل', () => {
  it('الأقرب اللي عندها أسوام (بترتيب «شكون يبيع؟»)، 3 برك', () => {
    const sellers = [{ supplierId: 'a' }, { supplierId: 'b' }, { supplierId: 'c' }, { supplierId: 'd' }]
    expect(preselectSuppliers(sellers, [{ id: 'x' }, { id: 'a' }])).toEqual(['a', 'b', 'c'])
    expect(QUOTE_PRESELECT).toBe(3)
  })
  it('كان الشركات اللي عندها أسوام ما يكمّلوش، الأقرب من الباقي، بلا تكرار', () => {
    expect(preselectSuppliers([{ supplierId: 'b' }], [{ id: 'x' }, { id: 'b' }, { id: 'y' }, { id: 'z' }])).toEqual(['b', 'x', 'y'])
    expect(preselectSuppliers([], [{ id: 'x' }])).toEqual(['x'])
    expect(preselectSuppliers([], [])).toEqual([])
  })
  it('من الفورم: معرّفات صحيحة برك، بلا تكرار؛ الحدّ 10', () => {
    expect(pickedSuppliers([id(1), ` ${id(2)} `, id(1), 'x', ''], isId)).toEqual([id(1), id(2)])
    expect(QUOTE_MAX_SUPPLIERS).toBe(10)
  })
})

describe('السطر المكتوب باليد يتقرا باسمو', () => {
  it('سلعة من الكاتالوج تقعد كيما هي؛ بلاش، الاسم في الزوز لغات وref فارغ', () => {
    expect(lineMaterial({ ref: 'MAT-1', name_ar: 'إسمنت', name_fr: 'Ciment' }, null)).toEqual({ ref: 'MAT-1', name_ar: 'إسمنت', name_fr: 'Ciment' })
    expect(lineMaterial({ name_ar: 'إسمنت', name_fr: 'Ciment' }, null)).toEqual({ ref: '', name_ar: 'إسمنت', name_fr: 'Ciment' })
    expect(lineMaterial(null, ' coude pvc d 125/45 ')).toEqual({ ref: '', name_ar: 'coude pvc d 125/45', name_fr: 'coude pvc d 125/45' })
    expect(lineMaterial(null, null).name_ar).toBe('—')
  })
})

describe('الترحيلة 20270428090000', () => {
  const sql = read('supabase/migrations/20270428090000_achats_demande_devis.sql')
  it('المطلب والطلبية يقبلو سطر بلا سلعة، بشرط الاسم', () => {
    expect(sql).toContain('alter table purchase_request_items alter column material_id drop not null')
    expect(sql).toContain('alter table purchase_order_items alter column material_id drop not null')
    expect(sql.match(/material_id is not null or label is not null/g)?.length).toBe(2)
  })
  it('المطلب مربوط بطلب الشيف، والطلبية تاخذ الاسم', () => {
    expect(sql).toContain('add column if not exists need_id uuid references site_needs (id) on delete set null')
    expect(sql).toContain('insert into purchase_order_items (order_id, material_id, label, unit_code')
    expect(sql).toContain('select v_order, i.material_id, i.label, i.unit_code')
  })
  it('بلا أنواع إشعارات جديدة (الجلسة الأخرى تعاود تكتب القائمة)', () => {
    expect(sql).not.toContain('notifications_kind_check')
  })
})

describe('الأكشن «اطلب ديفي»', () => {
  const src = read('lib/actions/need-quotes.ts')
  it('صلاحية المطالب، والموافقة على الطلب اللي يستنّى تحتاج صلاحيتها', () => {
    expect(src).toContain("requireStaff(locale, 'purchases.request')")
    expect(src).toContain("need.status === 'sent' && !actor.permissions.has('purchases.needs')")
  })
  it('طلب ديفي واحد يخدم لكلّ طلب، والشركات نفس اللي في «شكون يبيع؟»', () => {
    expect(src).toContain("redirect(back('err', 'need_quote_open'))")
    expect(src).toContain('QUOTE_MAX_SUPPLIERS')
    expect(src).toContain(".not('trade', 'in', NOT_SELLERS)")
    expect(src).toContain(".is('deleted_at', null)")
  })
  it('المكتوب باليد يمشي باسمو، والمطلب يتبعث (هكّا الشركات يجيها «rfq»)', () => {
    expect(src).toContain('label: l.material_id ? null : l.label')
    expect(src).toContain("status: 'submitted'")
    expect(src).toContain("need_id: need.id")
  })
  it('كان حاجة طاحت، المسودّة تتنحّى وما يتبعث شيء', () => {
    expect(src).toContain(".delete().eq('id', request.id).eq('status', 'draft')")
  })
  it('ما يتصدّرش كأكشن حاجة موش أكشن (ملفّ use server)', () => {
    expect(src.startsWith("'use server'")).toBe(true)
    expect(src.match(/^export /gm)?.length).toBe(2)
    expect(read('lib/actions/purchases.ts')).toContain('\nasync function estimateRequest(')
  })
})

describe('الشاشات تقرا السطر المكتوب باليد', () => {
  it('المطلب، عرض الشركة، الطلبية، وطلبيات الحضيرة', () => {
    expect(read('app/[locale]/admin/achats/[id]/page.tsx')).toContain('lineMaterial(i.materials, i.label)')
    expect(read('lib/supplier-rfq.ts').match(/lineMaterial\(i\.materials, i\.label\)/g)?.length).toBe(2)
    expect(read('lib/orders.ts')).toContain('lineMaterial(i.materials, label)')
    expect(read('lib/site-day-queries.ts')).toContain('lineMaterial(i.materials, i.label)')
  })
  it('خانة السوم عند الشركة عندها id وحدها حتّى بلا مرجع', () => {
    expect(read('app/[locale]/fournisseur/(portal)/demandes/[id]/page.tsx')).toContain('id={`price-${i.material.ref || i.id}`}')
  })
  it('السوم المرجعي ما يتحسبش على سطر بلا سلعة، والديفي متاع الحريف ما ياخذوش', () => {
    expect(read('lib/gestion.ts')).toContain('if (!item.material_id) {')
    expect(read('lib/actions/estimates.ts')).toContain('l.purchase_request_items?.material_id && Number(l.unit_price) > 0')
  })
  it('الفورم: المختارين من الأوّل، التليفون للي ما عندهاش فضاء، والرابط للمقارنة', () => {
    const ui = read('components/NeedSourcing.tsx')
    expect(ui).toContain('defaultChecked={preselected.includes(c.id)}')
    expect(ui).toContain('n.askNoSpace')
    expect(ui).toContain('<bdi dir="ltr" className="num">')
    expect(ui).toContain('/admin/achats/${ask.quote.id}#quotes')
  })
})

describe('النصوص AR + FR', () => {
  const ar = read('lib/i18n/ar.ts')
  const fr = read('lib/i18n/fr.ts')
  it('كلّ مفتاح في الزوز', () => {
    for (const k of ['askTitle', 'askHint', 'askApproves', 'askDeadline', 'askSend', 'askSpace', 'askNoSpace', 'askNoLines', 'askNoCompany', 'quoteSent', 'quoteOpen', 'need_quotes_sent', 'need_quote_rights', 'need_quote_open', 'need_quote_no_lines', 'need_quote_suppliers', 'need_quote_many', "'purchase.request_from_need'"]) {
      expect(ar, k).toContain(`${k}:`)
      expect(fr, k).toContain(`${k}:`)
    }
  })
  it('الأعداد تتبع الرقم، والفرنسي بفراغ رفيع قبل «:»', () => {
    expect(ar).toContain("quoteSent: 'طلب الديفي {ref}: تبعث لـ{c} {c|شركة|شركات}، ردّ منهم {a}.'")
    expect(fr).toContain('{c} {c|entreprise|entreprises}, {a} {a|réponse|réponses}')
    expect(fr).toContain('Sans espace : à appeler')
  })
})
