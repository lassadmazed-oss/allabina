/**
 * «شوف راهو نحي المهنة، خلي كاين مزود، فهمت؟ كانك زدت حاجة في المهن نحيها» (صاحب المشروع، 24/11/2026)،
 * ثمّ اختار الثلاثة: نحّي الثلاثين مهنة، الباكات بلا مهنة، والتسجيل بلا مهنة.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SIGNUP_KINDS, TRADES, getsClientPhone, partnerSpaceOf, signupKindOf, tradeForKind } from '@/lib/partners'
import { TRADE_ICONS } from '@/lib/catalogue'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20261230090000_sans_metiers.sql')
// اللي ما رجعش مع أصناف المزوّدين (نفس الليلة): مهن ومعدّات، مش حوايج تدخل في الدار
const REMOVED = ['entreprise', 'promotion', 'bureauetudes', 'maconnerie', 'plomberie', 'acoustique', 'echafaudage', 'literie', 'renovation', 'debouchage']
const OLD = ['fournisseur', 'materiaux', 'architecte', 'architecteinterieur', 'menuiserie', 'aluminium', 'vitrerie', 'peinture', 'revetement', 'eclairage', 'cuisine', 'sanitaire', 'mobilier', 'jardin', 'banque', 'autre']

describe('الثلاثين مهنة تنحّات', () => {
  it('القائمة اللي قبل، ومعها «مزوّد» (والأصناف تتزاد من بعد: tests/fournisseurs.test.ts)', () => {
    expect(TRADES[0]).toBe('fournisseur')
    for (const t of OLD) expect(TRADES as readonly string[], t).toContain(t)
    for (const t of REMOVED) expect(TRADES as readonly string[], t).not.toContain(t)
    expect(ar.partners.trades.fournisseur).toBe('مزوّد')
    expect(fr.partners.trades.fournisseur).toBe('Fournisseur')
    expect(TRADE_ICONS.fournisseur).toBe('store')
  })

  it('الأسماء اللي تبدّلت رجعت كيما كانت', () => {
    expect(fr.partners.trades.jardin).not.toContain('paysagisme')
    expect(fr.partners.trades.aluminium).not.toContain('fenêtres')
  })

  it('الترحيل: شريك ولّا شركة بمهنة من الثلاثين يولّي «مزوّد»، والقيود ترجع للقائمة', () => {
    // قبل أيّ تبديل: نسخة من المهن ومن قوائم الباكات، في القاعدة نفسها
    expect(SQL.indexOf('create table sauvegarde_metiers as')).toBeGreaterThan(-1)
    expect(SQL.indexOf('create table sauvegarde_packs_trades as select code, trades from packs;')).toBeLessThan(SQL.indexOf('update suppliers'))
    expect(SQL.indexOf('create table sauvegarde_metiers as')).toBeLessThan(SQL.indexOf('update suppliers'))
    expect(SQL).toContain("update suppliers set trade = 'fournisseur' where trade = any (array[")
    expect(SQL).toContain("update partner_prospects set trade = 'fournisseur' where trade = any (array[")
    for (const t of REMOVED) expect(SQL.split(`'${t}'`).length - 1, t).toBe(2)
    const check = SQL.slice(SQL.indexOf('add constraint suppliers_trade_check'), SQL.indexOf('-- ── 2.'))
    for (const t of OLD) expect(check, t).toContain(`'${t}'`)
    for (const t of REMOVED) expect(check, t).not.toContain(`'${t}'`)
    expect(SQL).not.toMatch(/\bdelete\b|\bdrop table\b|\bdrop column\b/i)
  })
})

describe('التسجيل بلا مهنة: الشريك يختار نوعه', () => {
  it('أربعة أنواع: مزوّد، معماري، معماري داخلي، بنك', () => {
    expect([...SIGNUP_KINDS]).toEqual(['fournisseur', 'architecte', 'architecteinterieur', 'banque'])
  })

  it('النوع من المهنة: كلّ صنف مزوّد يقرا «مزوّد»', () => {
    for (const t of ['materiaux', 'menuiserie', 'eclairage', 'autre', 'fournisseur', null, undefined, 'n-importe']) expect(signupKindOf(t), String(t)).toBe('fournisseur')
    expect(signupKindOf('architecte')).toBe('architecte')
    expect(signupKindOf('architecteinterieur')).toBe('architecteinterieur')
    expect(signupKindOf('banque')).toBe('banque')
  })

  it('المهنة اللي تتسجّل: النوع، والمزوّد يحافظ على صنفه', () => {
    expect(tradeForKind('fournisseur')).toBe('fournisseur')
    expect(tradeForKind('architecte')).toBe('architecte')
    expect(tradeForKind('banque', null, 'menuiserie')).toBe('banque')
    expect(tradeForKind('fournisseur', null, 'menuiserie')).toBe('menuiserie')
    expect(tradeForKind('fournisseur', null, 'architecte')).toBe('fournisseur')
    // ما يُصدَّق ما يبعثو النموذج: مهنة قديمة ولّا كلمة غريبة = «مزوّد»
    for (const v of ['plomberie', 'menuiserie', '', 'admin']) expect(tradeForKind(v), v).toBe('fournisseur')
  })

  it('«مزوّد» شريك من نوع المزوّد: بلا تليفون الحريف', () => {
    expect(partnerSpaceOf('fournisseur')).toBe('supplier')
    expect(getsClientPhone('fournisseur')).toBe(false)
  })

  it('الاستمارة وصفحة الشريك تعرض الأنواع، لا المهن', () => {
    const page = read('app/[locale]/fournisseur/inscription/page.tsx')
    expect(page).toContain('const trades = SIGNUP_KINDS.map(')
    expect(page.split('trades={trades}').length - 1).toBe(1)
    expect(page).toContain('kinds={trades}')
    expect(page).toContain('trade: t.partners.kind,')
    expect(read('components/SignupForm.tsx')).toContain("defaultTrade = 'fournisseur',")
    const vitrine = read('app/[locale]/fournisseur/(portal)/vitrine/page.tsx')
    expect(vitrine).toContain('{SIGNUP_KINDS.map((x) => (')
    expect(vitrine).not.toContain('TRADES')
    expect(read('lib/actions/auth.ts').match(/trade: tradeForKind\(values\.trade, values\.category\),/g)).toHaveLength(1)
    expect(read('lib/actions/company-link.ts')).toContain('trade: tradeForKind(values.trade, values.category),')
    expect(read('lib/actions/partners.ts')).toContain("tradeForKind(str(form, 'trade'), str(form, 'category'), current.trade as string)")
    expect(ar.partners.kind).toBe('نوع الحساب')
  })
})
