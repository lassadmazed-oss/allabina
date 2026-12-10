import CompanyWizard from '@/components/CompanyWizard'
import AuthRuntime from '@/components/ds/auth/AuthRuntime'
import AuthShell from '@/components/ds/auth/AuthShell'
import { Ic3d } from '@/components/ds/parts'
import type { Locale } from '@/lib/i18n'
import '@/styles/v4/pro-signup.css'

type WizardProps = Parameters<typeof CompanyWizard>[0]

/**
 * «افتح شركتك» للّي داخل بحسابو، في إطار الدخول (AuthShell، كارت واحد في الوسط): الرأس، «تحتاج معاونة؟» —
 * كيما التسجيل متاع الزائر في نفس الصفحة. قبل (حتّى 07/12/2026) كانت صفحة بيضاء بالـTailwind موش متاع التصميم.
 * الصفحة (fournisseur/inscription) تحضّر المعطيات وتعطيهم هنا؛ نفس العرض يخدم في المعاينة بلا قاعدة.
 */
export default function CompanySignupView({ locale, title, titleOffice, invitedFor, wizard }: { locale: Locale; title: string; titleOffice?: string; invitedFor?: React.ReactNode; wizard: WizardProps }) {
  return (
    <AuthShell locale={locale} flow="signup">
      <section className="ax-view cw-view" data-view="company" data-root aria-labelledby="cw-title">
        <span className="ax-badge-ic" aria-hidden="true">
          <Ic3d name="shop" size={64} eager />
        </span>
        {/* the title and the invitation inside the wizard: the title follows the activity chosen (an architect: «افتح مكتبك», 10/12/2026) */}
        <CompanyWizard {...wizard} title={title} titleOffice={titleOffice} invitedFor={invitedFor} />
      </section>
      <AuthRuntime fr={locale === 'fr'} />
    </AuthShell>
  )
}
