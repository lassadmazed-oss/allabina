import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { THIN_NBSP, formatDate, formatMoney, formatNumber, formatQuantity, parseDecimal, toAsciiDigits } from '@/lib/format'
import { slugify } from '@/lib/form'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { espAdmin } from '@/lib/i18n/esp-admin'

const LRI = '⁦'
const PDI = '⁩'

describe('الأرقام لا تنقلب ولا تنكسر', () => {
  it('لاتينية، بفاصلة عشرية وفراغ رفيع بين الآلاف', () => {
    expect(formatNumber(4350)).toBe(`${LRI}4${THIN_NBSP}350${PDI}`)
    expect(formatNumber(1234567.5, 3)).toBe(`${LRI}1${THIN_NBSP}234${THIN_NBSP}567,500${PDI}`)
  })

  it('كلّ رقم معزول اتّجاهياً — لا ينقلب وسط جملة عربية', () => {
    for (const s of [formatNumber(12), formatQuantity(5.2), formatDate('2026-11-17')]) {
      expect(s.startsWith(LRI) && s.endsWith(PDI), s).toBe(true)
    }
  })

  it('لا فراغ عادي داخل رقم: السطر لا ينقسم بين الآلاف', () => {
    expect(formatMoney(71639, 'ar')).not.toMatch(/\d \d/)
    expect(formatMoney(71639, 'fr')).not.toMatch(/\d \d/)
  })

  it('الدينار بثلاث منازل، والعملة بلغة الواجهة', () => {
    expect(formatMoney(29.5, 'ar')).toBe(`${LRI}29,500${PDI}${THIN_NBSP}د.ت`)
    expect(formatMoney(0.8, 'fr')).toBe(`${LRI}0,800${PDI}${THIN_NBSP}DT`)
  })

  it('لا أرقام عربية-هندية في المخرجات', () => {
    expect(formatMoney(1234.5, 'ar')).not.toMatch(/[٠-٩]/)
  })

  it('الكمّية بلا أصفار زائدة', () => {
    expect(formatQuantity(650)).toBe(`${LRI}650${PDI}`)
    expect(formatQuantity(5.2)).toBe(`${LRI}5,2${PDI}`)
  })

  it('التاريخ يوم/شهر/سنة', () => {
    expect(formatDate('2026-11-17T10:00:00Z')).toBe(`${LRI}17/11/2026${PDI}`)
    expect(formatDate(null)).toBe('—')
  })
})

describe('قراءة ما يكتبه المستعمل', () => {
  it('الأرقام العربية-الهندية والفارسية ← لاتينية', () => {
    expect(toAsciiDigits('٢٧٫٥')).toBe('27٫5')
    expect(toAsciiDigits('۱۲۳')).toBe('123')
  })

  it('يقرأ الواضح ويرفض الملتبس', () => {
    expect(parseDecimal('27,5')).toBe(27.5)
    expect(parseDecimal('4 350')).toBe(4350)
    expect(parseDecimal('٠٫٨')).toBe(0.8)
    expect(parseDecimal('')).toBeNull()
    expect(parseDecimal('1.250,500')).toBeNull()
    expect(parseDecimal('12abc')).toBeNull()
    expect(parseDecimal('-3')).toBeNull()
  })

  it('رمز الصنف من الاسم الفرنسي', () => {
    expect(slugify('Gros œuvre')).toBe('gros-oeuvre')
    expect(slugify('Étanchéité & isolation')).toBe('etancheite-isolation')
    expect(slugify('  Béton prêt à l’emploi ')).toBe('beton-pret-a-l-emploi')
  })
})

