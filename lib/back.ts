/**
 * «ديما ثمّ فلاش يرجّعني» — صاحب المشروع، 24/11/2026 (كلام منطوق):
 *   «نسهّلو في تجربة الأوتيليزاتور لو ماكسيموم، وديما نعطيوه لاكسي باش ينجّم يرجع للباج اللي قبلها …
 *   باج تعدّي الباج، وكي نحبّ نرجع فمّا فلاش يرجّعني … ديما نمشيو بالفينومان متاع أبليكاسيون ويب …
 *   نحبّو نقلبوها أبليكاسيون، ما نلقاوش مشكلة لا مع الآي أو أس ولا مع البلاي ستور ولا مع الآبل ستور».
 *
 * التطبيق المثبَّت يُفتح بلا شريط المتصفّح، والآيفون ما عندوش زرّ رجوع: الفلاش داخل الصفحة هو الطريق الوحيد.
 *
 * هذا الملفّ يحسب «وين يرجّعك الفلاش»، بلا متصفّح (يُختبر وحده):
 * - `backTarget`: من سجلّ الصفحات التي مرّ بها صاحبها، أيّ واحدة هي «اللي قبلها» بمنطق تطبيق —
 *   رسالة «تمّ الحفظ» ليست صفحة، صفحة رجعتَ إليها لا تُعدّ مرّتين، صفحات الدخول لا يُرجَع إليها بعد الدخول،
 *   والنموذج الذي أُرسل لا يُرجَع إليه.
 * - `parentOf`: من دخل مباشرة إلى صفحة (رابط في رسالة، أو أوّل فتح): الفلاش يطلّعه للصفحة الأمّ.
 */

const LOCALES = ['ar', 'fr'] as const

/**
 * ما يُضاف للعنوان ليقول «تمّ» أو «خطأ» بعد ضغطة: نفس الشاشة، لا شاشة جديدة.
 * `ok`/`err` من `withFlash`؛ `envoye` (طلب مهني أو إشهار)، `mail` (نتيجة إيميل)، و`unknown`/`noqty` (استيراد متري).
 */
export const FLASH_PARAMS = ['ok', 'err', 'envoye', 'mail', 'unknown', 'noqty'] as const
/** منها ما يقول «نجح»: النموذج الذي قبله انتهى */
const SUCCESS_PARAMS = ['ok', 'envoye', 'mail']

/** صفحات الدخول والتسجيل: بلا رأس، ولا يُرجَع إليها بعد الدخول («فضاءاتك» بعد الدخول، 08/12/2026: نفس الباب) */
export const AUTH_PATHS = ['/connexion', '/connexion/porte', '/connexion/espaces', '/citoyen/entrer', '/citoyen/entrer/code', '/citoyen/entrer/email', '/citoyen/inscription', '/citoyen/mot-de-passe', '/fournisseur/inscription', '/fournisseur/inscription/verifier', '/fournisseur/confirmer']
/** «ممنوع» و«حسابك تسكّر» (الإعدادات، 08/12/2026): لا يُرجَع إليها أبداً */
const NEVER_PATHS = ['/interdit', '/citoyen/au-revoir']
/** صفحات بلا رأس ولا هيكل: فلاشها يُرسم فوقها وحده (components/BackArrow.tsx، `BareBack`) */
export const BARE_PATHS = [...AUTH_PATHS, ...NEVER_PATHS]

/** نماذج تنتهي بصفحة أخرى: «مطلب جديد»، «مشروع جديد»، «كمّل ملفّك»، «عدّل البطاقة» … بعد نجاحها لا يُرجَع إليها */
const FORM_ENDINGS = ['nouveau', 'nouvelle', 'complement', 'modifier']

/**
 * مسارات ليست صفحات (مجلّد بلا صفحة): «/citoyen/demandes» مثلاً. الصعود إلى الأمّ يتخطّاها.
 * `*` = جزء متغيّر (رقم ملفّ، تاريخ). الاختبار يحرسها من مجلّد `app` نفسه.
 */
