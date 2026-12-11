import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * الديفي مباشرة للشركة (04/12/2026). كلام صاحب المشروع: الحريف يطلب الديفي من الشركة «من غير ما تتدخل اللبنة…
 * مش لازم تكون عندنا حتى تراسابيليتي»؛ «إذا كان هو يحب ديفي يحط الميل نتاعو»؛ «عدد الطلبات نخليه رقم». الطلبات
 * بلاش للشركات، والمكسب من التنفيذ والباكات.
 */
const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20270316090000_devis_direct.sql')
const fnBody = SQL.slice(SQL.indexOf('create or replace function on_partner_lead()'), SQL.indexOf('end $$;'))

describe('الديفي مباشرة للشركة', () => {
  it('القاعدة: الاسم والتليفون والإيميل للشركة الكلّ، والفريق ما يجيه لا جرس لا إيميل', () => {
    expect(SQL).toContain('alter table partner_leads add column if not exists email text;')
    expect(fnBody).toContain("'phone', new.phone, 'email', new.email")
    expect(fnBody).not.toMatch(/v_direct|via_team|notify_staff|queue_email\('team'/)
    // الشركة: جرس في فضائها + إيميل بالتفاصيل
    expect(fnBody).toContain("then 'partner.chosen' else 'partner.lead' end")
    expect(fnBody).toContain("perform queue_email('partner'")
    expect(SQL).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
  })

  it('«اطلب ديفي»: الإيميل إجباري ويتفحص في الخادم، ويتسجّل مع الطلب', () => {
    const action = read('lib/actions/quotes.ts')
    expect(action).toContain("const email = str(form, 'email').toLowerCase()")
    expect(action).toContain("if (!isEmailAddress(email)) redirect(withFlash(page, 'err', 'email_invalid'))")
    expect(action.indexOf('isEmailAddress(email)')).toBeLessThan(action.indexOf('.insert({'))
    expect(action).toMatch(/phone,\n\s+email,\n\s+message,/)
    const page = read('app/[locale]/choix/[ref]/devis/quote-view.tsx')
    expect(page).toContain('<input id="quote-email" name="email" type="email" dir="ltr" required')
    // في الملخّص: مخبّي كيف التليفون (الرابط ينجم يتبعث لغير صاحبو)
    expect(page).toContain('{ltr(maskEmail(lead.email))}')
    expect(ar.err.email_invalid).toBeTruthy()
  })

  it('النصوص: الطلب يمشي للشركة، ما عادش «رقمك يقعد عند اللَّبنة»', () => {
    expect(ar.cat.quote).toBe('اطلب ديفي من الشركة')
    expect(fr.cat.quote).toBe('Demander un devis à l’entreprise')
    for (const text of [ar.cat.quoteLede, ar.cat.quoteSentBody]) {
      expect(text).toContain('شركة')
      expect(text).not.toContain('اللَّبنة')
    }
    for (const text of [fr.cat.quoteLede, fr.cat.quoteSentBody]) expect(text).not.toContain('AL LABINA')
    expect(ar.cat.quoteEmail).toBe('الإيميل')
    expect(JSON.stringify(ar)).not.toContain('leadViaTeam')
    expect(JSON.stringify(fr)).not.toContain('leadViaTeam')
  })

  it('فضاء الشركة: التليفون والإيميل لكلّ طلب، والإيميل اللي يوصلها فيه الإيميل زادة', () => {
    // V4 (07/12/2026): each request is a card of its own (components/espaces/partner/LeadCard.tsx)
    const contacts = read('components/espaces/partner/LeadCard.tsx')
    expect(contacts).toContain('href={`tel:+216${l.phone}`}')
    expect(contacts).toContain('href={`mailto:${l.email}`}')
    expect(contacts).not.toMatch(/getsClientPhone|leadViaTeam/)
    expect(read('lib/partner-queries.ts')).toContain("select('id, full_name, phone, email, message,")
    const mail = read('lib/notify-email-text.ts')
    expect(mail).toContain('...row(e.clientEmail, s(p.email) ? ltr(String(p.email)) : null),')
    expect(mail).toContain('next: [e.leadNext],')
  })

  it('الإدارة: عدد الطلبات برك، بلا أسماء ولا تليفونات', () => {
    const queries = read('lib/partner-queries.ts')
    const fn = queries.slice(queries.indexOf('export async function countLeads('))
    expect(fn).toContain("select('id', { count: 'exact', head: true })")
    expect(fn.slice(0, fn.indexOf('\n}\n'))).not.toMatch(/full_name|phone|email/)
    const page = read('components/admin/areas/partners/PartnerFile.tsx')
    // speed (11/12/2026): counted by the file's account id, as soon as it is known (none: no count)
    const data = read('components/admin/areas/partners/file-data.ts')
    expect(data).toContain('leads: byAccount(countLeads, null),')
    expect(data).toContain('started(accountId.then((id) => (id ? read(id) : none)))')
    expect(page).toContain('    l.leads,')
    expect(page).toContain('id="supplier-leads"')
    // الأرقام معزولة (ما تتقلبش)، والنصّ بلا أرقام
    expect(page).toContain('{formatNumber(leads.total)}')
    expect(ar.suppliers.leadsRecent).not.toMatch(/\d/)
  })
})
