import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { amountWords } from '@/lib/amount-words'

/**
 * المبلغ «بلسان القلم» — صاحب المشروع (21/11/2026): «أيّ رقم، تحت منه، باش الناس ما تغلطش».
 * الدينار بثلاث منازل: «106 920,000» مائة وستّة آلاف، لا مائة وستّة ملايين.
 */

const ar = (n: number) => amountWords(n, 'ar')
const fr = (n: number) => amountWords(n, 'fr')

describe('بالعربية: العدد ومعدوده', () => {
  it('أرقام الموقع كما تُعرض اليوم', () => {
    // تقدير دار 120 م² نصف جاهز، سور 380 متراً، ودهن بستّة دنانير للمتر
    expect(ar(106920)).toBe('مائة وستّة آلاف وتسعمائة وعشرون ديناراً')
    expect(ar(130680)).toBe('مائة وثلاثون ألفاً وستّمائة وثمانون ديناراً')
    expect(ar(36100)).toBe('ستّة وثلاثون ألفاً ومائة دينار')
    expect(ar(181440)).toBe('مائة وواحد وثمانون ألفاً وأربعمائة وأربعون ديناراً')
    expect(ar(990)).toBe('تسعمائة وتسعون ديناراً')
    expect(ar(95)).toBe('خمسة وتسعون ديناراً')
    expect(ar(6)).toBe('ستّة دنانير')
    expect(ar(3240)).toBe('ثلاثة آلاف ومائتان وأربعون ديناراً')
  })

  it('واحد، اثنان، الجمع من ثلاثة إلى عشرة، والتمييز من أحد عشر', () => {
    expect(ar(1)).toBe('دينار واحد')
    expect(ar(2)).toBe('ديناران')
    expect(ar(3)).toBe('ثلاثة دنانير')
    expect(ar(10)).toBe('عشرة دنانير')
    expect(ar(11)).toBe('أحد عشر ديناراً')
    expect(ar(12)).toBe('اثنا عشر ديناراً')
    expect(ar(21)).toBe('واحد وعشرون ديناراً')
    expect(ar(59)).toBe('تسعة وخمسون ديناراً')
    expect(ar(99)).toBe('تسعة وتسعون ديناراً')
  })

  it('المئات والآلاف: المفرد بعدها، والمثنّى مضاف', () => {
    expect(ar(100)).toBe('مائة دينار')
    expect(ar(200)).toBe('مائتا دينار')
    expect(ar(119)).toBe('مائة وتسعة عشر ديناراً')
    expect(ar(199)).toBe('مائة وتسعة وتسعون ديناراً')
    // الواحد والاثنان في الآخر: المعدود مرّة وحدة، كيف الشيك (المراجعة، 26/11/2026)
    expect(ar(101)).toBe('مائة ودينار واحد')
    expect(ar(202)).toBe('مائتان وديناران')
    expect(ar(302)).toBe('ثلاثمائة وديناران')
    expect(ar(302.5)).toBe('ثلاثمائة وديناران وخمسمائة ملّيم')
    expect(ar(110)).toBe('مائة وعشرة دنانير')
    expect(ar(1000)).toBe('ألف دينار')
    expect(ar(1001)).toBe('ألف ودينار واحد')
    expect(ar(102_000)).toBe('مائة ألف وألفا دينار')
    expect(ar(2000)).toBe('ألفا دينار')
    expect(ar(3000)).toBe('ثلاثة آلاف دينار')
    expect(ar(10000)).toBe('عشرة آلاف دينار')
    expect(ar(11000)).toBe('أحد عشر ألف دينار')
    expect(ar(20000)).toBe('عشرون ألف دينار')
    expect(ar(20500)).toBe('عشرون ألفاً وخمسمائة دينار')
    expect(ar(100000)).toBe('مائة ألف دينار')
    expect(ar(200000)).toBe('مائتا ألف دينار')
    expect(ar(250000)).toBe('مائتان وخمسون ألف دينار')
    // 11/12/2026: «مائة وألف» تتقرا 1 100 — الألف يتعاود بعد المائة
    expect(ar(101000)).toBe('مائة ألف وألف دينار')
    expect(ar(101_606.905)).toBe('مائة ألف وألف وستّمائة وستّة دنانير وتسعمائة وخمسة ملّيمات')
    expect(ar(201_000)).toBe('مائتا ألف وألف دينار')
    expect(ar(302_250)).toBe('ثلاثمائة ألف وألفان ومائتان وخمسون ديناراً')
    expect(ar(101_000_000)).toBe('مائة مليون ومليون دينار')
    expect(ar(1101)).toBe('ألف ومائة ودينار واحد')
  })

  it('الملايين والمليارات', () => {
    expect(ar(1_000_000)).toBe('مليون دينار')
    expect(ar(2_000_000)).toBe('مليونا دينار')
    expect(ar(3_000_000)).toBe('ثلاثة ملايين دينار')
    expect(ar(1_500_000)).toBe('مليون وخمسمائة ألف دينار')
    expect(ar(12_345_678)).toBe('اثنا عشر مليوناً وثلاثمائة وخمسة وأربعون ألفاً وستّمائة وثمانية وسبعون ديناراً')
    expect(ar(1_000_000_000)).toBe('مليار دينار')
  })

  it('الملّيمات: آجرّة بثمانمائة ملّيم، وكيس إسمنت بتسعة وعشرين ديناراً وخمسمائة', () => {
    expect(ar(0.8)).toBe('ثمانمائة ملّيم')
    expect(ar(29.5)).toBe('تسعة وعشرون ديناراً وخمسمائة ملّيم')
    expect(ar(0.001)).toBe('ملّيم واحد')
    expect(ar(0.002)).toBe('ملّيمان')
    expect(ar(0.005)).toBe('خمسة ملّيمات')
    expect(ar(0.05)).toBe('خمسون ملّيماً')
    expect(ar(1.25)).toBe('دينار واحد ومائتان وخمسون ملّيماً')
    expect(ar(0)).toBe('صفر دينار')
  })

  it('كسور الحساب لا تبدّل المبلغ: نفس ما يُعرض بالأرقام', () => {
    // 0.1 + 0.2 = 0.30000000000000004
    expect(ar(0.1 + 0.2)).toBe('ثلاثمائة ملّيم')
    expect(ar(118800.0000001)).toBe('مائة وثمانية عشر ألفاً وثمانمائة دينار')
    expect(ar(999.9996)).toBe('ألف دينار')
  })
})