export const GAPS = [
  '/admin/chantiers/*/rapport',
  '/admin/chantiers/*/reception',
  '/admin/chantiers/*/taches',
  '/admin/commandes',
  '/admin/corbeille/projet',
  '/admin/metres',
  '/admin/packs/factures',
  // صفحة العون التجاري (11/12/2026): «agent» موش صفحة، أمّها «الشركاء المحتملون»
  '/admin/prospection/agent',
  '/admin/projets/*/budget/ahda',
  '/citoyen/demandes',
  '/citoyen/demandes/*/offre',
  '/fournisseur/abonnement/facture',
  // النماذج مفروزة (/modeles?s=… يمشي لـ/modeles/s/<الفرز>، 04/12/2026): «s» موش صفحة، أمّها النماذج
  '/modeles/s',
  // الباكات لجمهور (/packs?metier=… يمشي لـ/packs/m/<الجمهور>، المرحلة 2، 04/12/2026): «m» موش صفحة، أمّها الباكات
  '/packs/m',
  // نموذج المحاكي المخبّى (/simulateur?kind=… يمشي لـ/simulateur/k/<النوع>): «k» موش صفحة، أمّها المحاكي
  '/simulateur/k',
  // الفروز المخبّية (/architectes?specialite=… يمشي لـ/architectes/f/<الفرز>، السرعة 06/12/2026): «f» موش صفحة، أمّها الصفحة
  '/architectes/f',
  '/choix/f',
  '/commencer/f',
  '/partenaires/f',
  '/simulateur/r',
  // «بطاقة اللّبنة» (11/12/2026): صفحة التحقّق /carte-labina/v/<السرّ> — «v» موش صفحة، أمّها صفحة البطاقة
  '/carte-labina/v',
]

/**
 * صفحات أمّها ليست ما فوقها في العنوان. `*` = جزء واحد؛ الأسبق يغلب.
 * الطلبية والمتري يُفتحان من «الشراءات» و«المشاريع»؛ صفحات الدخول ورابط المتابعة أمّها الصفحة الأولى.
 */
const PARENTS: [pattern: string, parent: string][] = [
  ['/admin/commandes/*', '/admin/achats'],
  ['/admin/metres/*', '/admin/projets'],
  // «تحليل المصاريف» (09/12/2026): رئيس المشروع يشوفو وما يحلّش دفتر المصاريف — الفلاش يرجّع لـ«توّا»
  ['/admin/depenses/analyse', '/admin'],
  ['/citoyen/mot-de-passe', '/connexion'],
  // «حسابك تسكّر» (08/12/2026): الحساب تسكّر، فالفلاش يمشي للصفحة الأولى — موش لفضاءو اللي يرجّع للدخول
  ['/citoyen/au-revoir', ''],
  // «فضاءاتك» (08/12/2026): «رجوع للموقع» يرجّع للموقع، موش لصفحة الدخول (هو داخل أصلاً)
  ['/connexion/espaces', ''],
  // «ادخل» المخبّية (السرعة #4، 10/12/2026): تتحضّر تحت /connexion/porte والمتصفّح يقرا /connexion — نفس الأمّ، نفس الرسم
  ['/connexion/porte', ''],
  ['/citoyen/entrer', ''],
  ['/citoyen/inscription', ''],
  ['/fournisseur/inscription', ''],
  // تأكيد إيميل الشريك (24/11/2026): الرابط من الإيميل يرجّع لـ«تثبّت من إيميلك»، وهذي للتسجيل
  ['/fournisseur/confirmer', '/fournisseur/inscription/verifier'],
  // الفاتورة الأولية لطلب الباك: من 07/12/2026 تتحلّ من «الباك والفواتير» (/fournisseur/abonnement) — الأب العادي
  // الردّ على طلب (P4، 07/12/2026): يرجع لباب «طلبات الحرفاء» (/demandes)؛ المعماري والبنك يتحوّلو منها لـ/contacts
  ['/fournisseur/contacts/*', '/fournisseur/demandes'],
  ['/projet/*', ''],
]

