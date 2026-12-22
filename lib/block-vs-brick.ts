/**
 * «بلوك ولّا ياجور؟» (سيف 22/12/2026: «شوف بلوك راهو أقوى برشا من الياجور … فالوريزي طريقة البني بالبلوك من المنطلق هذاك»).
 * نفس الكلام في /methodes وفي /methodes/bloc وفي صفحة الدار، من بلاصة وحدة.
 *
 * كلّ سطر يتثبّت: الياجور 12 (30×20×15) يتباع في تونس لحيوط ما تهزّش، وقرابة 15 في المتر المربّع بالملاط؛ البلوك 20×20×50
 * حامل، و10 في المتر المربّع. العرسة تتصبّ بين حيطين بلوحتين برك، والغاين يتعدّى في ثقب البلوك (تصاور الموقع).
 * رقم المقاومة (MPa) موش مكتوب حتّى تجي الـ fiche technique متاع البلوك متاعنا. والعزل ما نقولوش عليه حاجة: الياجور يعزل خير.
 */
type T2 = { ar: string; fr: string }

export const BLOCK_LINE: { a: T2; b: T2 } = {
  a: { ar: 'الياجور يسكّر الحيط،', fr: 'La brique remplit le mur,' },
  b: { ar: 'البلوك يهزّ الدار', fr: 'le bloc porte la maison' },
}

export type VsRow = { icon: string; k: T2; brick: T2; block: T2 }

export const VS_ROWS: VsRow[] = [
  {
    icon: 'wall',
    k: { ar: 'دورو في الدار', fr: 'Son rôle dans la maison' },
    brick: { ar: 'يسكّر بين العرص. الهيكل وحدو هو اللي يهزّ.', fr: 'Elle remplit entre les poteaux. L’ossature porte seule.' },
    block: { ar: 'حيط حامل: يهزّ الصبّة مع العرص.', fr: 'Mur porteur : il porte la dalle avec les poteaux.' },
  },
  {
    icon: 'bricks',
    k: { ar: 'في المتر المربّع', fr: 'Au mètre carré' },
    brick: { ar: 'قرابة 15 ياجورة', fr: 'Environ 15 briques' },
    block: { ar: '10 بلوكات: الحيط يطلع أسرع', fr: '10 blocs : le mur monte plus vite' },
  },
  {
    icon: 'hardhat',
    k: { ar: 'العرص', fr: 'Les poteaux' },
    brick: { ar: 'كوفراج من الجهات الكلّ', fr: 'Un coffrage sur tous les côtés' },
    block: { ar: 'البلوك شادد جهتين: لوحتين برك', fr: 'Le bloc tient deux côtés : deux planches suffisent' },
  },
  {
    icon: 'bulb',
    k: { ar: 'الضوء', fr: 'L’électricité' },
    brick: { ar: 'نقشة طويلة في الحيط لكلّ غاين', fr: 'Une longue saignée dans le mur pour chaque gaine' },
    block: { ar: 'الغاين يتعدّى في ثقب البلوك', fr: 'La gaine passe dans le creux du bloc' },
  },
]

/** أربع كارطات «علاش البلوك؟» في صفحة الدار */
export const WHY_BLOCK: { icon: string; t: T2; p: T2 }[] = [
  {
    icon: 'wall',
    t: { ar: 'يهزّ الدار', fr: 'Il porte la maison' },
    p: { ar: 'حيوط حاملة تهزّ الصبّة مع العرص، موش كان تسكّر.', fr: 'Des murs porteurs, qui portent la dalle avec les poteaux.' },
  },
  {
    icon: 'stopwatch',
    t: { ar: 'يطلع أسرع', fr: 'Il monte plus vite' },
    p: { ar: '10 بلوكات في المتر المربّع، في بلاصة قرابة 15 ياجورة.', fr: '10 blocs au mètre carré, au lieu d’environ 15 briques.' },
  },
  {
    icon: 'hardhat',
    t: { ar: 'كوفراج أقلّ', fr: 'Moins de coffrage' },
    p: { ar: 'البلوك شادد العرسة من جهتين، والسقف يجي حاضر ويتركّب.', fr: 'Le bloc tient le poteau sur deux côtés, et le plancher arrive prêt à poser.' },
  },
  {
    icon: 'bulb',
    t: { ar: 'تكسير أقلّ', fr: 'Moins de saignées' },
    p: { ar: 'غاين الضوء يتعدّى في ثقب البلوك، ويخرج في بلاصة الكيسون.', fr: 'Les gaines passent dans le creux du bloc et sortent aux boîtiers.' },
  },
]
