import type { Locale } from '@/lib/i18n'

/**
 * «أكمل إيميلك» (owner 10/12/2026: «a FORCED popup to fill the email, cannot get past it; once filled, never show it
 * again») and the e-mail's own errors, in both languages.
 */
export type EmailRequiredText = {
  title: string
  lede: string
  shared: string
  label: string
  submit: string
  saving: string
  required: string
  invalid: string
  /** «did you mean …?» */
  typo: (suggestion: string) => string
  useIt: string
  generic: string
}

const AR: EmailRequiredText = {
  title: 'أكمل إيميلك',
  lede: 'نحتاجو إيميلك باش نبعثولك فواتيرك وأخبار حسابك، وتنجم تدخل بيه. مرّة وحدة برك.',
  shared: 'نفس الإيميل لفضاءاتك الكلّ.',
  label: 'الإيميل',
  submit: 'سجّل الإيميل',
  saving: 'نسجّلو…',
  required: 'اكتب إيميلك.',
  invalid: 'الإيميل هذا موش صحيح، ثبّت فيه.',
  typo: (s) => `تقصد ${s}؟`,
  useIt: 'إيه، هذا',
  generic: 'ما تسجّلش، عاود.',
}

const FR: EmailRequiredText = {
  title: 'Complétez votre e-mail',
  lede: 'Il nous faut votre e-mail pour vous envoyer vos factures et les nouvelles de votre compte, et pour vous connecter avec. Une seule fois.',
  shared: 'Le même e-mail pour tous vos espaces.',
  label: 'E-mail',
  submit: 'Enregistrer l’e-mail',
  saving: 'Enregistrement…',
  required: 'Écrivez votre e-mail.',
  invalid: 'Cet e-mail n’est pas valide.',
  typo: (s) => `Vouliez-vous dire ${s} ?`,
  useIt: 'Oui, celui-ci',
  generic: 'Non enregistré, réessayez.',
}

export const emailRequiredText = (locale: Locale): EmailRequiredText => (locale === 'fr' ? FR : AR)