const split = (path: string) => path.split('/').filter(Boolean)
const matches = (pattern: string, parts: string[]) => {
  const want = split(pattern)
  return want.length === parts.length && want.every((part, i) => part === '*' || part === parts[i])
}

/** «/fr/choix/x?a=1#b» ← «fr»؛ بلا لغة ← null */
export function localeOf(url: string): (typeof LOCALES)[number] | null {
  const first = split(url.split(/[?#]/)[0])[0]
  return (LOCALES as readonly string[]).includes(first) ? (first as (typeof LOCALES)[number]) : null
}

/** «/ar/choix/x?a=1#b» ← «/choix/x»: المسار بلا لغته ولا ما بعده */
export function pathOf(url: string): string {
  const parts = split(url.split(/[?#]/)[0])
  if ((LOCALES as readonly string[]).includes(parts[0])) parts.shift()
  return `/${parts.join('/')}`
}

/** نفس العنوان بلغة أخرى: «/ar/choix?c=1» + «fr» ← «/fr/choix?c=1» */
export function withLocale(url: string, locale: string): string {
  const cut = url.search(/[?#]/)
  const rest = cut < 0 ? '' : url.slice(cut)
  const path = pathOf(url)
  return `/${locale}${path === '/' ? '' : path}${rest}`
}

const queryNames = (url: string) =>
  (url.split('#')[0].split('?')[1] ?? '')
    .split('&')
    .filter(Boolean)
    .map((pair) => ({ pair, name: decodeURIComponent(pair.split('=')[0]) }))

/**
 * الشاشة: المسار بلا لغته، وما يحدّد محتواها من العنوان (صنف، خطوة، ترشيح) — بلا رسائل «تمّ / خطأ»
 * وبلا «#». «/ar/choix?categorie=peinture&ok=picked» و«/fr/choix?categorie=peinture» شاشة واحدة.
 */
export function screenOf(url: string): string {
  const kept = queryNames(url)
    .filter(({ name }) => !(FLASH_PARAMS as readonly string[]).includes(name))
    .map(({ pair }) => pair)
    .sort()
  return `${pathOf(url)}${kept.length ? `?${kept.join('&')}` : ''}`
}

const arrivedWithSuccess = (url: string) => queryNames(url).some(({ name }) => SUCCESS_PARAMS.includes(name))
const isForm = (path: string) => FORM_ENDINGS.includes(split(path).at(-1) ?? '')

/** صفحات بلا رأس (الدخول، التسجيل، «ممنوع») */
export function isBarePath(pathname: string): boolean {
  return BARE_PATHS.includes(pathOf(pathname))
}

/**
 * «الصفحة اللي قبلها» بمنطق تطبيق. `urls` سجلّ الصفحات (عنوان لكلّ مدخل في تاريخ المتصفّح)،
 * و`index` أين نحن فيه. يُرجع رقم المدخل الذي يُرجَع إليه، أو null إن لم يكن قبلنا شيء يُرجَع إليه.
 *
 * نبني «رزمة الشاشات» كما يفعل تطبيق:
 * - نفس الشاشة برسالة جديدة (حفظ، زيادة للمشروع) لا تُضاف: ضغطة واحدة على الفلاش تخرج منها.
 * - الوصول إلى شاشة سبقت = رجوع إليها: ما فُتح فوقها يسقط (قائمة ← ملفّ ← القائمة: القائمة مرّة واحدة).
 * - صفحات الدخول لا يُرجَع إليها بعد الدخول (`signedIn`)؛ قبله تبقى (رقمك ← الكود ← الفلاش يرجّعك لرقمك).
 * - نموذج نجح وانتقل إلى صفحة أخرى (مطلب بُعث): لا يُرجَع إلى النموذج.
 * - مدخل لا نعرف عنوانه: ما قبله لا يُوثق به، فيُنسى.
 */
export function backTarget(urls: readonly (string | null | undefined)[], index: number, signedIn: boolean): number | null {
  // «حسابك تسكّر»: ما قبلها فضاء تسكّر — الصفحة الأمّ (الأولى) دائماً
  const here = urls[index]
  if (here && pathOf(here) === '/citoyen/au-revoir') return null
  const stack = screenStack(urls, index, signedIn)
  return stack.length >= 2 ? stack[stack.length - 2].at : null
}

/**
 * «كي نحبّ نرجع … ما يرجّعنيش وين كنت» (05/12/2026): من مطلب ما تبعثش، «شوف المعماريين وخدمتهم» ← معماري
 * ← «اختارو». إن كانت الشاشة `path` (النموذج) تحت هذه في الرزمة، رقم مدخلها الأخير؛ وإلّا null.
 * نموذج بُعث سقط من الرزمة (`backTarget`)، فلا يُرجَع إليه.
 */
export function openBelow(urls: readonly (string | null | undefined)[], index: number, signedIn: boolean, path: string): number | null {
  const stack = screenStack(urls, index, signedIn)
  for (let i = stack.length - 2; i >= 0; i--) {
    const url = urls[stack[i].at]
    if (url && pathOf(url) === path) return stack[i].at
  }
  return null
}

/** نفس العنوان بلا رسائل «تمّ / خطأ» (وبلا «#»): ترتيب الباقي كما هو */
export function withoutFlash(url: string): string {
  const [page] = url.split('#')
  const [path] = page.split('?')
  const kept = queryNames(page)
    .filter(({ name }) => !(FLASH_PARAMS as readonly string[]).includes(name))
    .map(({ pair }) => pair)
  return kept.length ? `${path}?${kept.join('&')}` : path
}

/** رزمة الشاشات (`backTarget`): من الأقدم إلى الحالية، وكلّ واحدة برقم آخر مدخل لها */
function screenStack(urls: readonly (string | null | undefined)[], index: number, signedIn: boolean): { key: string; at: number; form: boolean }[] {
  const stack: { key: string; at: number; form: boolean }[] = []
  for (let i = 0; i <= index; i++) {
    const url = urls[i]
    if (!url) {
      stack.length = 0
      continue
    }
    const path = pathOf(url)
    if (i < index && (NEVER_PATHS.includes(path) || (signedIn && AUTH_PATHS.includes(path)))) continue
    const key = screenOf(url)
    const top = stack.at(-1)
    if (top?.form && top.key !== key && arrivedWithSuccess(url)) stack.pop()
    const seen = stack.findIndex((screen) => screen.key === key)
    if (seen >= 0) {
      stack.length = seen + 1
      stack[seen].at = i
    } else {
      stack.push({ key, at: i, form: isForm(path) })
    }
  }
  return stack
}

/**
 * الصفحة الأمّ — لمن دخل مباشرة ولا «قبلها» عنده: ملفّ ← قائمته، قائمة ← بيت الفضاء، بيت الفضاء وكلّ
 * صفحة عمومية ← الصفحة الأولى. الصفحة الأولى نفسها ← null (لا فلاش فيها: ما قبلها شيء).
 */
export function parentOf(pathname: string): string | null {
  const locale = localeOf(pathname) ?? 'ar'
  const parts = split(pathOf(pathname))
  if (parts.length === 0) return null
  const home = `/${locale}`
  const fixed = PARENTS.find(([pattern]) => matches(pattern, parts))
  if (fixed) return `${home}${fixed[1]}`
  do parts.pop()
  while (parts.length > 0 && GAPS.some((gap) => matches(gap, parts)))
  return parts.length > 0 ? `${home}/${parts.join('/')}` : home
}
