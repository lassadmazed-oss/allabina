import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import { ArrowI, CopyBtn } from '@/components/ds/bits'
import { LegalBody, LegalHero, LegalShort, type LegalArticle } from '@/components/ds/legal/LegalDs'
import LegalRuntime from '@/components/ds/legal/LegalRuntime'
import { Ic3d, pick } from '@/components/ds/parts'
import { COMPANY } from '@/lib/company'
import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import { KEEP_DAYS } from '@/lib/stats'
import '@/styles/ds/legal.css'
import '@/styles/ds-b4.css'

/**
 * صفحة عمومية مخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): ما تقراش الجلسة ولا الطلب، فتتحضّر مرّة
 * وتتبعث جاهزة؛ تتجدّد كي الإدارة تبدّل (revalidatePublic) وإلّا كلّ خمس دقايق. الحساب يجي في المتصفّح.
 */
export const revalidate = 300

/** يتبدّل كلّما تبدّل نصّ السياسة. لا يُصدَّر: ملفّ الصفحة لا يصدّر إلّا ما يعرفه Next */
const PRIVACY_UPDATED = '2026-12-23'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/confidentialite', t), title: t.legal.privacyTitle }
}

/**
 * سياسة الخصوصية = confidentialite.html متاع التصميم (07/12/2026): الواجهة، «بالمختصر»، تسعة مواد بالفهرس، الكعكات
 * الخمسة بأيقوناتهم، والإيميل بزرّ «انسخ». المضمون هو اللي تعملو المنصّة فعلاً (نفس النصّ اللي كان في lib/i18n
 * legal.*، والتصميم كتبو منّو): ما تطلبه النماذج، من يرى ماذا (الصلاحيات، طلبات الشركاء)، المزوّدون التقنيون الثلاثة،
 * والكعكات الخمسة (lib/account-hint.ts، lib/visitor-basket.ts، lib/journey-carry.ts، lib/citizen-devices.ts، الجلسة).
 * إن تبدّل شيء من هذا في الشفرة، يتبدّل النصّ وتاريخه.
 * 23/12/2026: الزيارات تتسجّل («الإحصائيات»، lib/visits.ts وlib/visit-client.ts) بلا كعكة: شنوّة يتسجّل، شكون يشوفو، 90 يوم
 * (KEEP_DAYS)، وكيفاش يوقّفها الزائر (Global Privacy Control). والقاعدة ولّات في باريس.
 */
