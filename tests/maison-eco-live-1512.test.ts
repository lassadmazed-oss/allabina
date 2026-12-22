import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FAIL_CLOSED_FORMS, FORM_LIMITS } from '@/lib/form-limit-rules'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { buildNotice } from '@/lib/notify-email-text'
import { PUBLIC_PATHS } from '@/lib/seo'

/**
 * «المنزل الاقتصادي السريع» goes public (Saif 15/12/2026: «publish it, add it to the landing page»; he picked
 * «نوصّل الطلب ومن بعد ننشر» and «تحت الصورة الكبيرة طول»). Before: the page's «ابعث» kept the request on the
 * visitor's phone only. Now: a «طلبات الاستشارة» row + bell + team e-mail, the page is indexed, and the home page
 * links to it right under the hero.
 */
const read = (p: string) => readFileSync(p, 'utf8')
const SQL = read('supabase/migrations/20270505090000_maison_eco_demandes.sql')
const ACTION = read('lib/actions/maison-eco.ts')
const PAGE = read('components/maison-eco/ui/MaisonEco.tsx')

describe('the request reaches the team', () => {
  it('the table: source, the house, the reference; the calculator keeps its two questions', () => {
    expect(SQL).toContain("add column if not exists source text not null default 'simulator'")
    expect(SQL).toContain("check (source in ('simulator', 'maison_eco'))")
    expect(SQL).toContain('alter column project_stage drop not null')
    expect(SQL).toContain("check (source <> 'simulator' or (project_stage is not null and start_when is not null))")
    expect(SQL).toContain("check (source <> 'maison_eco' or (house is not null and ref is not null))")
    expect(SQL).toContain('add constraint consultation_requests_ref_key unique (ref)')
    // only adds
    expect(SQL).not.toMatch(/\bdelete from\b|\bdrop table\b|\bdrop column\b/i)
  })

  it('the trigger: the same bell (with its source) and, for the house page, an e-mail to the team', () => {
    const start = SQL.indexOf('create or replace function on_consultation_request()')
    const fn = SQL.slice(start, SQL.indexOf('end $$;', start))
    expect(fn).toContain("perform notify_staff('citizens.requests', 'staff.consultation', jsonb_build_object('name', new.full_name, 'source', new.source),")
    expect(fn).toContain("if new.source = 'maison_eco' then")
    expect(fn).toContain("perform queue_email('team', 'maison_eco', null, null,")
    // one alert failing never breaks the request nor the other alert
    expect(fn.match(/exception when others then null;/g)?.length).toBe(2)
    expect(SQL).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
  })

  it('the action: reads the house again from the catalogue, guards like «احجز استشارة», makes the reference', () => {
    expect(ACTION).toContain("'use server'")
    expect(ACTION).toContain('const design = houseById(str(form, \'d\'))')
    expect(ACTION).toContain('const pay = payOf(design, pool, plan, rates)')
    expect(ACTION).toContain("if (str(form, 'company_url') !== '') return { ok: true, ref: newRef() }")
    expect(ACTION).toContain('if (!(await humanCheck(form))) return')
    expect(ACTION).toContain("await takeFormSlot('maison_eco')")
    expect(ACTION).toContain(".insert({ source: 'maison_eco', full_name: name.slice(0, 120), phone, house, ref,")
    expect(ACTION).toContain('randomBytes(4)')
    // the order: the hidden field and the hourly limit before the human check, the human check before the slot
    expect(ACTION.indexOf("company_url")).toBeLessThan(ACTION.indexOf('humanCheck(form)'))
    expect(ACTION.indexOf('humanCheck(form)')).toBeLessThan(ACTION.indexOf("takeFormSlot('maison_eco')"))
    expect(FORM_LIMITS.maison_eco).toEqual({ windowMinutes: 60, perKey: 10, perDay: 200 })
    expect(FAIL_CLOSED_FORMS.has('maison_eco')).toBe(false)
  })

  it('the page sends for real: the action, the robot field, Turnstile, an error line; no browser-made reference', () => {
    expect(PAGE).toContain('const answer = await sendMaisonEcoAction(form)')
    expect(PAGE).toContain('setSent({ id: cur.h.id, ref: answer.ref })')
    expect(PAGE).toContain('<input name="company_url" tabIndex={-1}')
    expect(PAGE).toContain('<Turnstile />')
    expect(PAGE).toContain("{failed === 'human' ? t.sendHumanErr : t.sendErr}")
    expect(PAGE).not.toContain('function newRef(')
    expect(PAGE).not.toContain('nothing leaves the phone yet')
  })

  it('the team e-mail carries the reference, the client and the house', () => {
    const n = buildNotice(
      {
        audience: 'team',
        kind: 'maison_eco',
        payload: { name: 'زائر', phone: '20123456', ref: 'ME-2612-ABCD', design_ar: 'سيدي بوسعيد', design_fr: 'Sidi Bou Saïd', size: 100, plan_ar: 'الكلّ كاش', total: 66240 },
        link: '/admin/consultations/x',
      },
      { t: ar, locale: 'ar', site: 'https://www.allabina.site', governorate: () => null, name: null }
    )
    expect(n).not.toBeNull()
    expect(n!.subject).toBe(ar.notify.email.maisonEcoSubject)
    const recap = Object.fromEntries(n!.recap)
    expect(recap[ar.notify.email.maisonEcoRef]).toContain('ME-2612-ABCD')
    expect(recap[ar.notify.email.client]).toBe('زائر')
    expect(recap[ar.notify.email.phone]).toContain('20 123 456')
    expect(recap[ar.notify.email.maisonEcoHouse]).toContain('سيدي بوسعيد')
    expect(recap[ar.notify.email.maisonEcoPlan]).toBe('الكلّ كاش')
    expect(recap[ar.notify.email.maisonEcoTotal]).toBeTruthy()
    expect(n!.link?.[1]).toBe('https://www.allabina.site/ar/admin/consultations/x')
  })

  it('the bell says where it came from', () => {
    expect(read('lib/notifications.ts')).toContain("if (n.kind === 'staff.consultation' && str(p.source) === 'maison_eco' && k.maison_eco_request) text = k.maison_eco_request")
    expect(ar.notify.kinds.maison_eco_request).toBe('طلب دار من «دار صحيحة»')
    expect(fr.notify.kinds.maison_eco_request).toBeTruthy()
  })

  it('the admin inbox shows the origin and the chosen house, and reopens it on the page', () => {
    const list = read('app/[locale]/admin/consultations/page.tsx')
    expect(list).toContain(".select('id, full_name, phone, project_stage, start_when, status, created_at, source, house')")
    expect(list).toContain("r.source === 'maison_eco' ? <Pill tone=\"gold\">{c.sources.maison_eco}</Pill>")
    const one = read('app/[locale]/admin/consultations/[id]/page.tsx')
    expect(one).toContain('<Card title={c.house}>')
    expect(one).toContain('<AmountWords amount={house.total} locale={locale}')
    expect(one).toContain('href={`/${locale}/maison-eco?${house.query}&step=plan`}')
  })
})

