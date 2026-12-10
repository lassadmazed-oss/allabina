import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { PUBLIC_SECTIONS } from '@/lib/public-paths'
import { PUBLIC_PATHS } from '@/lib/seo'

const read = (p: string) => readFileSync(p, 'utf8')
// «اللّبنة للشركاء» = pro.html (07/12/2026): الصفحة + ProDs (الخادم) + ProLive (الحركة)
const PRO = ['app/[locale]/pro/page.tsx', 'components/ds/pro/ProDs.tsx', 'components/ds/pro/ProLive.tsx'].map(read).join(' ')
const WIZARD = read('components/CompanyWizard.tsx')
const PAGE = read('app/[locale]/fournisseur/inscription/page.tsx')
const ACTION = read('lib/actions/company-link.ts')
const LAUNCH = read('components/LaunchOfferCard.tsx')

/** فضاء الشركاء على طريقة مزاد — صاحب المشروع، 03/12/2026: «l'expérience نتاع اللي عنده المزوّد … كيما مزاد» */
describe('صفحة «شركتك عندها فترينة في اللَّبنة»', () => {
  it('صفحة عمومية: في الخريطة، في الورقة، وبوصف باللغتين', () => {
    expect(PUBLIC_SECTIONS).toContain('pro')
    expect(PUBLIC_PATHS).toContain('/pro')
    // قائمة الرأس ولّات قائمة التصميم (06/12/2026)؛ «اللّبنة للشركاء» في عمود «للمهنيين» أسفل كلّ صفحة
    expect(read('components/SiteFooter.tsx')).toContain("{ href: to('/pro'), label: L('اللّبنة للشركاء', t.proSpace.title) },")
    expect(ar.proSpace.heroTitle).toBe('شركتك عندها فترينة في اللَّبنة')
    expect(fr.proSpace.cta).toBe('Ouvrir mon entreprise')
  })

  it('«افتح شركتك» ولّا «فضاء شركتي» للّي عندو شركة؛ والتليفون متاع اللَّبنة', () => {
    // الصفحة مخبّية (04/12/2026): «فضاء شركتي» ولّا «افتح شركتك» يتختار في المتصفّح
    expect(PRO).toContain("supplierHref={to('/fournisseur')}")
    expect(PRO).toContain("const signupHref = to(`/fournisseur/inscription${trade === 'fournisseur' ? '' : `?metier=${trade}`}`)")
    expect(PRO).toContain("{L('فضاء شركتي', 'Mon espace entreprise')}")
    expect(PRO).toContain("{L('افتح شركتك', 'Ouvrir mon entreprise')}")
    expect(PRO).toContain("{heroCta('pro-cta')}")
    expect(read('components/HeaderAccount.tsx')).toContain('const supplier = !!useHeaderAccount()?.user?.supplier')
    expect(PRO).toContain('phone={{ href: companyPhoneHref(), label: companyPhoneLabel() }}')
    // الدخول (connexion.html، 07/12/2026): «عندك شركة بناء؟ فضاء المحترفين» في أسفل الإطار
    expect(read('app/[locale]/connexion/page.tsx')).toContain('<AuthShell')
    expect(read('components/ds/auth/AuthShell.tsx')).toContain('<Link className="ax-pro" href={`/${locale}/pro`}>')
  })

  it('عرض الانطلاق من «الباكات والأثمان» برك: مسكّر ← ولا كلمة؛ 100 % ← «N أشهر بلاش»', () => {
    expect(LAUNCH).toContain('if (!launchOpen(offer)) return null')
    expect(LAUNCH).toContain('offer.rate >= 100 ?')
    expect(LAUNCH).toContain('{formatQuantity(launchLeft(offer))}')
  })
})

// ثلاث خطوات من 07/12/2026 (صاحب المشروع: «this workflow is so dumb … confusing»): نشاطك · شركتك · صفحتك
describe('«افتح شركتك» في ثلاث خطوات', () => {
  it('الخطوات: النشاط ببطاقات، الشركة بزرّ «اسمي»، والصنف للمزوّد برك', () => {
    expect(WIZARD).toContain('onClick={() => setCompany(myName)}')
    expect(WIZARD).toContain('role="radio" aria-checked={kind === k.code}')
    expect(WIZARD).toContain("hidden={kind !== 'fournisseur'}")
    expect(WIZARD).toContain("required={kind === 'fournisseur'}")
    expect(WIZARD).toContain('<input type="hidden" name="trade" value={kind} />')
  })

  it('ما تتعدّاش لخطوة كان اللي قبلها صحيحة؛ وغلطة من الخادم ترجّعك للخطوة اللي فيها الخانة', () => {
    expect(WIZARD).toContain('if (to > step) for (let n = step; n < to; n++) if (!checkStep(n as Step)) return move(n as Step)')
    // step 3 too since the branches sit under the pack (10/12/2026)
    expect(WIZARD).toContain('for (const n of [1, 2, 3] as Step[]) if (!checkStep(n)) return move(n)')
    expect(WIZARD).toContain('const to = state.error ? STEP_OF_ERROR[state.error] : undefined')
  })

  it('الخطوة الأخيرة: عرض الانطلاق، الباكات اللي تصلح للنشاط، «من بعد»، و«افتح شركتك»', () => {
    expect(WIZARD).toContain('const fitting = packs.filter((p) => p.perks[kind] !== undefined)')
    expect(WIZARD).toContain('<input type="radio" name="pack_code" value="" checked={pack === \'\'}')
    expect(WIZARD).toContain(`<AxSubmit id="cw-send" label={office ? L('افتح مكتبك', 'Ouvrir mon cabinet') : L('افتح شركتك', 'Ouvrir mon entreprise')} kind="signup" />`)
    expect(PAGE).toContain('SIGNUP_KINDS.filter((k) => packFitsAudience(pack, packAudience(k)))')
    expect(PAGE).toContain('.filter((pack) => !pack.is_free && packPeriods(pack).length > 0)')
    expect(PAGE).toContain('launch: <LaunchOfferCard offer={offer} t={t} id="wiz-launch" />,')
  })

  it('الحفظ: الشركة تستنّى التفعيل، والباك المختار يولّي مطلب باك بنفس أقفال «اشتراكي»', () => {
    expect(ACTION).toContain("status: 'pending',")
    expect(ACTION).toContain(".from('packs').select('code, is_free, trades, sells_monthly, sells_annual, branches_included, branch_monthly_price').eq('code', packCode).eq('is_active', true)")
    expect(ACTION).toContain('if (row && !row.is_free && packFits({ trades: (row.trades as string[] | null) ?? null }, trade)) {')
    expect(ACTION).toContain('requested_pack: packCode, requested_period: period, pack_requested_at: new Date().toISOString()')
    expect(ACTION).toContain("await audit(session, 'pack.request', 'supplier', supplier.id as string, { after: { pack: packCode, period } })")
  })
})
