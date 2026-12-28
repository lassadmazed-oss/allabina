import type { Locale } from '@/lib/i18n'

/** «كلّموني» تحت السوم (سيف 28/12/2026، components/ds/wizard/CallMe.tsx) */
export type CallMeTexts = {
  title: string
  lead: string
  call: string
  whatsapp: string
  /** أوّل ميساج في واتساب كي مازال ما فمّاش تقدير كامل */
  waHello: string
  name: string
  namePh: string
  phone: string
  send: string
  sending: string
  privacy: string
  doneTitle: string
  doneText: string
  errors: { name: string; phone: string; human: string; busy: string; generic: string }
}

export const CALL_ME_TEXTS: Record<Locale, CallMeTexts> = {
  ar: {
    title: 'تحبّ نحكيو على مشروعك؟',
    lead: 'اسمك ورقمك برك، بلا حساب وبلا كود.',
    call: 'كلّموني',
    whatsapp: 'واتساب',
    waHello: 'عسلامة، حسبت كلفة البناء في موقع اللَّبنة ونحبّ نحكي معاكم.',
    name: 'اسمك',
    namePh: 'الاسم واللقب',
    phone: 'رقم هاتفك',
    send: 'كلّموني',
    sending: 'يتبعث…',
    privacy: 'رقمك يشوفو فريق اللَّبنة برك.',
    doneTitle: 'وصلنا رقمك',
    doneText: 'فريق اللَّبنة يكلّمك، والتقدير متاعك قدّامو.',
    errors: {
      name: 'اكتب اسمك.',
      phone: 'الرقم لازم فيه 8 أرقام.',
      human: 'عاود اضغط مرّة أخرى، ما تثبّتناش اللي إنت موش روبو.',
      busy: 'وصلتنا برشا مطالب توّا. عاود بعد شويّة، ولّا كلّمنا على واتساب.',
      generic: 'ما تبعثش. عاود مرّة أخرى، ولّا كلّمنا على واتساب.',
    },
  },
  fr: {
    title: 'On parle de votre projet ?',
    lead: 'Votre nom et votre numéro, sans compte ni code.',
    call: 'Appelez-moi',
    whatsapp: 'WhatsApp',
    waHello: 'Bonjour, j’ai estimé mon projet sur le site AL LABINA et je souhaite en parler avec vous.',
    name: 'Votre nom',
    namePh: 'Nom et prénom',
    phone: 'Votre téléphone',
    send: 'Appelez-moi',
    sending: 'Envoi…',
    privacy: 'Seule l’équipe AL LABINA voit votre numéro.',
    doneTitle: 'Numéro bien reçu',
    doneText: 'L’équipe AL LABINA vous appelle, avec votre estimation sous les yeux.',
    errors: {
      name: 'Écrivez votre nom.',
      phone: 'Le numéro doit avoir 8 chiffres.',
      human: 'Appuyez encore une fois : la vérification anti-robot n’a pas abouti.',
      busy: 'Beaucoup de demandes en ce moment. Réessayez dans un instant ou écrivez-nous sur WhatsApp.',
      generic: 'L’envoi n’a pas abouti. Réessayez ou écrivez-nous sur WhatsApp.',
    },
  },
}
