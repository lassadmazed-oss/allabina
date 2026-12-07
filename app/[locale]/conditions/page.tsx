import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import { LegalBody, LegalHero, LegalShort, type LegalArticle } from '@/components/ds/legal/LegalDs'
import LegalRuntime from '@/components/ds/legal/LegalRuntime'
import { pick } from '@/components/ds/parts'
import { COMPANY } from '@/lib/company'
import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import '@/styles/ds/legal.css'
import '@/styles/ds-b4.css'

/**
 * صفحة عمومية مخبّية: شروط الاستخدام العامّة (CGU) لمنصّة اللَّبنة للبناء والإعمار.
 */
export const revalidate = 300

const TERMS_UPDATED = '2026-12-06'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/conditions', t), title: t.legal.termsTitle }
}

/**
 * شروط الاستخدام = conditions.html متاع التصميم (07/12/2026، «استعمل كلّ تصميم عملتو كيما هو»): الواجهة، «بالمختصر»،
 * سبعة مواد بالفهرس، و«عندك سؤال على الشروط؟». نفس المضمون اللي كان (lib/i18n legal.termsSections) مقسوم كيما التصميم؛
 * الفرنسي من نفس النصّ. الهوية (الاسم، المعرّف الوحيد) من lib/company.ts.
 */