describe('بالفرنسية', () => {
  it('أرقام الموقع', () => {
    expect(fr(106920)).toBe('cent six mille neuf cent vingt dinars')
    expect(fr(130680)).toBe('cent trente mille six cent quatre-vingts dinars')
    expect(fr(36100)).toBe('trente-six mille cent dinars')
    expect(fr(6)).toBe('six dinars')
    expect(fr(29.5)).toBe('vingt-neuf dinars et cinq cents millimes')
    expect(fr(0.8)).toBe('huit cents millimes')
  })

  it('قواعد الفرنسية: et un، soixante-dix، quatre-vingts، cents، mille', () => {
    expect(fr(0)).toBe('zéro dinar')
    expect(fr(1)).toBe('un dinar')
    expect(fr(21)).toBe('vingt et un dinars')
    expect(fr(70)).toBe('soixante-dix dinars')
    expect(fr(71)).toBe('soixante et onze dinars')
    expect(fr(80)).toBe('quatre-vingts dinars')
    expect(fr(81)).toBe('quatre-vingt-un dinars')
    expect(fr(91)).toBe('quatre-vingt-onze dinars')
    expect(fr(99)).toBe('quatre-vingt-dix-neuf dinars')
    expect(fr(100)).toBe('cent dinars')
    expect(fr(200)).toBe('deux cents dinars')
    expect(fr(201)).toBe('deux cent un dinars')
    expect(fr(1000)).toBe('mille dinars')
    expect(fr(2000)).toBe('deux mille dinars')
    expect(fr(80000)).toBe('quatre-vingt mille dinars')
    expect(fr(200000)).toBe('deux cent mille dinars')
    expect(fr(1_000_000)).toBe('un million de dinars')
    expect(fr(2_000_000)).toBe('deux millions de dinars')
    expect(fr(2_500_000)).toBe('deux millions cinq cent mille dinars')
    expect(fr(0.001)).toBe('un millime')
  })
})