describe('اللغتان متطابقتان (§12.1)', () => {
  const keys = (obj: unknown, prefix = ''): string[] =>
    obj && typeof obj === 'object'
      ? Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k))
      : [prefix]

  it('نفس المفاتيح في العربية والفرنسية', () => {
    expect(keys(fr).sort()).toEqual(keys(ar).sort())
  })

  it('ولا نصّ فارغ في إحداهما', () => {
    const empty = (obj: unknown, prefix = ''): string[] =>
      obj && typeof obj === 'object'
        ? Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) => empty(v, prefix ? `${prefix}.${k}` : k))
        : typeof obj === 'string' && obj.trim() === ''
          ? [prefix]
          : []
    expect(empty(ar)).toEqual([])
    expect(empty(fr)).toEqual([])
  })
})

describe('سجلّ التدقيق يُقرأ بلغة الناس', () => {
  const code = readdirSync('lib/actions')
    .map((f) => readFileSync(`lib/actions/${f}`, 'utf8'))
    .join('\n')

  it('كلّ عملية تُسجَّل لها اسم بالعربية والفرنسية', () => {
    const literal = [...code.matchAll(/'((?:site|report|story|article|board|pack|partner|category|material|price|supplier|user|unit|conversion|role|project|lot|estimate|rate|labor|budget|purchase|expense|document|citizen|request|simulator|workitem|offer|model)\.[a-z_]+)'/g)].map((m) => m[1])
    expect(literal.length).toBeGreaterThan(15)
    // باك-أوفيس «استوديو التصميم» (07/12/2026): أسامي عملياتو الجديدة في lib/i18n/esp-admin.ts، وصفحة السجلّ تزيدها
    const arActions = { ...ar.journal.actions, ...espAdmin('ar').journal }
    const frActions = { ...fr.journal.actions, ...espAdmin('fr').journal }
    for (const action of new Set(literal)) {
      expect(arActions, action).toHaveProperty([action])
      expect(frActions, action).toHaveProperty([action])
    }
  })

  it('وحالات المادّة الأربع، وهي تُركَّب في الشفرة (material.${to})', () => {
    expect(code).toMatch(/`material\.\$\{to\}`/)
    for (const status of ['validated', 'refused', 'archived', 'pending']) {
      expect(ar.journal.actions, status).toHaveProperty([`material.${status}`])
    }
  })

  it('وكلّ نوع كيان', () => {
    const entities = [...code.matchAll(/audit\(\s*\w+,\s*[^,]+,\s*'([a-z_]+)'/g)].map((m) => m[1])
    expect(entities.length).toBeGreaterThan(10)
    for (const entity of new Set(entities)) expect(ar.journal.entities, entity).toHaveProperty([entity])
  })
})

describe('النصوص العربية: رقمٌ بجانب كلمة لاتينية لا ينقلب مكانه', () => {
  // خوارزمية الاتّجاه تُلحق الرقم بالكلمة اللاتينية التي قبله: «WebP، 5 ميغا»
  // تُعرض «5 ،WebP ميغا». فإمّا كلمة عربية بينهما، وإمّا عزلٌ (LRI…PDI).
  const strings: [string, string][] = []
  const walk = (node: unknown, path: string) => {
    if (typeof node === 'string') strings.push([path, node])
    else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) walk(v, `${path}.${k}`)
  }
  walk(ar, 'ar')

  const ARABIC = /[؀-ۿ]/
  const isolated = new RegExp(`${LRI}[^${PDI}]*${PDI}`, 'g')

  it('لا «لاتيني ثمّ رقم» ولا «رقم ثمّ لاتيني» خارج العزل', () => {
    expect(strings.length).toBeGreaterThan(200)
    for (const [path, text] of strings) {
      if (!ARABIC.test(text)) continue
      const bare = text.replace(isolated, '')
      expect(bare, path).not.toMatch(/[A-Za-z][^؀-ۿA-Za-z\d]{1,6}\d/)
      expect(bare, path).not.toMatch(/\d[^؀-ۿA-Za-z\d]{0,3}[A-Za-z]/)
    }
  })

  it('وكلّ عزلٍ مفتوح مغلق', () => {
    for (const [path, text] of strings) {
      expect(text.split(LRI).length, path).toBe(text.split(PDI).length)
    }
  })
})
