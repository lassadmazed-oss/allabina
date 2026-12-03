import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

const PAGE = readFileSync('app/[locale]/citoyen/(espace)/page.tsx', 'utf8')

/** «فضائي» على طريقة «Mon espace» في مزاد — صاحب المشروع، 03/12/2026 */
describe('فضاء الحريف كبطاقات', () => {
  it('بطاقة الحساب فوق: الحرف الأوّل، الاسم، «حريف»، التليفون، و«خروج»', () => {
    expect(PAGE).toContain('id="space-account"')
    expect(PAGE).toContain("{session.fullName.trim().charAt(0) || '·'}")
    expect(PAGE).toContain('{c.role}')
    expect(PAGE).toContain('ltr(`+216 ${displayPhone(phone)}`)')
    expect(PAGE).toContain('<form action={logoutAction}>')
  })

  it('ثمانية أبواب، و«افتح شركتك» ولّا «فضاء شركتي» للّي عندو شركة', () => {
    for (const id of ['requests', 'new', 'start', 'project', 'simulations', 'notifications', 'profile', 'company']) expect(PAGE).toContain(`{ id: '${id}'`)
    expect(PAGE).toContain("session.supplierId ? { id: 'company', href: `/${locale}/fournisseur`, icon: 'store', ...c.myCompany } : { id: 'company', href: `/${locale}/pro`, icon: 'store', ...c.openCompany },")
    expect(PAGE).toContain("badge: unread || undefined")
    expect(ar.spaceCards.openCompany.title).toBe('افتح شركتك')
    expect(fr.spaceCards.eyebrow).toBe('Mon espace')
  })

  it('زوز بطاقات في السطر في التليفون، ثلاثة في الشاشة الكبيرة؛ المطالب والإشعارات والمحاكاة تحت بعناوينهم', () => {
    expect(PAGE).toContain('className="grid grid-cols-2 gap-3 lg:grid-cols-3"')
    for (const anchor of ['id="requests"', 'id="notifications"', 'id="simulations"']) expect(PAGE).toContain(anchor)
    // إشعارات الحريف تقعد بالرابط اللي يعلّمها مقروءة (03/12/2026)
    expect(PAGE).toContain('<NotificationLink id={n.id}')
  })
})