export default async function ConditionsPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const L = pick(locale)
  const fr = locale === 'fr'
  const to = (p: string) => `/${locale}${p}`
  const rne = <bdi>{COMPANY.rne}</bdi>

  const articles: LegalArticle[] = [
    {
      id: 'plateforme',
      title: L('المنصّة وشكون يديرها', 'La plateforme et son éditeur'),
      tldr: L('منصّة تونسية تعاونك تحسب، تختار، تودع مطلبك وتتابع ورشتك.', 'Une plateforme tunisienne pour estimer, choisir, déposer votre demande et suivre votre chantier.'),
      body: fr ? (
        <>
          <p>
            La plateforme Al Labina (allabina.site) est éditée par la société « {COMPANY.legalName.fr} », SARL dont le siège est à Sfax, identifiant unique {rne}. Toutes ses
            coordonnées sont sur la <Link href={to('/contact#legal')}>page contact</Link>.
          </p>
          <p>La plateforme vous permet de :</p>
          <ul>
            <li>estimer le coût d’un projet de construction ou de rénovation ;</li>
            <li>explorer des modèles de maisons et des matériaux ;</li>
            <li>déposer votre demande et suivre votre chantier ;</li>
            <li>contacter les partenaires : architectes, fournisseurs et banques.</li>
          </ul>
        </>
      ) : (
        <>
          <p>
            منصّة اللّبنة (allabina.site) تستغلّها شركة «{COMPANY.legalName.ar}»، وهي شركة ذات مسؤولية محدودة مقرّها بصفاقس، معرّفها الوحيد {rne}. تجد كلّ معطياتها في{' '}
            <Link href={to('/contact#legal')}>صفحة الاتّصال</Link>.
          </p>
          <p>تمكّنك المنصّة من:</p>
          <ul>
            <li>تقدير كلفة مشروع بناء أو ترميم؛</li>
            <li>استكشاف نماذج الديار والموادّ؛</li>
            <li>إيداع مطلبك ومتابعة حضيرتك؛</li>
            <li>التواصل مع الشركاء: المعماريين، المزوّدين والبنوك.</li>
          </ul>
        </>
      ),
    },
    {
      id: 'estimations',
      title: L('التقديرات ومرصد الأسعار', 'Estimations et observatoire des prix'),
      tldr: L('الأرقام في الموقع للتخطيط، موش عرض ملزم. السوم النهائي في الديفي والعقد.', 'Les chiffres du site servent à planifier, ce n’est pas une offre ferme. Le prix final est celui du devis et du contrat.'),
      body: fr ? (
        <>
          <p>
            Les résultats du <Link href={to('/simulateur')}>simulateur de coût</Link>, du programme « <Link href={to('/brique-par-brique')}>Brique par brique</Link> » et de l’
            <Link href={to('/prix')}>observatoire des prix</Link> sont des estimations indicatives pour vous aider à planifier ; ils ne constituent pas une offre contractuelle.
          </p>
          <p>
            Le coût final, les délais et les conditions d’exécution sont fixés uniquement par le <b>devis détaillé et le contrat signé</b> avec « {COMPANY.legalName.fr} ».
          </p>
        </>
      ) : (
        <>
          <p>
            ما تعطيه <Link href={to('/simulateur')}>حاسبة الكلفة</Link>، وبرنامج «<Link href={to('/brique-par-brique')}>لبنة بلبنة</Link>»، و<Link href={to('/prix')}>مرصد الأسعار</Link> هي
            تقديرات تقريبية تساعدك على التخطيط، ولا تمثّل عرضاً تعاقدياً ملزماً.
          </p>
          <p>
            الكلفة النهائية والآجال وشروط التنفيذ يحدّدها فقط <b>الديفي المفصّل والعقد الممضى</b> مع شركة «{COMPANY.legalName.ar}».
          </p>
        </>
      ),
    },
    {
      id: 'compte',
      title: L('حسابك والتزاماتك', 'Votre compte et vos engagements'),
      tldr: L('معطيات صحيحة، كلمة سرّ ما تعطيهاش لحدّ، وما فماش مطالب وهمية.', 'Des informations exactes, un mot de passe que vous ne donnez à personne, et pas de fausses demandes.'),
      body: fr ? (
        <>
          <ul>
            <li>
              <b>Informations exactes :</b> en créant votre compte ou en déposant une demande, vous vous engagez à fournir des informations exactes.
            </li>
            <li>
              <b>Mot de passe :</b> sa confidentialité est sous votre responsabilité.
            </li>
            <li>
              <b>Interdit :</b> utiliser la plateforme pour envoyer des demandes fictives ou abusives, ou pour publier un contenu illicite.
            </li>
          </ul>
          <p>L’administration de la plateforme peut suspendre tout compte dont l’usage abusif est établi.</p>
        </>
      ) : (
        <>
          <ul>
            <li>
              <b>معطيات صحيحة:</b> عند إنشاء الحساب أو إيداع مطلب، تلتزم بتقديم معلومات صحيحة.
            </li>
            <li>
              <b>كلمة السرّ:</b> المحافظة على سرّيتها مسؤوليتك.
            </li>
            <li>
              <b>ممنوع:</b> استعمال المنصّة لإرسال مطالب وهمية أو مزعجة، أو لنشر محتوى مخالف للقانون.
            </li>
          </ul>
          <p>ويحقّ لإدارة المنصّة تعليق أيّ حساب يثبت سوء استعماله.</p>
        </>
      ),
    },
    {
      id: 'partenaires',
      title: L('الشركاء، المهنيّون والإشهار', 'Partenaires, professionnels et publicité'),
      tldr: L('كلّ شريك مسؤول على صفحتو، والإشهار يتعدّى على مصادقة الإدارة قبل ما يطلع.', 'Chaque partenaire répond de sa page, et la publicité est validée par l’équipe avant de paraître.'),
      body: fr ? (
        <>
          <p>Chaque partenaire, fournisseur, architecte ou banque, est seul responsable de l’exactitude de ce qu’il publie sur sa page : informations, photos, catalogue et engagements annoncés.</p>
          <p>
            Les <Link href={to('/publicite')}>espaces publicitaires</Link> et les packs sont soumis à la validation de l’équipe, et leurs factures sont réglées hors plateforme. L’équipe peut
            masquer ou refuser tout contenu trompeur ou non conforme.
          </p>
        </>
      ) : (
        <>
          <p>كلّ شريك، مزوّداً كان أو معمارياً أو بنكاً، يتحمّل وحده المسؤولية الكاملة عن صحّة ما ينشره في صفحته: معطياته، صوره، كاتالوجه والالتزامات التي يعلنها.</p>
          <p>
            تخضع <Link href={to('/publicite')}>المساحات الإشهارية</Link> والباكات لمصادقة الإدارة، وتُسوّى فواتيرها خارج المنصّة. وللإدارة أن تخفي أو ترفض أيّ محتوى مضلّل أو مخالف.
          </p>
        </>
      ),
    },
    {
      id: 'propriete',
      title: L('الملكية الفكرية', 'Propriété intellectuelle'),
      tldr: L('الشعار، النصوص والنماذج محميّة: ما تتنسخش من غير إذن مكتوب.', 'Logo, textes et modèles sont protégés : pas de copie sans autorisation écrite.'),
      body: fr ? (
        <>
          <p>Le logo Al Labina, les textes, les interfaces et les modèles publiés sur la plateforme sont protégés par la propriété intellectuelle de la société ou des architectes et partenaires concernés.</p>
          <p>
            Ils ne peuvent être copiés, republiés ou exploités commercialement sans <b>autorisation écrite préalable</b>.
          </p>
        </>
      ) : (
        <>
          <p>شعار اللّبنة والنصوص والواجهات والنماذج المنشورة على المنصّة محميّة بحقوق الملكية الفكرية، وهي ملك للشركة أو لأصحابها من المعماريين والشركاء.</p>
          <p>
            لا يجوز نسخها أو إعادة نشرها أو استغلالها تجارياً دون <b>إذن كتابي مسبق</b>.
          </p>
        </>
      ),
    },
    {
      id: 'responsabilite',
      title: L('المسؤولية وتوفّر الخدمة', 'Responsabilité et disponibilité'),
      tldr: L('نخدمو باش المنصّة تبقى خدّامة وآمنة، أما فمّا حاجات خارجة على يدّنا.', 'Nous veillons à ce que la plateforme reste disponible et sûre, mais certaines choses ne dépendent pas de nous.'),
      body: fr ? (
        <>
          <p>Al Labina veille à la continuité et à la sécurité technique de la plateforme, sans être responsable :</p>
          <ul>
            <li>des interruptions temporaires pour maintenance ;</li>
            <li>des pannes indépendantes de sa volonté ;</li>
            <li>des décisions des banques en matière de financement ;</li>
            <li>de tout accord conclu directement en dehors de ses contrats.</li>
          </ul>
        </>
      ) : (
        <>
          <p>تعمل اللّبنة على ضمان استمرارية المنصّة وأمنها التقني، ولا تتحمّل المسؤولية عن:</p>
          <ul>
            <li>الانقطاعات المؤقّتة بسبب الصيانة؛</li>
            <li>الأعطاب الخارجة عن إرادتها؛</li>
            <li>قرارات البنوك في ما يخصّ التمويل؛</li>
            <li>أيّ اتّفاق يتمّ مباشرة خارج عقودها.</li>
          </ul>
        </>
      ),
    },
    {
      id: 'loi',
      title: L('القانون المنطبق والتعديلات', 'Droit applicable et modifications'),
      tldr: L('القانون التونسي، ومحاكم صفاقس كان ما لقيناش حلّ بالتراضي.', 'Le droit tunisien, et les tribunaux de Sfax à défaut d’accord amiable.'),
      body: fr ? (
        <>
          <p>
            Les présentes conditions sont régies par le droit tunisien. À défaut de règlement amiable, les <b>tribunaux de Sfax</b> sont compétents.
          </p>
          <p>Elles peuvent être mises à jour au fil de l’évolution des services de la plateforme ; la date de dernière mise à jour indiquée en haut de la page fait foi.</p>
        </>
      ) : (
        <>
          <p>
            تخضع هذه الشروط للقانون التونسي. وعند تعذّر الحلّ الودّي، تكون <b>محاكم صفاقس</b> هي المختصّة.
          </p>
          <p>يمكن تحيين هذه الشروط كلّما تطوّرت خدمات المنصّة، ويُعتمد تاريخ آخر تحديث المذكور أعلى الصفحة.</p>
        </>
      ),
    },
  ]

  const privacy = { href: to('/confidentialite'), label: t.legal.privacyTitle }
  return (
    <>
      <PublicHeader locale={locale} t={t} path="/conditions" overlay solid />
      <div className="ds ds-c-legal">
        <main id="main" className="lg">
          <LegalHero
            locale={locale}
            icon="handshake"
            chip={t.legal.termsTitle}
            title={L('شروط الاستخدام،', 'Conditions d’utilisation,')}
            gold={L('بالواضح', 'en clair')}
            lead={L(
              'كيفاش تستعمل منصّة اللّبنة: شنوّة تعني الأرقام اللي تشوفها، شنوّة مطلوب منك ومن شركائنا، وشكون مسؤول على شنوّة.',
              'Comment utiliser la plateforme Al Labina : ce que veulent dire les chiffres affichés, ce qui est attendu de vous et de nos partenaires, et qui répond de quoi.',
            )}
            updated={TERMS_UPDATED}
            other={privacy}
          />
          <LegalShort
            locale={locale}
            items={[
              { icon: 'calculator', title: L('الأرقام للتخطيط', 'Des chiffres pour planifier'), body: L('التقدير يعاونك تحضّر. السوم والآجال يتثبّتوا في الديفي والعقد.', 'L’estimation vous aide à préparer. Prix et délais sont fixés par le devis et le contrat.') },
              { icon: 'key', title: L('حسابك أمانة عندك', 'Votre compte, votre responsabilité'), body: L('معطيات صحيحة، وكلمة سرّك ما تعطيهاش لحتّى حدّ.', 'Des informations exactes, et un mot de passe que vous ne donnez à personne.') },
              { icon: 'handshake', title: L('كلّ شريك مسؤول على صفحتو', 'Chaque partenaire répond de sa page'), body: L('معطياتو، تصاورو وأسوامو. والإشهار يتصادق عليه قبل ما يطلع.', 'Ses informations, ses photos et ses prix. La publicité est validée avant de paraître.') },
              { icon: 'shield', title: L('القانون التونسي', 'Le droit tunisien'), body: L('وكان صار خلاف وما لقيناش حلّ بالتراضي: محاكم صفاقس.', 'Et en cas de litige sans accord amiable : les tribunaux de Sfax.') },
            ]}
          />
          <LegalBody
            locale={locale}
            label={t.legal.termsTitle}
            articles={articles}
            ask={{ title: L('عندك سؤال على الشروط؟', 'Une question sur les conditions ?'), body: L('اكتبلنا ولا كلّمنا، فريق اللّبنة يوضّحلك.', 'Écrivez-nous ou appelez-nous, l’équipe Al Labina vous explique.'), other: privacy }}
          />
        </main>
        <LegalRuntime copied={L('تنسخ', 'Copié')} />
      </div>
    </>
  )
}
