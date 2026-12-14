import '@/styles/v4/auth-code-help.css'
import Link from 'next/link'
import { pick } from '@/components/ds/parts'
import { emailPhoneCodeAction } from '@/lib/actions/phone-code'
import { companyWhatsappHref } from '@/lib/company'
import { toLocale } from '@/lib/i18n'

/**
 * «ما وصلكش الكود؟» (manager 10/12/2026, live: WinSMS slow, «ما وصلت الكود»). Under «تأكيد»: the resend line with its
 * countdown (AuthRuntime `[data-resend]`, as before). 30 s after the screen shows (at once when the code is past its
 * time), it opens by itself into a calm box (CSS only, styles/v4/auth-code-help.css):
 * - a late SMS still works (lib/phone-codes.ts keeps the codes of the same request alive);
 * - «ابعثلنا على واتساب»: the company's WhatsApp (lib/company.ts), a message ready;
 * - «ادخل بكلمة السرّ» when that door applies: `password` is the login page, null while a NEW account waits for this code
 *   (its password is only set after the code, lib/door-signup.ts).
 * - «ابعثلي الكود بالإيميل» (Saif 14/12/2026: «الميساج راهو ما يوصلش»): `mail` is the masked e-mail typed with a NEW number
 *   (lib/sms.ts canMailCode), null otherwise. It submits the resend form (its Turnstile) to emailPhoneCodeAction.
 * Before it opens, nothing in it can be reached (visibility), and the resend line looks as it did.
 */
export default function CodeHelp({ locale, wait, now, password, mail = null }: { locale: string; wait: number; now: boolean; password: string | null; mail?: string | null }) {
  const L = pick(toLocale(locale))
  return (
    <div id="code-help" className="ax-nocode" data-now={now ? '' : undefined} role="group" aria-labelledby="code-help-h">
      {/* the box is drawn inside: the screen's entrance animation (ds-axUp) runs on each block of the view */}
      <div className="ax-nocode-box">
        <p className="ax-resend">
          <span id="code-help-h">{L('ما وصلكش الكود؟', 'Code pas reçu ?')}</span>{' '}
          {/* «عاود ابعثو»: فورمولار وحدو (code-resend-form)، بنفس الحدود وTurnstile — يستنّى كي الكود توّا خرج */}
          <button id="code-resend" className="ax-link" type="submit" form="code-resend-form" data-resend data-wait={wait}>
            {L('عاود ابعثو', 'Renvoyer')}
          </button>
        </p>
        <div className="ax-nocode-late">
          <p id="code-help-late" className="ax-nocode-sub">
            {L('ساعات الرسالة تبطى شويّة: كي توصل، الكود اللي فيها يخدم، حتّى كان طلبت واحد جديد.', 'Le SMS peut tarder : quand il arrive, son code marche, même si vous en avez demandé un autre.')}
          </p>
          {mail && (
            <p className="ax-nocode-more">
              <button id="code-help-mail" type="submit" form="code-resend-form" formAction={emailPhoneCodeAction}>
                {L('ابعثلي الكود بالإيميل', 'Recevoir le code par e-mail')}
              </button>
              <bdi className="ax-nocode-to" dir="ltr">
                {mail}
              </bdi>
            </p>
          )}
          <p className="ax-nocode-more">
            <a id="code-help-whatsapp" href={companyWhatsappHref(L('سلام، كود الـSMS ما وصلنيش.', 'Bonjour, le code SMS ne m’arrive pas.'))} target="_blank" rel="noopener noreferrer">
              {L('ابعثلنا على واتساب', 'Écrivez-nous sur WhatsApp')}
            </a>
            {password && (
              <Link id="code-help-password" href={password}>
                {L('ادخل بكلمة السرّ', 'Entrer avec le mot de passe')}
              </Link>
            )}
          </p>
        </div>
      </div>
    </div>
  )
}
