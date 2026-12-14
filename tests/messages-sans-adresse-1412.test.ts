import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { buildNotice } from '@/lib/notify-email-text'

/**
 * Messages to a company that cannot receive them (Saif 14/12/2026: «اي صلّح الميساجات للشركات»). Live: a visitor's
 * message to one of the 22 «مثال» suppliers, or to a real company with no e-mail, reached no inbox and the team was
 * not told (three lost, 07/12 ×2 and 11/12). Now the team gets a bell and an e-mail with the details, only then:
 * a company with an e-mail keeps the owner's rule of 20270316090000 (direct, the team gets nothing).
 */
const read = (p: string) => readFileSync(p, 'utf8')
const SQL = read('supabase/migrations/20270504090000_messages_sans_adresse.sql')
const fn = SQL.slice(SQL.indexOf('create or replace function on_partner_lead()'), SQL.indexOf('end $$;'))
const QUEUE = read('lib/notify-emails.ts')

describe('the trigger', () => {
  it('the company gets what it got before: its bell and the e-mail with every detail', () => {
    expect(fn).toContain("then 'partner.chosen' else 'partner.lead' end")
    expect(fn).toContain("perform queue_email('partner', case when v_chosen then 'chosen' else 'lead' end, null, new.supplier_id,")
    expect(fn).toContain("'name', new.full_name, 'phone', new.phone, 'email', new.email,")
  })

  it('finds the address the way the e-mail queue does (company e-mail, else its account e-mail)', () => {
    expect(fn).toContain('v_mail := s.email;')
    expect(fn).toContain('if v_mail is null and s.user_id is not null then\n    select u.email into v_mail from users u where u.id = s.user_id;')
    // the queue: s.email ?? user.email, then sendEmail refuses what is not an address
    expect(QUEUE).toContain('to = (s?.email as string | null) ?? user?.email ?? null')
    expect(fn).toContain("if v_mail is null or btrim(v_mail) !~ '^[^@[:space:]]+@[^@[:space:]]+\\.[^@[:space:]]+$' then")
  })

  it('no address → the team: a bell for suppliers.manage and an e-mail with name, phone, e-mail and message', () => {
    const team = fn.slice(fn.indexOf('if v_mail is null or'))
    expect(team).toContain("perform notify_staff('suppliers.manage', 'staff.partner_lead', jsonb_build_object('name', new.full_name, 'company', s.company_name),")
    expect(team).toContain("perform queue_email('team', 'partner_lead', null, null,")
    expect(team).toContain("'name', new.full_name, 'phone', new.phone, 'email', new.email, 'company', s.company_name,")
    expect(team).toContain("'/admin/fournisseurs/' || s.id")
    // nothing for the team before the address check
    expect(fn.slice(0, fn.indexOf('if v_mail is null or'))).not.toMatch(/notify_staff|queue_email\('team'/)
  })
})

describe('the team e-mail', () => {
  const t = (d: typeof ar) =>
    buildNotice(
      { audience: 'team', kind: 'partner_lead', payload: { name: 'زائر', phone: '20123456', email: 'visitor@example.com', company: 'صحّي الدار (مثال)', message: 'نحبّ ديفي' }, link: '/admin/fournisseurs/x' },
      { t: d, locale: 'ar', site: 'https://www.allabina.site', governorate: () => null, name: null }
    )

  it('says the company never got it, and carries what the team needs to call', () => {
    const n = t(ar)
    expect(n).not.toBeNull()
    expect(n!.subject).toBe('ميساج لشركة ما عندهاش إيميل: اتّصل بالحريف')
    expect(n!.intro.join(' ')).toContain('«مثال»')
    const recap = Object.fromEntries(n!.recap)
    expect(recap[ar.notify.email.company]).toBe('صحّي الدار (مثال)')
    expect(recap[ar.notify.email.phone]).toContain('20 123 456')
    expect(recap[ar.notify.email.clientEmail]).toContain('visitor@example.com')
    expect(recap[ar.notify.email.message]).toBe('نحبّ ديفي')
    expect(n!.link?.[1]).toBe('https://www.allabina.site/ar/admin/fournisseurs/x')
  })

  it('the old wording is gone (the company does get the phone since 20270316090000)', () => {
    for (const d of [ar, fr]) expect(JSON.stringify(d.notify.email.partnerLeadIntro)).not.toMatch(/ما يوصلوش التليفون|ne reçoit pas le téléphone/)
    expect(ar.notify.kinds['staff.partner_lead']).toBe('ميساج لشركة ما عندهاش إيميل: اتّصل بالحريف')
    expect(fr.notify.kinds['staff.partner_lead']).toBe('Message pour une entreprise sans e-mail : appelez le client')
  })
})
