import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// صفحة الشركة = partenaire.html (07/12/2026، «use every design I made exactly»): الصفحة + PartnerDs
const PAGE = ['app/[locale]/partenaires/[ref]/page.tsx', 'components/ds/partenaire/PartnerDs.tsx'].map((f) => readFileSync(f, 'utf8')).join(' ')
const head = PAGE.slice(PAGE.indexOf('<section className="pv-hero"'), PAGE.indexOf('<section className="pv-body"'))

/**
 * صفحة الشركة: الغلاف كان بانيير عريض كيما مزاد (03/12/2026، «إيه، اعمله»)، ومن بعد مربّع الشعار في بطاقة الرأس
 * (ملفّو «شركاء اللّبنة»، 05/12/2026). التصميم (partenaire.html، 07/12/2026) يرجّع الغلاف تصاور (أعمالهم، ثمّ صور
 * القطع، ثمّ واجهات التصاميم — حتّى ثلاثة، والباقي في العارض)، وبطاقة الهويّة على طرفو بالشعار، وإلّا أيقونة الصنف.
 */
describe('رأس صفحة الشركة: الغلاف تصاورهم والشعار على طرفو', () => {
  it('ما بقاش بانيير عريض', () => {
    expect(PAGE).not.toContain('id="partner-banner"')
    expect(PAGE).not.toContain("'wide'")
  })

  it('الغلاف: أعمالهم، ثمّ صور القطع، ثمّ التصاميم — الأولى بلا تأخير؛ والشعار، وإلّا أيقونة الصنف', () => {
    const order = ['for (const m of partner.media) add(', 'for (const a of articles) if (a.cover) add(', 'for (const m of designs) {'].map((x) => PAGE.indexOf(x))
    expect(order.every((i) => i > 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(PAGE).toContain('const cover = pics.slice(0, 3)')
    expect(head).toContain('eager first alt={x.cap || name}')
    expect(head).toContain('<span className="pv-logo">{logo ? <Pic kind="partner" id={logo} ws={[320]} sizes="128px" eager alt={name} /> : <Ic3d name={icon} size={128} eager />}</span>')
    expect(head).toContain('<span className="pv-cv-empty">')
  })

  it('الاسم h1 وحيد', () => {
    expect(PAGE.match(/<h1 /g)).toHaveLength(1)
    expect(head).toContain('<h1 id="pv-name">{nameNode}</h1>')
  })
})
