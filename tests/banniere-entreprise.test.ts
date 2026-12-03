import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const PAGE = readFileSync('app/[locale]/partenaires/[ref]/page.tsx', 'utf8')
const head = PAGE.slice(PAGE.indexOf('<section id="partner-head"'), PAGE.indexOf('{/* ── شريط الأفعال'))

/** صفحة الشركة: الغلاف بانيير عريض كيما مزاد — صاحب المشروع، 03/12/2026 («إيه، اعمله») */
describe('بانيير صفحة الشركة', () => {
  it('الغلاف عريض فوق بطاقة الرأس، بالمقاس الكبير وبلا تأخير', () => {
    expect(head).toContain("<img id=\"partner-banner\" {...fileImage(`/api/files/partner/${cover}`, 'wide'")
    expect(head).toContain('className="aspect-[2/1] w-full object-cover sm:aspect-[3/1]"')
    expect(head).toContain('fetchPriority="high"')
    expect(head).not.toContain("fileImage(`/api/files/partner/${cover}`, 'small')")
  })

  it('الشعار فوق البانيير في الركن، والحرف الأوّل كان ما عندوش شعار', () => {
    expect(head).toContain('<span id="partner-banner-logo"')
    expect(head).toContain('<PartnerLogo id={partner.logo_media_id} name={partner.company_name} size="lg" />')
    expect(head).toContain('-mt-14 mb-3 sm:-mt-16')
  })

  it('بلا صورة: الخطّ الذهبي والشعار جنب الاسم كيف قبل', () => {
    expect(head).toContain('<div className="h-1 bg-gold" aria-hidden="true" />')
    expect(head).toContain('{!cover && <PartnerLogo id={partner.logo_media_id} name={partner.company_name} size="lg" />}')
    // الغلاف نفسو: أوّل صورة من أعمالو (غلاف «افتح شركتك»)، وإلّا صورة أوّل قطعة
    expect(PAGE).toContain('const cover = partner.media[0]?.id ?? articles.find((a) => a.cover)?.cover ?? null')
  })
})
