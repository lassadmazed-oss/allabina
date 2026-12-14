import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

const read = (p: string) => readFileSync(p, 'utf8')
const PAGE = read('app/[locale]/admin/packs/page.tsx')
const ACTIONS = read('lib/actions/partners.ts')
const bodyOf = (name: string) => {
  const at = ACTIONS.indexOf(`export async function ${name}(`)
  const next = ACTIONS.indexOf('\nexport async function ', at + 10)
  return ACTIONS.slice(at, next < 0 ? undefined : next)
}

/** الشركاء على طريقة مزاد، الجزء الخامس — صاحب المشروع، 03/12/2026 («Offres & prix»: القائمة على جنب، واللوحة على الجنب الآخر) */
describe('«الباكات والأثمان» قائمة ولوحة', () => {
  it('القائمة: كلّ باك بثمنو وحروفو وحدودو، والموقوف مشطّب، مع الإعدادات و«+ باك جديد»', () => {
    expect(PAGE).toContain('<nav id="pack-list" aria-label={pp.list}')
    expect(PAGE).toContain('<ul id="pack-levels"')
    expect(PAGE).toContain("{formatMoney(pack.monthly_price, locale)}</span> <span className=\"text-xs text-muted\">{p.perMonth}</span>")
    expect(PAGE).toContain('<AmountWords amount={pack.monthly_price} locale={locale}')
    // the trial pack is never sold (14/12/2026) but it is not «stopped»: no line-through
    expect(PAGE).toContain("pack.is_active || pack.is_trial ? 'text-ink' : 'text-muted line-through'")
    expect(PAGE).toContain('isUnlimited(pack.max_articles) ? pp.unlimited')
    expect(PAGE).toContain('<Link id="pick-settings" href={panelHref(\'settings\')}')
    // «+ باك جديد» لصاحب الصلاحية برك
    expect(PAGE).toContain('{canManage && (\n                <Link id="pick-new" href={panelHref(\'new\')}')
  })

  it('الاختيار بـ?p=: باك، الإعدادات، أو باك جديد؛ وبلا اختيار «اختار من القائمة»', () => {
    expect(PAGE).toContain("searchParams: Promise<{ ok?: string; err?: string; p?: string }>")
    // the billing settings: not the sales agent's (lib/partner-office.ts, 11/12/2026)
    expect(PAGE).toContain("const panel: 'pack' | 'settings' | 'new' | 'none' = selected ? 'pack' : chosen === 'settings' && billing ? 'settings' : chosen === 'new' && canManage ? 'new' : 'none'")
    expect(PAGE).toContain('const billing = money || canManage')
    expect(PAGE).toContain('{panel === \'pack\' && selected && packForm(selected)}')
    expect(PAGE).toContain('<div id="reglages">')
    expect(PAGE).toContain('<div id="nouveau-pack">')
    expect(PAGE).toContain('<div id="pack-pick"')
    // ما عادش «details» للباك الجديد ولا شبكة كلّ الباكات مع بعضها
    expect(PAGE).not.toContain('<details id="nouveau-pack"')
    expect(PAGE).not.toContain('{packs.map(packForm)}')
  })

  it('اللوحة تبيّن الثمن كيف يشوفو الشريك، والرسالة فيها', () => {
    expect(PAGE).toContain('<PackPrice pack={pack} annualRate={settings.annual_discount_rate} locale={locale} t={t} />')
    expect(PAGE).toContain("{panel === 'none' && flash}")
    expect(PAGE).toContain("{panel !== 'none' && flash}")
  })

  it('الحفظ يرجّع لنفس اللوحة (#pack-panel)', () => {
    expect(PAGE).toContain('<section id="pack-panel"')
    // على البورتابل اللوحة المحلولة قبل القائمة: الرجوع من الحفظ يلقاها في الأوّل
    expect(PAGE).toContain("${panel === 'none' ? '' : 'order-first @4xl:order-none'}")
    expect(PAGE).toContain('@4xl:grid-cols-[19rem_minmax(0,1fr)]')
    expect(bodyOf('savePackAction')).toContain("const back = /^[a-z0-9-]{1,40}$/.test(code) ? `${page}?p=${code}#pack-panel` : page")
    expect(bodyOf('savePackAction')).toContain("redirect(withFlash(back, 'ok', 'saved'))")
    expect(bodyOf('savePackAction')).not.toContain('withFlash(page, ')
    expect(bodyOf('createPackAction')).toContain("const fail = (code: string): string => withFlash(`${page}?p=new#pack-panel`, 'err', code)")
    expect(bodyOf('createPackAction')).toContain("redirect(withFlash(`${page}?p=${code}#pack-panel`, 'ok', 'pack_created'))")
    expect(bodyOf('savePackSettingsAction')).toContain('const back = `${page}?p=settings#pack-panel`')
    expect(bodyOf('savePackSettingsAction')).not.toContain('withFlash(page, ')
    // التحديث يبقى على الصفحة نفسها
    for (const name of ['savePackAction', 'createPackAction', 'savePackSettingsAction']) expect(bodyOf(name), name).toContain('revalidatePublic(page)')
  })

  it('الكلام بالزوز', () => {
    for (const k of ['list', 'pick', 'photos', 'articles', 'unlimited'] as const) {
      expect(ar.packsPanel[k], k).toBeTruthy()
      expect(fr.packsPanel[k], k).toBeTruthy()
    }
    expect(fr.packsPanel.list).toBe('Offres')
  })
})