export default async function PrivacyPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const L = pick(locale)
  const fr = locale === 'fr'
  const to = (p: string) => `/${locale}${p}`
  const mailSubject = `mailto:${COMPANY.email}?subject=${encodeURIComponent(L('طلب يخصّ معطياتي الشخصية', 'Demande concernant mes données personnelles'))}`
  const noAds = (text: string) => (
    <p className="lg-noads">
      <Ic3d name="shield" size={64} />
      {text}
    </p>
  )
  const cookie = (icon: string, title: string, body: string, until?: React.ReactNode) => (
    <li>
      <Ic3d name={icon} size={64} />
      <b>{title}</b>
      <span>{body}</span>
      {until && <em>{until}</em>}
    </li>
  )

  const articles: LegalArticle[] = [
    {
      id: 'responsable',
      title: L('من المسؤول عن معطياتك', 'Qui est responsable de vos données'),
      tldr: L(`شركة «${COMPANY.legalName.ar}»، صاحبة المنصّة.`, `La société « ${COMPANY.legalName.fr} », éditrice de la plateforme.`),
      body: fr ? (
        <p>
          Le responsable du traitement de vos données est la société « {COMPANY.legalName.fr} », éditrice de la plateforme Al Labina. Son adresse et son identifiant sont sur la{' '}
          <Link href={to('/contact#legal')}>page contact</Link>.
        </p>
      ) : (
        <p>
          المسؤول عن معالجة معطياتك هو شركة «{COMPANY.legalName.ar}»، صاحبة منصّة اللّبنة. تجد عنوانها ومعرّفها في <Link href={to('/contact#legal')}>صفحة الاتّصال</Link>.
        </p>
      ),
    },
    {
      id: 'collecte',
      title: L('ما نجمعه', 'Ce que nous collectons'),
      tldr: L('كان اللي يلزمنا باش ندرسو مطلبك، نخدمو حسابك ونحسّنو الموقع.', 'Seulement ce qu’il faut pour étudier votre demande, faire fonctionner votre compte et améliorer le site.'),
      body: fr ? (
        <ul>
          <li>
            <b>À la création d’un compte ou au dépôt d’une demande :</b> votre nom, votre téléphone, votre gouvernorat, ainsi que votre adresse et votre e-mail si vous les indiquez.
          </li>
          <li>
            <b>Quand votre dossier avance :</b> situation familiale, vos revenus et ceux de votre conjoint, vos charges, votre apport personnel, et les documents que vous déposez (pièce d’identité,
            justificatif de revenus, titre de propriété, plan…).
          </li>
          <li>
            <b>Ce que vous enregistrez sur la plateforme :</b> simulations de coût, vos choix dans le panier, et les demandes de consultation ou de financement que vous envoyez.
          </li>
          <li>
            <b>Si vous êtes partenaire</b> (fournisseur, architecte ou banque) : nom de la société, nom, e-mail et téléphone du responsable, ce que vous publiez sur votre page (logo, photos,
            catalogue), et les factures de pack.
          </li>
          <li>
            <b>Si vous envoyez une candidature de professionnel ou une demande d’espace publicitaire :</b> ce que vous avez écrit dans le formulaire et le fichier joint.
          </li>
          <li id="visites">
            <b>Quand vous visitez le site :</b> les pages ouvertes et le temps passé sur chacune, la date et l’heure, le site d’où vous venez, le type d’appareil et de navigateur, et votre région
            approximative. Si vous êtes connecté, ces visites sont liées à votre compte. Sinon, nous ne savons pas qui vous êtes : vous êtes un numéro qui change chaque jour, et votre adresse IP
            n’est pas enregistrée.
          </li>
        </ul>
      ) : (
        <ul>
          <li>
            <b>عند إنشاء حساب أو إيداع مطلب:</b> اسمك، رقم هاتفك، ولايتك، وكذلك عنوانك وبريدك الإلكتروني إن أدخلتهما.
          </li>
          <li>
            <b>عندما يتقدّم ملفّك:</b> وضعيتك العائلية، مداخيلك ومداخيل قرينك، أعباؤك، مساهمتك الشخصية، والوثائق التي ترفعها (بطاقة التعريف، إثبات الدخل، وثيقة الملكية، المثال…).
          </li>
          <li>
            <b>ما تحفظه في المنصّة:</b> محاكاة الكلفة، اختياراتك في السلّة، وطلبات الاستشارة أو التمويل التي ترسلها.
          </li>
          <li>
            <b>إن كنت شريكاً</b> (مزوّداً أو معمارياً أو بنكاً): اسم الشركة، اسم المسؤول وبريده وهاتفه، ما تنشره في صفحتك (الشعار، الصور، الكاتالوج)، وفواتير الباك.
          </li>
          <li>
            <b>إن أرسلت طلب عمل كمهني أو طلب مساحة إشهارية:</b> ما كتبته في النموذج والملفّ الذي أرفقته.
          </li>
          <li id="visites">
            <b>عندما تزور الموقع:</b> الصفحات التي تفتحها والوقت الذي تقضيه في كلّ واحدة، التاريخ والساعة، الموقع الذي جئت منه، نوع جهازك ومتصفّحك، وجهتك التقريبية. إن كنت داخلاً بحسابك، ترتبط
            هذه الزيارات بحسابك. وإن كنت بلا حساب، لا نعرف من أنت: أنت رقم يتبدّل كلّ يوم، ولا نحفظ عنوان IP متاعك.
          </li>
        </ul>
      ),
    },
    {
      id: 'pourquoi',
      title: L('لماذا نجمعها', 'Pourquoi nous les collectons'),
      tldr: L('باش ندرسو مطلبك، نخدمو حسابك ونحسّنو الموقع. لا بيع ولا إشهار.', 'Pour étudier votre demande, faire fonctionner votre compte et améliorer le site. Ni vente, ni publicité.'),
      body: (
        <>
          <ul>
            <li>{L('دراسة مطلبك والاتّصال بك، وإعداد التقديرات والديفيات؛', 'étudier votre demande, vous contacter, préparer estimations et devis ;')}</li>
            <li>{L('تشغيل حسابك وحمايته؛', 'faire fonctionner et protéger votre compte ;')}</li>
            <li>{L('تسيير الشراكات: الباكات، الفواتير والمراسلات المتعلّقة بها؛', 'gérer les partenariats : packs, factures et messages correspondants ;')}</li>
            <li>{L('معرفة ما يُستعمل في الموقع وأين يتوقّف الناس، لنصلحه ونساعدك.', 'savoir ce qui est utilisé sur le site et où les visiteurs s’arrêtent, pour l’améliorer et vous aider.')}</li>
          </ul>
          {noAds(L('لا نبيع معطياتك، ولا نستعملها في الإشهار.', 'Nous ne vendons pas vos données et ne les utilisons pas pour de la publicité.'))}
        </>
      ),
    },
    {
      id: 'acces',
      title: L('من يطّلع عليها', 'Qui y a accès'),
      tldr: L('كلّ واحد يشوف كان اللي يلزمو.', 'Chacun ne voit que ce dont il a besoin.'),
      body: fr ? (
        <ul>
          <li>
            <b>L’équipe Al Labina,</b> chacun selon son rôle : votre dossier financier n’est vu que par ceux qui en ont besoin pour l’étudier, et vos visites du site par la direction seulement.
          </li>
          <li>
            <b>Le partenaire que vous contactez</b> (architecte, banque, fournisseur) : il reçoit ce que vous avez écrit dans cette demande, rien d’autre.
          </li>
          <li>
            <b>Ce qu’un partenaire publie sur sa page</b> (nom de société, photos, catalogue) est public par nature.
          </li>
          <li>
            <b>Les prestataires techniques de la plateforme :</b> hébergement chez Vercel, base de données et fichiers chez Supabase (Paris, France), e-mail chez Hostinger. Ils traitent les données
            pour notre compte uniquement.
          </li>
        </ul>
      ) : (
        <ul>
          <li>
            <b>فريق اللّبنة،</b> كلٌّ حسب دوره: ملفّك المالي لا يطّلع عليه إلّا من يحتاجه لدراسته، وزياراتك للموقع لا تطّلع عليها إلّا الإدارة العامّة.
          </li>
          <li>
            <b>الشريك الذي تراسله</b> (معماري، بنك، مزوّد): يستلم ما كتبته في ذلك الطلب فقط، لا غير.
          </li>
          <li>
            <b>ما ينشره الشريك في صفحته</b> (اسم شركته، صوره، كاتالوجه) عموميّ بطبيعته.
          </li>
          <li>
            <b>المزوّدون التقنيون للمنصّة:</b> الاستضافة عند Vercel، القاعدة والملفّات عند Supabase (باريس، فرنسا)، والبريد عند Hostinger. يعالجون المعطيات لحسابنا فقط.
          </li>
        </ul>
      ),
    },
    {
      id: 'cookies',
      title: L('الكعكات (Cookies)', 'Les cookies'),
      tldr: L('ستّة كعكات باش الموقع يخدم، ولا وحدة للإشهار ولا للتتبّع.', 'Six cookies pour que le site fonctionne, aucun pour la publicité ni le suivi.'),
      body: (
        <>
          <p>{L('لا تستعمل المنصّة إلّا ستّ كعكات:', 'La plateforme n’utilise que six cookies :')}</p>
          <ul className="lg-cookies">
            {cookie('key', L('الجلسة', 'La session'), L('تُبقيك متّصلاً بحسابك بعد الدخول.', 'Elle vous garde connecté à votre compte après la connexion.'))}
            {cookie('blueprint', L('مشروعك', 'Votre projet'), L('تحفظ نوع مشروعك ومساحته بين التقدير والاختيارات.', 'Elle garde le type et la surface de votre projet entre l’estimation et vos choix.'), L('إلى أن تُنشئ حسابك', 'jusqu’à la création de votre compte'))}
            {cookie(
              'pricetag',
              L('اختياراتك', 'Vos choix'),
              L('تحفظ القطع التي تختارها قبل إنشاء حسابك.', 'Elle garde les articles choisis avant la création de votre compte.'),
              fr ? (
                <>
                  <bdi>30</bdi> jours
                </>
              ) : (
                <>
                  <bdi>30</bdi> يوماً
                </>
              ),
            )}
            {cookie('laptop', L('جهازك', 'Votre appareil'), L('تتذكّر جهازك بعد دخولك، لتسترجع منه كلمة السرّ إن نسيتها.', 'Elle reconnaît votre appareil après la connexion, pour y récupérer votre mot de passe en cas d’oubli.'))}
            {cookie(
              'flag',
              L('علامة صغيرة', 'Un petit repère'),
              L('لا تحمل أيّ معلومة عنك: تُعلم الصفحة فقط أنّ لك حساباً أو قطعاً مختارة، لتُظهر اسمك وسلّتك.', 'Sans aucune information sur vous : il indique seulement à la page que vous avez un compte ou des articles choisis, pour afficher votre nom et votre panier.'),
            )}
            {cookie(
              'handshake',
              L('الإحالة', 'Le parrainage'),
              L('لا تُوضع إلّا حين تفتح رابط إحالة من شريك: تحفظ رمزه، لنعرف حين تفتح شركتك من عرّفك بالمنصّة. لا تحمل أيّ معلومة عنك.', 'Posé seulement quand vous ouvrez le lien de parrainage d’un partenaire : il garde son code, pour savoir à l’ouverture de votre entreprise qui vous a fait connaître la plateforme. Aucune information sur vous.'),
              fr ? (
                <>
                  <bdi>60</bdi> jours
                </>
              ) : (
                <>
                  <bdi>60</bdi> يوماً
                </>
              ),
            )}
          </ul>
          {noAds(L('لا كعكات إشهار، ولا كعكات تتبّع: الزيارات تُحسب بلا كعكة.', 'Aucun cookie publicitaire, aucun cookie de suivi : les visites sont comptées sans cookie.'))}
        </>
      ),
    },
    {
      id: 'duree',
      title: L('إلى متى نحتفظ بها', 'Combien de temps nous les gardons'),
      tldr: L('ما دام حسابك ولا ملفّك حيّ، الفواتير قدّ ما يفرض القانون، وتفاصيل الزيارات ثلاثة شهور.', 'Tant que votre compte ou votre dossier est actif, les factures le temps imposé par la loi, et le détail des visites trois mois.'),
      body: (
        <>
          <p>{L('نحتفظ بمعطياتك ما دام حسابك مفتوحاً، أو ما دام ملفّك قيد الدراسة أو الإنجاز. أمّا الفواتير، فنحتفظ بها المدّة التي يفرضها القانون.', t.legal.keep)}</p>
          <p>
            {fr ? (
              <>
                Le détail des visites du site est effacé au bout de <bdi>{KEEP_DAYS}</bdi> jours. Il ne reste ensuite que des totaux, sans aucun nom.
              </>
            ) : (
              <>
                تفاصيل زيارات الموقع تُمحى بعد <bdi>{KEEP_DAYS}</bdi> يوماً. ولا يبقى بعدها إلّا مجموع الأعداد، بلا أيّ اسم.
              </>
            )}
          </p>
        </>
      ),
    },
    {
      id: 'protection',
      title: L('كيف نحميها', 'Comment nous les protégeons'),
      tldr: L('كلمات السرّ ما تتحفظش كيما هي، الوثائق في خزائن خاصّة، والاتّصال مشفّر.', 'Mots de passe jamais stockés en clair, documents dans des espaces privés, connexion chiffrée.'),
      body: (
        <ul>
          <li>{L('كلمات السرّ لا تُحفظ كما هي؛', 'les mots de passe ne sont pas stockés en clair ;')}</li>
          <li>{L('الوثائق والصور محفوظة في خزائن خاصّة، ولا تُفتح إلّا بعد التثبّت من حقّ من يطلبها؛', 'documents et photos sont gardés dans des espaces privés, ouverts seulement après vérification du droit d’accès ;')}</li>
          <li>{L('الاتّصال بالموقع مشفَّر.', 'la connexion au site est chiffrée.')}</li>
        </ul>
      ),
    },
    {
      id: 'droits',
      title: L('حقوقك', 'Vos droits'),
      tldr: L('تنجم تطّلع على معطياتك، تصلّحها، تعترض، ولا تطلب فسخ حسابك.', 'Vous pouvez consulter vos données, les rectifier, vous opposer à leur traitement ou demander la suppression de votre compte.'),
      body: (
        <>
          <p>
            {fr ? (
              <>
                Conformément à la loi organique n° <bdi>2004-63</bdi> relative à la protection des données personnelles, vous avez le droit de :
              </>
            ) : (
              <>
                وفق القانون الأساسي عدد <bdi>63</bdi> لسنة <bdi>2004</bdi> المتعلّق بحماية المعطيات الشخصية، يحقّ لك:
              </>
            )}
          </p>
          <ul>
            <li>{L('الاطّلاع على معطياتك؛', 'consulter vos données ;')}</li>
            <li>{L('إصلاحها؛', 'les rectifier ;')}</li>
            <li>{L('الاعتراض على معالجتها؛', 'vous opposer à leur traitement ;')}</li>
            <li>{L('طلب حذف حسابك.', 'demander la suppression de votre compte.')}</li>
          </ul>
          <p>
            {L(
              'إن فعّلت في متصفّحك «Global Privacy Control»، لا نسجّل زياراتك.',
              'Si vous activez « Global Privacy Control » dans votre navigateur, vos visites ne sont pas enregistrées.',
            )}
          </p>
          <p>{L('اكتب لنا من البريد الإلكتروني أو رقم الهاتف المسجّل في حسابك:', 'Écrivez-nous depuis l’e-mail ou le numéro de téléphone de votre compte :')}</p>
          <div className="lg-mail">
            <Ic3d name="mail" size={64} />
            <bdi dir="ltr">{COMPANY.email}</bdi>
            <CopyBtn value={COMPANY.email} label={L('انسخ الإيمايل', 'Copier l’e-mail')} />
            <a className="lg-btn lg-btn--y" href={mailSubject}>
              <span>{L('اكتب لنا', 'Nous écrire')}</span>
              <span className="lg-btn-ar" aria-hidden="true">
                <ArrowI />
              </span>
            </a>
          </div>
          <p>{L('نحذف حسابك ومعطياتك، باستثناء ما يفرض القانون الاحتفاظ به (الفواتير).', t.legal.deleteNote)}</p>
        </>
      ),
    },
    {
      id: 'modifications',
      title: L('تحيين هذه السياسة', 'Mise à jour de cette politique'),
      tldr: L('كان تبدّلت، يتبدّل تاريخ آخر تحديث.', 'Si elle change, la date de mise à jour change aussi.'),
      body: <p>{L('إن طرأ تغيير على هذه السياسة، يتغيّر تاريخ آخر تحديث المذكور أعلى الصفحة.', 'Si cette politique change, la date de dernière mise à jour indiquée en haut de la page change aussi.')}</p>,
    },
  ]

  const terms = { href: to('/conditions'), label: t.legal.termsTitle }
  return (
    <>
      <PublicHeader locale={locale} t={t} path="/confidentialite" overlay solid />
      <div className="ds ds-c-legal">
        <main id="main" className="lg">
          <LegalHero
            locale={locale}
            icon="shield"
            chip={t.legal.privacyTitle}
            title={L('معطياتك،', 'Vos données,')}
            gold={L('عندنا أمانة', 'entre de bonnes mains')}
            lead={L(
              'شنوّة نجمعو منك، علاش، شكون يشوفو، وكيفاش تنجم تطّلع على معطياتك، تصلّحها ولا تفسخها.',
              'Ce que nous collectons, pourquoi, qui le voit, et comment consulter, rectifier ou supprimer vos données.',
            )}
            updated={PRIVACY_UPDATED}
            other={terms}
          />
          <LegalShort
            locale={locale}
            items={[
              { icon: 'shield', title: L('ما نبيعوهاش', 'Jamais vendues'), body: L('معطياتك ما تتباعش، وما تستعملش في الإشهار.', 'Vos données ne sont ni vendues ni utilisées pour la publicité.') },
              { icon: 'key', title: L('ملفّك المالي مسكّر', 'Votre dossier financier reste fermé'), body: L('ما يشوفو كان اللي يلزمو باش يدرسو.', 'Seuls ceux qui l’étudient y ont accès.') },
              { icon: 'laptop', title: L('ستّة كعكات للخدمة', 'Six cookies utiles'), body: L('ولا وحدة للإشهار ولا للتتبّع.', 'Aucun pour la publicité ni le suivi.') },
              { icon: 'mail', title: L('معطياتك بيدك', 'Vos données en main'), body: L('تنجم تطّلع عليها، تصلّحها ولا تطلب فسخ حسابك.', 'Consultez-les, rectifiez-les ou demandez la suppression de votre compte.') },
            ]}
          />
          <LegalBody
            locale={locale}
            label={t.legal.privacyTitle}
            articles={articles}
            ask={{ title: L('سؤال على معطياتك؟', 'Une question sur vos données ?'), body: L('اكتبلنا من البريد ولا الرقم اللي في حسابك، ونجاوبوك.', 'Écrivez-nous depuis l’e-mail ou le numéro de votre compte, nous vous répondons.'), other: terms }}
          />
        </main>
        <LegalRuntime copied={L('تنسخ', 'Copié')} />
      </div>
    </>
  )
}
