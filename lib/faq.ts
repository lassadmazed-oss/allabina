import { companyPhoneLabel, OFFICES } from '@/lib/company'
import { ltr } from '@/lib/format'
import { GUARANTEE } from '@/lib/garantie'

/**
 * «الأسئلة المتكرّرة» (Saif 17/12/2026: «نخرجوا احنا زاد حاجة اسمها الأسئلة المتكررة… ونجاوبوا عليهم بور لا كريديبيليتي»).
 * كلّ جواب من حاجة موجودة في الموقع: الضمان (lib/garantie.ts)، الخلاص (30 % والباقي حسب تقدّم الأشغال)، الديفي HT وTTC،
 * البلوك الأسرع (60 لـ90 يوم، سيف 22/12/2026)، الدار الاقتصادية بلا رقم (سومها يتحسب على كلّ دار)، الخلاص بالتقسيط
 * (lib/facilite.ts)، والمكاتب من lib/company.ts.
 *
 * مازالو يستنّاو جوابو، ما يتكتبوش قبل: «وين تخدمو؟»، «كان نبطّل بعد التسبقة؟»، «رخصة البناء شكون يعملها؟»، «لازم الأرض
 * بالرسم العقاري؟».
 *
 * `home`: الستّة اللي يبانو في الصفحة الأولى. `garantie`: الجواب هو صندوق «شنوّة نضمنو؟» بأسطرو الثلاثة.
 */
type Both = { ar: string; fr: string }

export type FaqItem = {
  id: string
  q: Both
  a: Both
  home?: boolean
  garantie?: boolean
  link?: { href: string; label: Both }
}

const offices = (fr: boolean): string =>
  OFFICES.map((o) => (fr ? o.city.fr : o.city.ar) + (o.seat ? (fr ? ' (siège)' : ' (المقرّ)') : '')).join(fr ? ', ' : '، ')

/** «الضمان» كنصّ واحد، للـ JSON-LD وللّي ما يشوفش الصندوق */
const guaranteeText = (fr: boolean): string =>
  [GUARANTEE.short, ...GUARANTEE.lines.map((l) => ({ ar: `${l.title.ar}: ${l.body.ar}`, fr: `${l.title.fr} : ${l.body.fr}` }))]
    .map((x) => (fr ? x.fr : x.ar))
    .join(fr ? '. ' : '. ')