describe('ما لا يُكتب', () => {
  it('قيمة غير رقمية أو خارج الحدّ: لا حروف خاطئة', () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, 1e15]) {
      expect(ar(bad)).toBe('')
      expect(fr(bad)).toBe('')
    }
  })

  it('السالب يقولها', () => {
    expect(ar(-50)).toBe('ناقص خمسون ديناراً')
    expect(fr(-50)).toBe('moins cinquante dinars')
  })
})

describe('تحت كلّ مبلغ يراه الحريف', () => {
  const read = (file: string) => readFileSync(file, 'utf8')
  const count = (source: string, needle: string) => source.split(needle).length - 1

  // شاشات الحريف والزائر التي تعرض مبالغ: التقدير، الكاتالوج، «مشروعي»، العرض، الديفي، النماذج، طرق البناء
  const SCREENS = [
    'app/[locale]/simulateur/simulateur-view.tsx',
    'app/[locale]/choix/choix-view.tsx',
    'app/[locale]/choix/[ref]/page.tsx',
    'app/[locale]/partenaires/[ref]/page.tsx',
    'app/[locale]/modeles/[slug]/page.tsx',
    'app/[locale]/methodes/page.tsx',
    'app/[locale]/publicite/page.tsx',
    'app/[locale]/commencer/page.tsx',
    'app/[locale]/citoyen/(espace)/page.tsx',
    'app/[locale]/citoyen/(espace)/demandes/[id]/page.tsx',
    'app/[locale]/citoyen/(espace)/demandes/nouvelle/page.tsx',
    'components/espaces/client/SendView.tsx',
    'app/[locale]/citoyen/(espace)/demandes/[id]/offre/[offre]/page.tsx',
    'components/espaces/client/OfferView.tsx',
    // فضاء الحريف كيما «استوديو التصميم» (07/12/2026)
    'app/[locale]/citoyen/(espace)/devis/page.tsx',
    'components/espaces/client/DevisView.tsx',
    'components/client/ClientParts.tsx',
    'components/client/ClientPaymentsCard.tsx',
    'components/BoardView.tsx',
  ]

  it('كلّ مبلغ في هذه الشاشات وتحته حروفه: عدد الحروف = عدد المبالغ', () => {
    for (const file of SCREENS) {
      const source = read(file)
      expect(count(source, '<AmountWords '), file).toBe(count(source, 'formatMoney('))
    }
  })

  it('مجموع الديفي بالحروف، على الشاشة وفي ورقة الطباعة', () => {
    const parts = read('components/EstimateParts.tsx')
    const table = parts.slice(parts.indexOf('export function TotalsTable'), parts.indexOf('function MaterialLineView'))
    expect(table).toContain('<p id="estimate-words" className="text-end">')
    expect(table).toContain('<AmountWords amount={totals.ht} locale={locale} label')
  })

  it('الحروف سطر وحده تحت الرقم، خارج `.num` (الرقم لا ينكسر، والحروف ترجع للسطر)', () => {
    const component = read('components/AmountWords.tsx')
    expect(component).toContain('amountWords(Number(amount), locale)')
    expect(component).toContain("${block ? 'block' : ''} text-xs")
    expect(component).not.toMatch(/className=\{`[^`]*\bnum\b/)
    // لا مبلغ يُحسب في المكوّن ولا في الدالّة: نفس القيمة المعروضة
    expect(read('lib/amount-words.ts')).not.toMatch(/sb\(\)|formatMoney/)
  })
})

