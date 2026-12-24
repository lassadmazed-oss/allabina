import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { LBINA_DEFAULTS } from '@/lib/lbina'
import { TRADES } from '@/lib/partners'
import {
  MAP_REGIONS,
  MAP_TILES,
  PARTNER_GROUPS,
  TUNISIA_VIEW,
  directionsHref,
  groupOf,
  inTunisia,
  isPartnerGroup,
  parsePin,
  perkIn,
  stageList,
  stagesForCategory,
  stagesForTrade,
  whatsappOf,
} from '@/lib/shuraka'

/**
 * «شركاء اللّبنة» (05/12/2026): الواجهة اللي بعثها صاحب المشروع (code_artifact.html) على معطياتنا.
 * قراراتو: Leaflet ودبّوس لكلّ شركة، الامتياز تكتبو الإدارة برك، تبويب الاعتماد بلا تقييمات.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const SQL = read('supabase/migrations/20270326090000_shuraka.sql')
const OLD_VIEW = read('supabase/migrations/20270313090000_textes_francais.sql')
// الدليل = partenaires.html (07/12/2026): الصفحة في الخادم، والحركة في PartnersDirectory
const DIRECTORY = [read('app/[locale]/partenaires/partenaires-view.tsx'), read('components/ds/partenaires/PartnersDirectory.tsx')].join('\n')
// صفحة الشركة = partenaire.html (07/12/2026): الصفحة + PartnerDs (الخادم) + PartnerLive (الحركة)
const PAGE = ['app/[locale]/partenaires/[ref]/page.tsx', 'components/ds/partenaire/PartnerDs.tsx', 'components/ds/partenaire/PartnerLive.tsx'].map(read).join(' ')
const MAP = read('components/PartnersMap.tsx')
const PICKER = read('components/MapPicker.tsx')
const CSS = read('app/globals.css')
const STAGES = LBINA_DEFAULTS.stages

describe('المجموعات الكبار', () => {
  it('أربعة، بلا «هندسة مدنية» (ما عندهاش صنف عندنا)', () => {
    expect(PARTNER_GROUPS).toEqual(['fournisseurs', 'architectes', 'beton', 'banques'])
    expect(isPartnerGroup('beton')).toBe(true)
    expect(isPartnerGroup('ingenieurs')).toBe(false)
    expect(isPartnerGroup(undefined)).toBe(false)
  })

  it('كلّ صنف في مجموعة وحدة', () => {
    expect(groupOf('architecte')).toBe('architectes')
    expect(groupOf('architecteinterieur')).toBe('architectes')
    expect(groupOf('beton')).toBe('beton')
    expect(groupOf('prefabrique')).toBe('beton')
    expect(groupOf('banque')).toBe('banques')
    expect(groupOf('materiaux')).toBe('fournisseurs')
    for (const trade of TRADES) expect(PARTNER_GROUPS).toContain(groupOf(trade))
  })
})

describe('الربط ببرنامج «لبنة بلبنة»', () => {
  it('المعماري والبنك بـ «شكون يتدخّل»، والباقي بأصناف الكاتالوج', () => {
    const archi = stagesForTrade('architecte', STAGES)
    expect(archi.length).toBeGreaterThan(0)
    for (const id of archi) expect(STAGES.find((s) => s.id === id)?.who).toContain('architecte')
    for (const id of stagesForTrade('banque', STAGES)) expect(STAGES.find((s) => s.id === id)?.who).toContain('banque')
    const kitchen = stagesForTrade('cuisine', STAGES)
    expect(kitchen).toEqual(STAGES.filter((s) => s.cats.includes('cuisine')).map((s) => s.id))
  })

  it('صنف بلا مرحلة واضحة ما يتربطش — ما نخترعوش', () => {
    expect(stagesForTrade('materiaux', STAGES)).toEqual([])
    expect(stagesForTrade('cuisine', [])).toEqual([])
  })

  it('مرحلة القطعة من صنفها، والأرقام بزوز أرقام', () => {
    for (const s of stagesForCategory('peinture', STAGES)) expect(s.cats).toContain('peinture')
    expect(stagesForCategory('inconnu', STAGES)).toEqual([])
    expect(stageList([1, 15, 18])).toBe('01 · 15 · 18')
    expect(stageList([])).toBe('')
  })

  it('الروابط تبان كي البرنامج محلول برك', () => {
    expect(PAGE).toContain('const stages = lbina.enabled ? lbina.params.stages : []')
  })
})

describe('الهاتف وواتساب', () => {
  it('الجوّال التونسي برك', () => {
    expect(whatsappOf('98 124 111')).toBe('21698124111')
    expect(whatsappOf('+216 22 333 444')).toBe('21622333444')
    expect(whatsappOf('55.123.456')).toBe('21655123456')
    expect(whatsappOf('71 234 567')).toBeNull()
    expect(whatsappOf('1234')).toBeNull()
    expect(whatsappOf(null)).toBeNull()
  })

  it('على الرقم العمومي (اللي يبان كي الباك فيه «الهاتف»)', () => {
    // الشركة «مثال» ما عندهاش رقم حقيقي: واتساب اللّبنة
    expect(PAGE).toContain('const whatsapp = example ? null : whatsappOf(partner.phone)')
    expect(OLD_VIEW).toContain('case when p.shows_phone then s.phone end as phone')
  })
})

describe('الدبّوس', () => {
  it('الزوز فارغين = نحّاه، الزوز في تونس = البلاصة، غير هكّا = غلطة', () => {
    expect(parsePin('', '')).toBeNull()
    expect(parsePin(null, undefined)).toBeNull()
    expect(parsePin('34,7406', '10.7603')).toEqual({ lat: 34.7406, lng: 10.7603 })
    expect(parsePin(' 34.123456 ', '10.1')).toEqual({ lat: 34.12346, lng: 10.1 })
    expect(parsePin('48.85', '2.35')).toBe('invalid')
    expect(parsePin('34.7', '')).toBe('invalid')
    expect(parsePin('abc', '10')).toBe('invalid')
  })

  it('أزرار البلايص ووسط الخريطة في تونس', () => {
    for (const r of MAP_REGIONS) expect(inTunisia(r.lat, r.lng), r.code).toBe(true)
    expect(inTunisia(TUNISIA_VIEW.lat, TUNISIA_VIEW.lng)).toBe(true)
    for (const r of MAP_REGIONS) {
      expect(ar.shuraka.map.regions[r.code]).toBeTruthy()
      expect(fr.shuraka.map.regions[r.code]).toBeTruthy()
    }
  })

  it('«الطريق»: رابط الخريطة اللي حطّاه، وإلّا من الدبّوس', () => {
    expect(directionsHref({ maps_url: 'https://maps.app.goo.gl/x', lat: 34.7, lng: 10.7 })).toBe('https://maps.app.goo.gl/x')
    expect(directionsHref({ maps_url: null, lat: 34.7, lng: 10.7 })).toBe('https://www.google.com/maps/search/?api=1&query=34.7,10.7')
    expect(directionsHref({ maps_url: null, lat: null, lng: null })).toBeNull()
  })

  it('الشريك يحطّو من «فضائي»، والإدارة تصلّحو', () => {
    // الخطوة 2 «أوقات العمل والموقع» (P2، 07/12/2026)، تتحفظ بـsavePageStepAction بنفس القاعدة
    expect(read('app/[locale]/fournisseur/(portal)/vitrine/lieu/page.tsx')).toContain('<MapPicker idPrefix="v-pin"')
    expect(read('lib/actions/esp-partenaire.ts')).toContain("if (pin === 'invalid') redirect(")
    const partnerActions = read('lib/actions/partners.ts')
    expect(partnerActions).toContain("if (pin === 'invalid') redirect(withFlash(")
    expect(read('components/admin/areas/partners/FileSection.tsx')).toContain('<MapPicker idPrefix="a-pin"')
  })
})

describe('الامتياز: الإدارة برك', () => {
  it('عملية الإدارة بصلاحية بطاقة الشريك، مسجّلة، والحافظة العمومية تتفرّغ', () => {
    const actions = read('lib/actions/suppliers.ts')
    const start = actions.indexOf('export async function saveSupplierShowcaseAction(')
    const body = actions.slice(start, actions.indexOf('\nexport async function', start + 10))
    expect(body).toContain("requireStaff(locale, 'suppliers.file')")
    expect(body).toContain("audit(actor, 'supplier.showcase'")
    expect(body).toContain('revalidatePublic(base)')
    expect(body).toContain("'perk_invalid'")
    expect(body).toContain("'pin_invalid'")
  })

  it('الشريك ما يكتبوش', () => {
    expect(read('lib/actions/partners.ts')).not.toContain('perk_')
    expect(read('app/[locale]/fournisseur/(portal)/vitrine/page.tsx')).not.toContain('perk_')
  })

  it('بالفرنسية كي يكون، وإلّا الأصل', () => {
    const row = { perk_label: '-15 %', perk_text: 'على الجليز', perk_label_fr: null, perk_text_fr: 'Sur le carrelage' }
    expect(perkIn('fr', row)).toEqual({ label: '-15 %', text: 'Sur le carrelage' })
    expect(perkIn('ar', row)).toEqual({ label: '-15 %', text: 'على الجليز' })
  })
})

describe('الترحيل', () => {
  it('يزيد برك', () => {
    expect(SQL).not.toMatch(/drop\s+(table|column|view)/i)
    expect(SQL).not.toMatch(/\bdelete\s+from\b|\btruncate\b|\bupdate\s+suppliers\b/i)
    for (const col of ['lat numeric(8, 5)', 'lng numeric(8, 5)', 'perk_label text', 'perk_text text', 'perk_label_fr text', 'perk_text_fr text']) expect(SQL).toContain(`add column if not exists ${col}`)
    expect(SQL).toContain('check ((lat is null) = (lng is null))')
    expect(SQL).toContain('check (lat is null or lat between 30 and 38)')
  })

  it('النظرة بنفس تعريفها والخانات الجديدة في الآخر', () => {
    const selectOf = (src: string) => {
      const at = src.indexOf('create or replace view partner_directory')
      return src.slice(src.indexOf('select', at), src.indexOf('\nfrom suppliers s', at))
    }
    const before = selectOf(OLD_VIEW)
    const after = selectOf(SQL)
    expect(after.startsWith(`${before},`)).toBe(true)
    expect(after.slice(before.length)).toBe(',\n  s.lat, s.lng, s.perk_label, s.perk_text, s.perk_label_fr, s.perk_text_fr')
    const rest = (src: string) => {
      const at = src.indexOf('create or replace view partner_directory')
      return src.slice(src.indexOf('\nfrom suppliers s', at), src.indexOf(';', src.indexOf('\nfrom suppliers s', at)))
    }
    expect(rest(SQL)).toBe(rest(OLD_VIEW))
  })

  it('الشفرة تقرا الخانات الجديدة من النظرة', () => {
    expect(read('lib/partner-queries.ts')).toContain("presentation_fr, lat, lng, perk_label, perk_text, perk_label_fr, perk_text_fr, pinned_at'")
  })
})

describe('الدليل', () => {
  it('المجموعات، الامتياز والمميّز في العنوان', () => {
    expect(read('middleware.ts')).toContain("partenaires: ['metier', 'zone', 'q', 'p', 'groupe', 'avantage', 'vedette']")
    expect(DIRECTORY).toContain('id="partner-groups"')
    expect(DIRECTORY).toContain('id="f-avantage"')
    expect(DIRECTORY).toContain('id="f-vedette"')
  })

  it('«بطاقات فقط» / «بطاقات + خريطة» / «خريطة كبيرة»: راديو، والخريطة ما تتحمّلش كان كي تختارها', () => {
    // التصميم الجديد (07/12/2026): التصميم ما فيهش خريطة — البطاقات أوّلاً كيما هو، والخريطة بالاختيار
    expect(DIRECTORY).toContain('name="shuraka-layout"')
    expect(DIRECTORY).toContain("useState<DirLayout>('grid')")
    expect(DIRECTORY).toContain('checked={layout === mode}')
    expect(DIRECTORY).toContain("{layout !== 'map' && (")
    const css = read('styles/ds-b2/partenaires.css')
    expect(css).toContain(':where(.ds-c-partenaires) .ds-pp-layout label:has(input:checked)')
    expect(css).toContain(':where(.ds-c-partenaires) .ds-pp-map.is-big .ds-pp-map-box')
  })

  it('البطاقة تضوّي دبّوسها', () => {
    expect(DIRECTORY).toContain('data-pin={p.pin ? p.slug : undefined}')
    expect(MAP).toContain("closest<HTMLElement>('[data-pin]')")
  })
})

describe('الخريطة: السرعة والأمان', () => {
  it('Leaflet يتحمّل كي توصل الخريطة قدّام العين برك', () => {
    for (const src of [MAP, PICKER]) {
      expect(src).not.toMatch(/^import (?!type )[^\n]*from 'leaflet'/m)
      expect(src).toContain("import('leaflet')")
      expect(src).toContain('new IntersectionObserver(')
    }
  })

  it('الاسم والعنوان نصّ، موش HTML', () => {
    expect(MAP).not.toContain('innerHTML')
    expect(MAP).toContain('name.textContent = pin.name')
    expect(MAP).toMatch(/html: `<span class="shuraka-pin\$\{single \? ' is-active' : ''\}"><span class="shuraka-pin-icon">\$\{iconMarkup\(iconOf\(pin\.icon\), 17\)\}<\/span><\/span>`/)
  })

  it('مربّعات الخريطة من سيرفر واحد، في الـ CSP', () => {
    expect(MAP_TILES.url).toBe('https://tile.openstreetmap.org/{z}/{x}/{y}.png')
    expect(read('next.config.mjs')).toContain(MAP_TILES.origin)
    expect(MAP_TILES.attribution).toContain('OpenStreetMap')
  })

  it('طبقات Leaflet ما تطلعش فوق الرأس اللاصق', () => {
    expect(CSS).toMatch(/\.shuraka-map,\s*\.shuraka-picker \{\s*isolation: isolate;/)
  })
})

describe('صفحة الشركة', () => {
  // التصميم (partenaire.html، 07/12/2026) ما عندوش تبويبات: الأقسام تحت بعضها، بنفس المعرّفات (#location، #trust)
  it('الأقسام تحت بعضها: المنتجات، «عن الشركة» والمربّعات (#trust)، «وين تلقاهم» بالخريطة (#location)', () => {
    const order = ['id="partner-articles"', 'id="architect-designs"', '<dl className="pv-facts" id="trust">', '<section className="pv-sec" id="location"', 'id="pv-others-t"'].map((x) => PAGE.indexOf(x))
    expect(order.every((i) => i > 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(PAGE).toContain('<PartnersMap pins={pin} mode="single"')
  })

  it('«اطلب» يهزّ لبطاقة الطلب #contact اللي تتبعك (وفي التليفون الشريط)', () => {
    expect(PAGE).toContain('<aside className="pv-side" id="contact" aria-labelledby="pv-ask-title">')
    expect(PAGE).toContain('<a className="btn-hero magnetic pv-ask" href="#contact" data-ask-btn>')
    expect(PAGE).toContain('<a className="pv-dock-ask" href="#contact" data-ask-btn tabIndex={-1}>')
    expect(PAGE).toContain("const a = (e.target as Element).closest('[data-ask-btn]')")
  })

  it('بلا تقييمات مكتوبة بالقلم', () => {
    expect(PAGE).toContain("L('الآراء تجي كي يكمّل الحريف مشروعه معاهم.'")
    expect(PAGE).not.toMatch(/rating|★/i)
  })

  it('في الطباعة: الأقسام الكلّ تبان في عمود، بلا الأزرار والفورم والخريطة', () => {
    // الصفحة ولّات أقسام (partenaire.html) عوض التبويبات: قواعد .shuraka-tabs القديمة تنحّات من globals.css
    expect(CSS).not.toContain('.shuraka-tabs')
    expect(CSS).toMatch(/@media print \{\s*\.shuraka-map \{\s*display: none !important;/)
    const ds = read('styles/ds-b2/partenaire.css')
    expect(ds).toContain(':where(.ds-c-partenaire) .pv-grid { grid-template-columns: minmax(0, 1fr); }')
    expect(ds).toContain(':where(.ds-c-partenaire) .pv-side .pv-form, :where(.ds-c-partenaire) .pv-side .pv-done { display: none !important; }')
  })
})

describe('النصوص', () => {
  it('نفس المفاتيح بالعربية والفرنسية', () => {
    const keys = (o: unknown, prefix = ''): string[] =>
      o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => keys(v, `${prefix}${k}.`)) : [prefix.slice(0, -1)]
    expect(keys(fr.shuraka).sort()).toEqual(keys(ar.shuraka).sort())
    for (const code of ['pin_invalid', 'perk_invalid'] as const) {
      expect(ar.err[code]).toBeTruthy()
      expect(fr.err[code]).toBeTruthy()
    }
  })
})