/** `taqsit`: التقسيط يخدم (الإدارة تنجّم تسكّرو)، فسؤالو يبان */
export function faqItems({ taqsit = false }: { taqsit?: boolean } = {}): FaqItem[] {
  const phone = companyPhoneLabel()
  return [
    {
      id: 'garantie',
      home: true,
      garantie: true,
      q: { ar: 'شنوّة تضمنو، وقدّاش من عام؟', fr: 'Que garantissez-vous, et pour combien de temps ?' },
      a: { ar: guaranteeText(false), fr: guaranteeText(true) },
    },
    {
      id: 'cout',
      home: true,
      q: { ar: 'قدّاش تتكلّف داري؟', fr: 'Combien coûtera ma maison ?' },
      a: {
        ar: 'الحاسبة تعطيك تقدير في دقيقة حسب المساحة والطوابق والولاية. من بعد ندرسو مشروعك ونعطيوك ديفي مفصّل: كلّ سوم فيه بلا أداء (HT) وبالأداء (TTC).',
        fr: 'Le simulateur vous donne une estimation en une minute selon la surface, les niveaux et le gouvernorat. Ensuite nous étudions votre projet et vous remettons un devis détaillé : chaque prix hors taxes (HT) et toutes taxes comprises (TTC).',
      },
      link: { href: '/simulateur?kind=construction', label: { ar: 'أحسب داري', fr: 'Calculer ma maison' } },
    },
    {
      id: 'paiement',
      home: true,
      q: { ar: 'كيفاش نخلّص؟', fr: 'Comment se fait le paiement ?' },
      a: {
        ar: `تسبقة ${ltr('30\u00a0%')} عند الإمضاء على العقد، والباقي حسب تقدّم الأشغال.`,
        fr: 'Une avance de 30\u00a0% à la signature du contrat, puis le reste au fil de l’avancement des travaux.',
      },
    },
    ...(taqsit
      ? [
          {
            // سيف 22/12/2026؛ الدفعة والمدّة يتبدّلو من الإدارة، فالأرقام في /taqsit
            id: 'taqsit',
            q: { ar: 'نجّم نبني داري بالتقسيط؟', fr: 'Puis-je construire par mensualités ?' },
            a: {
              ar: 'إيه، بالبناء العادي ولّا بالبلوك: دفعة أولى بعد العقد، والباقي كلّ شهر. على الدار نصف جاهزة ولّا الأشغال الكبرى وحدها. التشطيبات بالخلاص العادي.',
              fr: 'Oui, en construction classique ou en blocs : un apport après le contrat, puis une mensualité chaque mois. Pour la maison semi-finie ou le gros œuvre seul ; les finitions se paient normalement.',
            },
            link: { href: '/taqsit', label: { ar: 'شوف كيفاش', fr: 'Voir comment' } },
          },
        ]
      : []),
    {
      id: 'plan',
      home: true,
      q: { ar: 'ما عنديش بلان، شنوّة نعمل؟', fr: 'Je n’ai pas de plan, que faire ?' },
      a: {
        ar: 'عندك بلان؟ ابعثو. ما عندكش؟ اختار معماري من شبكة اللّبنة يرسملك البلان والتصوّر، ولّا ابدا من نموذج من النماذج متاعنا.',
        fr: 'Vous avez un plan ? Envoyez-le. Sinon, choisissez un architecte du réseau Al Labina pour dessiner le plan et la vue de votre maison, ou partez d’un de nos modèles.',
      },
      link: { href: '/architectes', label: { ar: 'المعماريون', fr: 'Les architectes' } },
    },
    {
      id: 'suivi',
      home: true,
      q: { ar: 'نجّم نتبّع الحضيرة من بعيد؟', fr: 'Puis-je suivre le chantier à distance ?' },
      a: {
        ar: 'إيه. في فضاءك تلقى وين وصلنا، شنوّة تكمّل وشنوّة باقي: بالتصاور وبتقارير ممضية، وقت ما تحبّ ومن تليفونك.',
        fr: 'Oui. Dans votre espace, vous voyez où en est le chantier, ce qui est fait et ce qui reste : en photos et en rapports signés, quand vous voulez, depuis votre téléphone.',
      },
    },
    {
      id: 'eco',
      home: true,
      q: { ar: 'شنوّة «دار صحيحة»؟', fr: 'Qu’est-ce que la « Maison Solide » ?' },
      a: {
        ar: 'دار نصف جاهزة بالبلوك، حيوطها تهزّ. الأرضي واللي بطابق تتسلّمهم بين 60 و90 يوم، وسوم كلّ دار مكتوب عليها: الهيكل، الليقة برّا وداخل، وتمديدات الضوء والماء. السقف بالجبس والتشطيبات موش داخلين في السوم.',
        fr: 'Une maison semi-finie en blocs, aux murs porteurs. Livrée en 60 à 90 jours pour un plain-pied ou un étage, au prix affiché sur chaque maison : gros œuvre, enduits dehors et dedans, et gaines d’électricité et d’eau. Le plafond en plâtre et les finitions ne sont pas compris.',
      },
      link: { href: '/maison-eco', label: { ar: 'شوف الدار', fr: 'Voir la maison' } },
    },
    {
      id: 'finitions',
      q: { ar: 'شكون يختار التشطيبات؟', fr: 'Qui choisit les finitions ?' },
      a: {
        ar: 'إنت. تختار شنوّة تحبّ في دارك من كاتالوج شركاء اللّبنة: كلّ قطعة بسومها، والمجموع يتبع اختياراتك. ضمانها عند الشريك اللي باعها ولّا ركّبها.',
        fr: 'Vous. Vous choisissez ce que vous aimez chez vous dans le catalogue des partenaires Al Labina : chaque pièce avec son prix, et le total suit vos choix. Leur garantie est celle du partenaire qui les a vendues ou posées.',
      },
      link: { href: '/choix', label: { ar: 'الكاتالوج', fr: 'Le catalogue' } },
    },
    {
      id: 'bloc',
      q: { ar: 'تبنيو بالبلوك ولّا بالآجور؟', fr: 'Vous construisez en blocs ou en briques ?' },
      a: {
        ar: 'الزوز، وإنت تختار. البلوك أسرع برشا: دار نصف جاهزة بين 60 و90 يوم. والفرق في السوم مكتوب قبل ما تقرّر.',
        fr: 'Les deux, au choix. Le bloc va beaucoup plus vite : une maison semi-finie en 60 à 90 jours. L’écart de prix est affiché avant que vous décidiez.',
      },
      link: { href: '/methodes', label: { ar: 'طرق البناء', fr: 'Méthodes de construction' } },
    },
    {
      // سيف 22/12/2026: «بلوك راهو أقوى برشا من الياجور»؛ بلا رقم مقاومة حتّى تجي وثيقة المصنّع
      id: 'bloc-brique',
      q: { ar: 'شنوّة الفرق بين البلوك والياجور؟', fr: 'Quelle différence entre le bloc et la brique ?' },
      a: {
        ar: 'الياجور يسكّر الحيط، والهيكل وحدو يهزّ الدار. البلوك حيط حامل: يهزّ الصبّة مع العرص، والحيط يطلع أسرع. نبنيو بالزوز، والهيكل مضمون عشر سنين.',
        fr: 'La brique remplit le mur, et l’ossature porte seule la maison. Le bloc fait un mur porteur : il porte la dalle avec les poteaux, et le mur monte plus vite. Nous construisons avec les deux ; la structure est garantie dix ans.',
      },
      link: { href: '/methodes#vs', label: { ar: 'شوف المقارنة', fr: 'Voir la comparaison' } },
    },
    {
      id: 'bureaux',
      q: { ar: 'وين نلقاكم؟', fr: 'Où vous trouver ?' },
      a: {
        // the phone isolated left-to-right, or Arabic shows «630 120 98»
        ar: `عندنا ${OFFICES.length === 3 ? 'ثلاثة' : OFFICES.length} مكاتب: ${offices(false)}. والتليفون ${ltr(phone)}.`,
        fr: `Nous avons ${OFFICES.length} bureaux : ${offices(true)}. Téléphone : ${phone}.`,
      },
      link: { href: '/contact', label: { ar: 'اتّصل بنا', fr: 'Nous contacter' } },
    },
  ]
}

/** FAQPage للـ Google: نفس الأسئلة والأجوبة اللي في الصفحة */
export function faqJsonLd(locale: 'ar' | 'fr', items: FaqItem[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    inLanguage: locale === 'fr' ? 'fr-TN' : 'ar-TN',
    mainEntity: items.map((it) => ({
      '@type': 'Question',
      name: it.q[locale],
      acceptedAnswer: { '@type': 'Answer', text: it.a[locale].replace(/[\u2066-\u2069]/g, '') },
    })),
  }
}
