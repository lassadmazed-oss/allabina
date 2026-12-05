import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const PAGE = readFileSync('app/[locale]/partenaires/[ref]/page.tsx', 'utf8')
const head = PAGE.slice(PAGE.indexOf('<section id="partner-head"'), PAGE.indexOf('{/* ── صندوق الأفعال'))

/**
 * صفحة الشركة: الغلاف كان بانيير عريض كيما مزاد (03/12/2026، «إيه، اعمله»).
 * ملفّو «شركاء اللّبنة» (05/12/2026، «كيف ما هي») يحطّ في بلاصتو مربّع الشعار في بطاقة الرأس:
 * الشعار كي يكون، وإلّا صورة الغلاف (أوّل صورة من أعمالو، وإلّا صورة أوّل قطعة)، وإلّا الحرف الأوّل.
 */
describe('رأس صفحة الشركة: مربّع الشعار في بلاصة البانيير', () => {
  it('ما بقاش بانيير عريض', () => {
    expect(PAGE).not.toContain('id="partner-banner"')
    expect(PAGE).not.toContain("'wide'")
  })

  it('الشعار، وإلّا صورة الغلاف بالمقاس الصغير وبلا تأخير، وإلّا الحرف الأوّل', () => {
    expect(PAGE).toContain('const emblem = partner.logo_media_id ? null : (partner.media[0]?.id ?? articles.find((a) => a.cover)?.cover ?? null)')
    expect(head).toContain("<img {...fileImage(`/api/files/partner/${emblem}`, 'thumb')} alt=\"\" fetchPriority=\"high\"")
    expect(head).toContain('<PartnerLogo id={partner.logo_media_id} name={partner.company_name} size="lg" />')
  })

  it('الخطّ الأصفر تحت الشريط الداكن، والاسم h1 وحيد', () => {
    expect(head).toContain('border-b-4 border-gold-light bg-brand')
    expect(PAGE.match(/<h1 /g)).toHaveLength(1)
  })
})