describe('وفي الإدارة، فضاء الشريك، الباكات والفواتير — كلمته: «إيه، زيدهم»', () => {
  const read = (file: string) => readFileSync(file, 'utf8')
  const count = (source: string, needle: string) => source.split(needle).length - 1
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : e.name.endsWith('.tsx') ? [`${dir}/${e.name}`] : []))

  // مبالغ بلا حروف، وسببها: داخل جملة أو تسمية قائمة اختيار (لا سطر تحتها)، أو ثمن مشطوب
  const WITHOUT: Record<string, number> = {
    'app/[locale]/admin/achats/[id]/page.tsx': 1, // «كلفة النقل: …» داخل جملة
    'app/[locale]/admin/projets/[id]/budget/page.tsx': 1, // سطر الطيّة «المصاريف (n) · المجموع» (كان تلميح البطاقة)
    // compact (08/12): the fold's one line «المجاميع · HT · TTC»; the table right under it says both in words
    'app/[locale]/admin/devis/[id]/page.tsx': 2,
    'app/[locale]/admin/abonnements/page.tsx': 2, // تسمية الباك في قائمة اختيار: ثمن الشهر وثمن العام
    'app/[locale]/admin/factures/page.tsx': 6, // سبع بلاطات مبالغ يرسمها سطر واحد
    'components/PartnerPackCard.tsx': 2, // تسمية الباك في قائمة اختيار
    // the welcome months' line at 0 (owner 10/12/2026): «0,000» twice, written once; AmountWords draws no words for 0
    'components/PackInvoice.tsx': 1,
    'components/PackProforma.tsx': 1,
    'components/PackPrice.tsx': 1, // «بدل …» المشطوب
    'components/PackChoicePrice.tsx': 1, // «عوض …» المشطوب (ثمن 12 شهر)
    // «تحليل المصاريف» (09/12/2026): the figure beside each bar of a chart; the bar opens its list, with the words
    'app/[locale]/admin/depenses/analyse/page.tsx': 1,
    // the invoice rows on a phone (manager 09/12/2026, the owner): the figure only, its words are on the invoice itself
    'app/[locale]/fournisseur/(portal)/abonnement/page.tsx': 1,
  }
  const COMPONENTS = ['ClientOffersList', 'ProjectTracking', 'gestion', 'price', 'EstimateParts', 'PackInvoice', 'PackPrice', 'PackChoicePrice', 'PackProforma', 'PartnerPackCard', 'PartnerStatement'].map((name) => `components/${name}.tsx`)

  it('كلّ مبلغ وتحته حروفه، في كلّ صفحة إدارة وكلّ صفحة شريك', () => {
    const files = [...walk('app/[locale]/admin'), ...walk('app/[locale]/fournisseur'), ...COMPONENTS]
    let seen = 0
    for (const file of files) {
      const source = read(file)
      const money = count(source, 'formatMoney(')
      if (money === 0) continue
      seen++
      // V4 kit (agent 3): the kit's <Stat … amount={…}> tile draws the words under its number (components/admin/kit/Stats.tsx)
      const kitTiles = source.includes("from '@/components/admin/kit'") ? (source.match(/<Stat\b[^>]*?\bamount=\{/g) ?? []).length : 0
      const words = count(source, '<AmountWords ') + kitTiles
      expect(words, file).toBe(money - (WITHOUT[file] ?? 0))
    }
    expect(seen).toBeGreaterThan(30)
  })

  it('فاتورة الباك: مبلغها «بلسان القلم»، والتخفيض والمجاميع بحروفها', () => {
    const invoice = read('components/PackInvoice.tsx')
    expect(invoice).toContain('<AmountWords amount={invoice.amount_ttc} locale={locale} label className="text-ink" />')
    for (const amount of ['invoice.amount_ht', 'invoice.amount_vat', 'invoice.discount_amount']) expect(invoice, amount).toContain(`<AmountWords amount={${amount}} locale={locale} />`)
    // معاينة الفاتورة قبل الموافقة على طلب الباك: نفس الأرقام بحروفها
    const preview = read('components/ApproveRequestForm.tsx')
    for (const amount of ['quote.full', 'quote.discount', 'quote.ht', 'quote.vat', 'quote.ttc']) expect(preview, amount).toContain(`<AmountWords amount={${amount}} locale={locale} />`)
  })

  it('الخانة الفارغة بلا حروف، وبلاطة الرقم تحمل حروفها تحتها', () => {
    expect(read('components/AmountWords.tsx')).toContain("amount === null || amount === undefined ? ''")
    expect(read('components/ui.tsx')).toContain('{sub}')
    expect(read('app/[locale]/admin/finances/page.tsx')).toContain('sub={<AmountWords amount={budgetTotal} locale={locale} />}')
  })
})