describe('the page is public and on the home page', () => {
  it('indexed, in the sitemap, with its own description', () => {
    const page = read('app/[locale]/maison-eco/page.tsx')
    expect(page).not.toContain('NOINDEX')
    expect(page).toContain("pageSeo(locale, '/maison-eco', getDict(locale))")
    expect(PUBLIC_PATHS as readonly string[]).toContain('/maison-eco')
    // no fixed price in a text (Saif 22/12/2026: «نحيه 690 دينار»): the speed
    expect(ar.seo.pages['/maison-eco' as keyof typeof ar.seo.pages]).toContain('بين 60 و90 يوم')
    expect(fr.seo.pages['/maison-eco' as keyof typeof fr.seo.pages]).toContain('60 à 90 jours')
  })

  it('the home section sits right under the hero and opens the page', () => {
    const home = read('app/[locale]/page.tsx')
    expect(home.indexOf('<HomeHero locale={locale} />')).toBeLessThan(home.indexOf('<HomeMaisonEco locale={locale} />'))
    expect(home.indexOf('<HomeMaisonEco locale={locale} />')).toBeLessThan(home.indexOf('<HomeShuraka'))
    const section = read('components/ds/home/HomeMaisonEco.tsx')
    expect(section).toContain('const page = `/${locale}/maison-eco`')
    expect(section).toContain('<a className="hme-btn hme-btn--ink" href={page} id="hme-go">')
    // the price per m² HT with its words, from the admin's rates; the speed first, the range in words, never a dash
    expect(section).toContain('<bdi>{rateText(from)}</bdi> <small>{t.dt}</small>')
    expect(section).toContain('{amountWords(from, locale)}')
    expect(section).toContain('<b>{t.range}</b>')
    expect(section.indexOf('<b>{t.range}</b>')).toBeLessThan(section.indexOf('id="hme-price"'))
  })

  // Saif 15/12/2026: «I want the landing page section to look like this, not like how it is» (/maison-eco's own top)
  it('the home section wears the page\'s own top: chip, gold words, facts, two buttons, three pictures fanned', () => {
    const section = read('components/ds/home/HomeMaisonEco.tsx')
    const page = read('app/[locale]/maison-eco/page.tsx')
    // the same words and pictures as the page's top, from the same sources
    for (const s of ['{t.heroChip} · {t.brand}', '{hero.house.b}', '{hero.house.lead}', '{t.heroGo}', '{t.heroIncl}', '{t.view.dalle}', '{t.artBlock}', '{t.groupFinal}'])
      expect(section, s).toContain(s)
    // the unfinished house first (Saif 15/12/2026): the block walls big, the slab, then the finished façade
    // Saif 22/12/2026: «use the house in the image»: the palace's own pictures, one source for both places
    for (const s of ['const fan = fanOf()', 'src={fan.slab.src}', 'src={fan.block.src}', 'src={fan.finished.src}', '{fan.name[locale]}']) {
      expect(section, s).toContain(s)
      expect(page, s).toContain(s)
    }
    expect(section).toContain('<a className="hme-btn hme-btn--line" href={`${page}#mx-incl`}>')
    expect(section).toContain('<a className="hme-art" href={`${page}?d=${fan.id}`}')
    // an h2 on the home (the home has its own h1), and no picture of this section competes with the home's hero
    expect(section).toContain('<h2 id="hme-title"')
    expect(section).not.toContain('<h1')
    expect(section).not.toContain('fetchPriority')
    expect(section).not.toContain('loading="eager"')
    const css = read('styles/v4/home-maison-eco.css')
    expect(css).toContain(':where(.ds) .hme-fan--a { top: 34px; right: 0; width: 64%; rotate: -3deg; z-index: 2; }')
    expect(css).toContain('@media (prefers-reduced-motion: no-preference) {')
    const sizes = [...css.matchAll(/font-size:\s*([\d.]+)px/g)].map((m) => Number(m[1]))
    expect(sizes.filter((n) => n < 14)).toEqual([])
    expect(css).not.toMatch(/\[dir='ltr'\][^{]*\.i\b/)
  })
})

// Saif 15/12/2026: «use them to create the one house and remove all the other houses»
describe('/maison-eco: one house on the site, built in the step pictures', () => {
  it('the site shows «باب البحر» then the houses of 17/12 by kind and size; the catalogue keeps the 84; an unknown house cannot be opened or asked for', async () => {
    const { allDesigns, SHOWN_IDS } = await import('@/lib/maison-eco/catalog')
    const CATALOG = allDesigns()
    const ui = await import('@/components/maison-eco/ui/data')
    expect(SHOWN_IDS).toEqual(['100-medina'])
    expect(CATALOG.length).toBe(84)
    expect(ui.HOUSES.map((h) => h.id)).toEqual([
      '100-medina',
      'bab-el-khadra-60', 'bab-saadoun-70', 'bab-souika-80', 'bab-menara-120',
      'sbeitla-140', 'dougga-160', 'bulla-regia-200',
      'mactaris-240', 'utique-270',
      'hammamet-150', 'mahdia-180', 'tabarka-220', 'bizerte-230', 'kelibia-260', 'djerba-350', 'kerkennah-450',
      'ksar-kheireddine-600', 'ksar-el-ouard-900',
    ])
    expect(ui.houseById('100-medina')?.name.ar).toBe('باب البحر')
    expect(ui.houseById('250-pierre')).toBeUndefined()
    expect(read('lib/actions/maison-eco.ts')).toContain("import { defaultPlan, houseById, houseCost, payOf, planOf, rateOf } from '@/components/maison-eco/ui/data'")
  })

  it('its step pictures are in, and the hero gives an instalment example in place of the houses count (Saif 22/12/2026)', async () => {
    const { STAGED, STAGES } = await import('@/lib/maison-eco/images')
    expect(STAGED.has('medina-1')).toBe(true)
    for (const st of STAGES) for (const w of ['', '-960', '-480']) expect(existsSync(`public/maison-eco/stages/medina-1/${st}${w}.webp`), `${st}${w}`).toBe(true)
    for (const f of ['app/[locale]/maison-eco/page.tsx', 'components/ds/home/HomeMaisonEco.tsx']) expect(read(f), f).toContain('<bdi>{money(hero.example.monthly)}</bdi>')
  })
})
