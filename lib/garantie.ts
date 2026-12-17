/**
 * «شنوّة نضمنو؟» — Saif 17/12/2026: «نحن راهو اونتربريز دو باتيمون، نعملوا ليكزيكيسيون، ما نجموش نضمنوا لي شوا نتاع
 * العباد ولا لي شوا نتاع الشركاء… احنا نضمنوا لي غرو زيفر، لا ستابيليتي نتاع البنية… او صارت مشكلة نتاع كونستريكسيون،
 * نحنا نصلحوها ناخذوها اون شارج… نحبوه واضح ومفهوم». صادق على النصّ هذا («باهي كيما هو»).
 *
 * الجملة القصيرة (`short`) تتكتب في كلّ بلاصة كانت تقول «ضمان عشر سنين» من غير تفصيل، والشرح (`title`، `lede`،
 * `lines`) في «كيف تشتغل» (#garantie)، في صفحة الدار الاقتصادية، وأوّل سؤال في «الأسئلة المتكرّرة».
 */
export type GuaranteeKind = 'ours' | 'partner' | 'not'

type Both = { ar: string; fr: string }

export const GUARANTEE: {
  short: Both
  title: Both
  lede: Both
  lines: { kind: GuaranteeKind; title: Both; body: Both }[]
} = {
  short: { ar: 'ضمان عشر سنين على الهيكل (الغروزوفر)', fr: 'Garantie de dix ans sur le gros œuvre' },
  title: { ar: 'شنوّة نضمنو؟', fr: 'Que garantissons-nous ?' },
  lede: {
    ar: 'اللّبنة مقاولة بناء: نضمنو الخدمة اللي نعملوها بيدينا. هكّا تعرف من الأوّل شكون يضمن شنوّة.',
    fr: 'Al Labina est une entreprise de bâtiment : nous garantissons le travail que nous exécutons nous-mêmes. Vous savez dès le départ qui garantit quoi.',
  },
  lines: [
    {
      kind: 'ours',
      title: { ar: 'علينا، عشر سنين', fr: 'Chez nous, dix ans' },
      body: {
        ar: 'الهيكل وثبات الدار (الغروزوفر): الأساسات، العرص، الصبّة بالبوتريل والأنتروفو، والحيوط. وكان يظهر عيب في البناء اللي عملناه، نصلحوه على حسابنا.',
        fr: 'La structure et la stabilité de la maison (le gros œuvre) : fondations, poteaux, plancher en poutrelles et entrevous, et murs. Si un défaut de construction apparaît dans notre travail, nous le réparons à nos frais.',
      },
    },
    {
      kind: 'partner',
      title: { ar: 'على الشريك', fr: 'Chez le partenaire' },
      body: {
        ar: 'التشطيبات والمعدّات اللي تختارها من شركاء اللّبنة (الجليز، الألمنيوم، السانيتير…): ضمانها عند الشريك اللي باعها ولّا ركّبها، بالفاتورة متاعو.',
        fr: 'Les finitions et équipements choisis chez les partenaires Al Labina (carrelage, aluminium, sanitaire…) : leur garantie est celle du partenaire qui les a vendus ou posés, sur sa facture.',
      },
    },
    {
      kind: 'not',
      title: { ar: 'موش علينا', fr: 'Hors de notre garantie' },
      body: {
        ar: 'الحوايج اللي تجيبها إنت ولّا يركّبها صنايعي من عندك، والتبديلات اللي تتعمل في الدار بعد التسليم.',
        fr: 'Ce que vous apportez vous-même ou faites poser par votre propre artisan, et les modifications faites dans la maison après la réception.',
      },
    },
  ],
}
