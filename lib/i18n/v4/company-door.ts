import type { Locale } from '@/lib/i18n'

/**
 * «أنشئ حسابك» في طريق «سجّل شركتك» (Saif 10/12/2026: «in the company وين موجودة الشركة not where you are going to
 * build … find all these kind of problems they don't make sense»). الزائر اللي ضغط «سجّل شركتك» يعمل حسابو الأوّل في
 * نفس باب الحريف (/citoyen/entrer، ولّا /citoyen/inscription كي الكود مسكّر)، والوجهة `next` ترجّعو لاستمارة الشركة.
 * الكلام هنا هو اللي يتبدّل في الطريق هذا؛ الباقي (الاسم، الرقم، كلمة السرّ) نفسو.
 */
const ar = {
  lede: 'أوّل حاجة حسابك، ومن بعد معطيات شركتك.',
  passLede: 'برقم تليفونك وكلمة سرّ تختارها. من بعد تسجّل شركتك بنفس الحساب.',
  govTitle: 'وين موجودة الشركة؟',
  emailHint: 'عليه توصلك طلبات الحرفاء والفواتير: المعاملة معانا الكلّ تمشي بالإيميل.',
  emailLede: 'رقمك ثبت بالكود. من توّا، المعاملة معانا الكلّ بالإيميل: طلبات الحرفاء، الفواتير، وكلّ جديد في شركتك.',
  emailLaterHint: 'كان ما تكتبوش توّا، ما يوصلك حتّى إيميل: الطلبات تبان في فضاء شركتك برك. تنجم تزيدو وقتلّي تحبّ.',
  emailSavedLede: 'عليه توصلك طلبات الحرفاء وكلّ المعاملة معانا. ثبّت إنّو صحيح:',
}

const fr: typeof ar = {
  lede: 'D’abord votre compte, ensuite les informations de votre société.',
  passLede: 'Avec votre numéro et un mot de passe de votre choix. Ensuite, vous inscrivez votre société avec le même compte.',
  govTitle: 'Où se trouve votre société ?',
  emailHint: 'Vous y recevrez les demandes des clients et les factures : tout se fait avec nous par e-mail.',
  emailLede: 'Votre numéro est confirmé par le code. Désormais, tout se fait avec nous par e-mail : les demandes des clients, les factures et chaque nouveauté de votre société.',
  emailLaterHint: 'Sans e-mail, vous ne recevrez rien : les demandes s’affichent seulement dans l’espace de votre société. Vous pourrez l’ajouter quand vous voulez.',
  emailSavedLede: 'Vous y recevrez les demandes des clients et tous nos échanges. Vérifiez qu’il est juste :',
}

export type CompanyDoorText = typeof ar

export const companyDoorText = (locale: Locale): CompanyDoorText => (locale === 'fr' ? fr : ar)

/** الوجهة هي استمارة الشركة: اللي يعمل حسابو توّا يسجّل شركة، موش يبني */
export const forCompany = (next: string, locale: string): boolean => next === `/${locale}/fournisseur/inscription` || next.startsWith(`/${locale}/fournisseur/inscription?`)
