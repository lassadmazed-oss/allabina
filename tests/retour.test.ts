import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { AUTH_PATHS, BARE_PATHS, FLASH_PARAMS, GAPS, backTarget, isBarePath, localeOf, parentOf, pathOf, screenOf, withLocale } from '@/lib/back'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * وجهة صاحب المشروع، 24/11/2026 (كلام منطوق):
 *   «نسهّلو في تجربة الأوتيليزاتور لو ماكسيموم، وديما نعطيوه لاكسي باش ينجّم يرجع للباج اللي قبلها …
 *   باج تعدّي الباج، وكي نحبّ نرجع فمّا فلاش يرجّعني. ديما ثمّ فلاش يرجّعني … وزادة تجربة الشريك اللي
 *   يدخل نحبّوها سهلة برشا … ديما نمشيو بالفينومان متاع أبليكاسيون ويب … نحبّو نقلبوها أبليكاسيون،
 *   ما نلقاوش مشكلة لا مع الآي أو أس ولا مع البلاي ستور ولا مع الآبل ستور».
 */

const read = (file: string) => readFileSync(file, 'utf8')
/** الصفحة ومعاها الملفّ المشترك اللي ترسمو (./models-list، ./partenaires-view…: الصفحة المخبّية وتوأمها، 04/12/2026) */
const withShared = (file: string): string => {
  const source = readFileSync(file, 'utf8')
  const shared = [...source.matchAll(/from '((?:\.\.?\/)+[\w-]+-(?:view|list))'/g)].map((m) => readFileSync(join(dirname(file), `${m[1]}.tsx`), 'utf8'))
  return [source, ...shared].join('\n')
}

function pageFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? pageFiles(path) : name === 'page.tsx' ? [path] : []
  })
}

/** «app/[locale]/citoyen/(espace)/demandes/[id]/page.tsx» ← ['citoyen', 'demandes', '[id]'] */
const PAGES = pageFiles('app/[locale]').map((file) => {
  const parts = file
    .replace(/\\/g, '/')
    .replace(/^app\/\[locale\]\/?/, '')
    .replace(/\/?page\.tsx$/, '')
    .split('/')
    .filter((part) => part && !part.startsWith('('))
  return { file: file.replace(/\\/g, '/'), parts }
})
const isVar = (part: string) => part.startsWith('[')
/** مسار مثال للصفحة: «[id]» ← «x1» */
const sample = (parts: string[]) => `/${parts.map((part) => (isVar(part) ? 'x1' : part)).join('/')}`
const sameRoute = (route: string[], parts: string[]) => route.length === parts.length && route.every((part, i) => isVar(part) || part === parts[i])
const isPage = (path: string) => {
  const parts = path.split('/').filter(Boolean)
  return PAGES.some((page) => sameRoute(page.parts, parts))
}

describe('الشاشة: المسار وما يحدّد محتواها، بلا لغة ولا رسالة', () => {
  it('رسالة «تمّ / خطأ» واللغة و«#» لا تصنع شاشة جديدة', () => {
    expect(screenOf('/ar/choix?categorie=peinture&ok=picked#liste')).toBe('/choix?categorie=peinture')
    expect(screenOf('/fr/choix?categorie=peinture')).toBe('/choix?categorie=peinture')
    expect(screenOf('/ar/admin/sms?ok=saved')).toBe('/admin/sms')
    expect(screenOf('/ar/professionnels?envoye=1#recu')).toBe('/professionnels')
    expect(screenOf('/ar/admin/metres/x1?ok=metre_imported&unknown=3&noqty=2')).toBe('/admin/metres/x1')
    expect(screenOf('/ar')).toBe('/')
    expect(screenOf('/ar/')).toBe('/')
  })

  it('الصنف والخطوة والترشيح تصنع شاشة، ولا يهمّ ترتيبها في العنوان', () => {
    expect(screenOf('/ar/choix?categorie=peinture')).not.toBe(screenOf('/ar/choix'))
    expect(screenOf('/ar/choix?tri=prix&categorie=peinture')).toBe(screenOf('/ar/choix?categorie=peinture&tri=prix'))
    expect(screenOf('/ar/commencer?etape=2')).not.toBe(screenOf('/ar/commencer?etape=3'))
  })

  it('كلّ ما تضيفه العمليات كرسالة معدود: ok و err من withFlash، وما كُتب باليد', () => {
    expect(read('lib/form.ts')).toContain("kind: 'ok' | 'err'")
    for (const name of ['ok', 'err', 'envoye', 'mail', 'unknown', 'noqty']) expect(FLASH_PARAMS).toContain(name)
    // من يكتب رسالة باليد في عملية يكتبها بأحد هذه الأسماء
    expect(read('lib/actions/pros.ts')).toContain('?envoye=1')
    expect(read('lib/actions/ads.ts')).toContain('?envoye=1')
    expect(read('lib/actions/emails.ts')).toContain('?mail=')
  })

  it('اللغة والمسار يُقرآن من العنوان، والعنوان يُعاد بلغة أخرى', () => {
    expect(localeOf('/fr/choix?c=1')).toBe('fr')
    expect(localeOf('/choix')).toBeNull()
    expect(pathOf('/ar/choix/x1?c=1#a')).toBe('/choix/x1')
    expect(pathOf('/ar')).toBe('/')
    expect(withLocale('/ar/choix?categorie=peinture', 'fr')).toBe('/fr/choix?categorie=peinture')
    expect(withLocale('/ar', 'fr')).toBe('/fr')
  })
})

describe('«الصفحة اللي قبلها» بمنطق تطبيق', () => {
  it('باج تعدّي الباج: الفلاش يرجّع للّي قبلها، واحدة واحدة', () => {
    const urls = ['/ar', '/ar/modeles', '/ar/modeles/villa-150']
    expect(backTarget(urls, 2, false)).toBe(1)
    expect(backTarget(urls, 1, false)).toBe(0)
    expect(backTarget(urls, 0, false)).toBeNull()
  })

  it('حفظ في نفس الصفحة مرّة أو عشرة: ضغطة واحدة تخرج منها', () => {
    const urls = ['/ar/fournisseur/articles', '/ar/fournisseur/articles/x1', '/ar/fournisseur/articles/x1?ok=saved', '/ar/fournisseur/articles/x1?err=name_required', '/ar/fournisseur/articles/x1?ok=saved']
    expect(backTarget(urls, 4, true)).toBe(0)
    expect(backTarget(urls, 2, true)).toBe(0)
  })

  it('«زيد لمشروعي» ثلاث مرّات في الكاتالوج: الفلاش يرجّع لما قبل الكاتالوج، لا لنفس القائمة', () => {
    const urls = ['/ar/commencer', '/ar/choix?categorie=peinture', '/ar/choix?categorie=peinture&ok=picked', '/ar/choix?categorie=peinture&ok=picked', '/ar/choix?categorie=peinture&ok=picked']
    expect(backTarget(urls, 4, false)).toBe(0)
  })

  it('قائمة ← ملفّ ← القائمة من جديد: القائمة مرّة واحدة، والفلاش لا يدور بينهما', () => {
    const urls = ['/ar/admin', '/ar/admin/demandes', '/ar/admin/demandes/x1', '/ar/admin/demandes?ok=saved']
    expect(backTarget(urls, 3, true)).toBe(0)
    // بابان في الشريط السفلي، رايح جاي: كلّ ضغطة تقصّر الطريق
    const tabs = ['/ar/fournisseur', '/ar/fournisseur/articles', '/ar/fournisseur/demandes', '/ar/fournisseur/articles', '/ar/fournisseur/demandes']
    expect(backTarget(tabs, 4, true)).toBe(3)
    expect(backTarget(tabs, 3, true)).toBe(0)
  })

  it('الشريك دخل: الفلاش لا يرجّعه لصفحة الدخول', () => {
    const urls = ['/ar', '/ar/connexion', '/ar/fournisseur', '/ar/fournisseur/articles']
    expect(backTarget(urls, 3, true)).toBe(2)
    expect(backTarget(urls, 2, true)).toBe(0)
  })

  it('قبل الدخول صفحاته تبقى: من الكود يرجع لرقمه، ومن «نسيت كلمة السرّ» لصفحة الدخول', () => {
    expect(backTarget(['/ar', '/ar/citoyen/entrer', '/ar/citoyen/entrer/code'], 2, false)).toBe(1)
    expect(backTarget(['/ar', '/ar/connexion', '/ar/citoyen/mot-de-passe'], 2, false)).toBe(1)
    expect(backTarget(['/ar/packs', '/ar/fournisseur/inscription', '/ar/confidentialite'], 2, false)).toBe(1)
  })

  it('اختار، دخل برقمه، رجع للكاتالوج: شاشة واحدة، وما قبلها هو ما قبل الكاتالوج', () => {
    const urls = ['/ar/commencer', '/ar/choix?categorie=peinture', '/ar/citoyen/entrer?next=%2Far%2Fchoix', '/ar/citoyen/entrer/code', '/ar/choix?categorie=peinture&ok=welcome_choices']
    expect(backTarget(urls, 4, true)).toBe(0)
  })

  it('مطلب بُعث: لا رجوع إلى النموذج؛ ومن خرج من النموذج بلا إرسال يرجع إليه', () => {
    const sent = ['/ar/citoyen', '/ar/citoyen/demandes/nouvelle?travaux=construction', '/ar/citoyen/demandes/x1?ok=request_deposited']
    expect(backTarget(sent, 2, true)).toBe(0)
    const left = ['/ar/citoyen', '/ar/citoyen/demandes/nouvelle', '/ar/architectes']
    expect(backTarget(left, 2, true)).toBe(1)
    const failed = ['/ar/admin/projets', '/ar/admin/projets/nouveau', '/ar/admin/projets?err=not_found']
    expect(backTarget(failed, 2, true)).toBeNull()
  })

  it('«ممنوع» لا يُرجَع إليها، واللغة لا تصنع شاشة ثانية', () => {
    expect(backTarget(['/ar/citoyen', '/ar/interdit', '/ar/citoyen/profil'], 2, true)).toBe(0)
    expect(backTarget(['/ar/modeles', '/fr/modeles'], 1, false)).toBeNull()
    expect(backTarget(['/ar', '/ar/modeles', '/fr/modeles'], 2, false)).toBe(0)
  })

  it('مدخل لا نعرف عنوانه: ما قبله يُنسى، ولا تخمين', () => {
    expect(backTarget(['/ar', null, '/ar/modeles', '/ar/modeles/x1'], 3, false)).toBe(2)
    expect(backTarget(['/ar', undefined, '/ar/modeles'], 2, false)).toBeNull()
    expect(backTarget([], 0, false)).toBeNull()
  })

  it('كلّ ضغطة تقصّر الطريق: من أيّ سجلّ، الفلاش يوصل للبداية ولا يدور', () => {
    const urls = ['/ar', '/ar/commencer', '/ar/simulateur?surface=120', '/ar/choix', '/ar/choix?categorie=peinture', '/ar/choix/x1', '/ar/choix?categorie=peinture&ok=picked', '/ar/projet', '/ar/choix', '/ar/projet']
    let index = urls.length - 1
    const seen: number[] = []
    for (let step = 0; step < urls.length; step++) {
      const target = backTarget(urls, index, false)
      if (target === null) break
      expect(target).toBeLessThan(index)
      seen.push(target)
      index = target
    }
    expect(index).toBe(0)
    expect(new Set(seen).size).toBe(seen.length)
  })
})

describe('الصفحة الأمّ — لمن دخل مباشرة', () => {
  it('الصفحة الأولى بلا فلاش؛ كلّ صفحة غيرها لها أمّ', () => {
    expect(parentOf('/ar')).toBeNull()
    expect(parentOf('/fr')).toBeNull()
    expect(parentOf('/fr/')).toBeNull()
    for (const page of PAGES) {
      if (page.parts.length === 0) continue
      for (const locale of ['ar', 'fr']) expect(parentOf(`/${locale}${sample(page.parts)}`), page.file).not.toBeNull()
    }
  })

  it('ملفّ ← قائمته، قائمة ← بيت الفضاء، بيت الفضاء والصفحات العمومية ← الصفحة الأولى', () => {
    expect(parentOf('/ar/fournisseur/articles/x1')).toBe('/ar/fournisseur/articles')
    expect(parentOf('/ar/fournisseur/articles')).toBe('/ar/fournisseur')
    expect(parentOf('/ar/fournisseur')).toBe('/ar')
    expect(parentOf('/fr/modeles/villa-150')).toBe('/fr/modeles')
    expect(parentOf('/ar/choix/x1/devis')).toBe('/ar/choix/x1')
    expect(parentOf('/ar/packs')).toBe('/ar')
  })

  it('المجلّدات التي ليست صفحات تُتخطّى، والطلبية والمتري يطلعان لقائمتيهما', () => {
    expect(parentOf('/ar/citoyen/demandes/x1')).toBe('/ar/citoyen')
    expect(parentOf('/ar/citoyen/demandes/x1/offre/x2')).toBe('/ar/citoyen/demandes/x1')
    expect(parentOf('/ar/admin/chantiers/x1/rapport/2026-11-24')).toBe('/ar/admin/chantiers/x1')
    expect(parentOf('/ar/fournisseur/abonnement/facture/x1')).toBe('/ar/fournisseur/abonnement')
    expect(parentOf('/ar/admin/packs/factures/x1')).toBe('/ar/admin/packs')
    expect(parentOf('/ar/admin/commandes/x1')).toBe('/ar/admin/achats')
    expect(parentOf('/ar/admin/commandes/x1/imprimer')).toBe('/ar/admin/commandes/x1')
    expect(parentOf('/ar/admin/metres/x1')).toBe('/ar/admin/projets')
  })

  it('صفحات الدخول ورابط المتابعة: الأمّ صفحة يراها الزائر، لا فضاء مغلق', () => {
    expect(parentOf('/ar/connexion')).toBe('/ar')
    expect(parentOf('/ar/citoyen/entrer')).toBe('/ar')
    expect(parentOf('/ar/citoyen/entrer/code')).toBe('/ar/citoyen/entrer')
    expect(parentOf('/ar/citoyen/inscription')).toBe('/ar')
    expect(parentOf('/ar/citoyen/mot-de-passe')).toBe('/ar/connexion')
    expect(parentOf('/ar/fournisseur/inscription')).toBe('/ar')
    expect(parentOf('/ar/projet/abc123')).toBe('/ar')
  })

  it('حارس من مجلّد الصفحات نفسه: أمّ كلّ صفحة صفحة موجودة', () => {
    for (const page of PAGES) {
      if (page.parts.length === 0) continue
      const parent = parentOf(`/ar${sample(page.parts)}`) as string
      expect(parent.startsWith('/ar'), page.file).toBe(true)
      expect(isPage(parent.slice(3)), `${page.file} ← ${parent}`).toBe(true)
    }
  })

  it('حارس: قائمة «المجلّدات التي ليست صفحات» هي ما في مجلّد الصفحات بالضبط', () => {
    const gaps = new Set<string>()
    for (const page of PAGES) {
      for (let depth = 1; depth < page.parts.length; depth++) {
        const prefix = page.parts.slice(0, depth)
        if (!PAGES.some((other) => sameRoute(other.parts, prefix) && other.parts.every((part, i) => isVar(part) === isVar(prefix[i])))) gaps.add(`/${prefix.map((part) => (isVar(part) ? '*' : part)).join('/')}`)
      }
    }
    expect([...gaps].sort()).toEqual([...GAPS].sort())
  })
})

describe('الفلاش في كلّ صفحة', () => {
  const SHELL = read('components/Shell.tsx')
  const HEADER = read('components/PublicHeader.tsx')
  const LAYOUT = read('app/[locale]/layout.tsx')
  const ARROW = read('components/BackArrow.tsx')
  const TRAIL = read('lib/nav-trail.ts')
  const count = (source: string, piece: string) => source.split(piece).length - 1

  it('الفضاءات الثلاثة تمرّ بهيكل واحد، وفيه الفلاش: في رأس الهاتف وفوق الصفحة على الحاسوب', () => {
    // V4 (07/12/2026): the client and partner spaces move to one frame (components/espaces/SpaceFrame.tsx)
    // order F (owner's go, 07/12): the client space joins the frame too; `lean` hides the arrow on a door's own page only
    // owner, 08/12/2026 («a completely different design for the espace client»): the client has its own frame
    // (components/espaces/client/ClientFrame.tsx), with the same arrow under a page of the hub
    expect(read('app/[locale]/fournisseur/(portal)/layout.tsx')).toContain('<SpaceFrame')
    expect(read('app/[locale]/fournisseur/(portal)/layout.tsx')).toMatch(/\n\s+lean\r?\n/)
    expect(read('app/[locale]/citoyen/(espace)/layout.tsx')).toContain('<ClientFrame')
    expect(read('components/espaces/client/ClientFrame.tsx')).toContain('<FrameBack label={t.common.back} homes={pages.map((p) => p.href)} className="cx-round" />')
    expect(read('components/espaces/SpaceFrame.tsx')).toContain('<BackArrow label={t.common.back} signedIn className="es-round" />')
    expect(read('components/espaces/SpaceFrame.tsx')).toContain('<FrameBack label={t.common.back} homes={doors.map((d) => d.href)} className="es-round" />')
    const frameBack = read('components/espaces/FrameBack.tsx')
    expect(frameBack).toContain("if (homes.some((h) => h.split(/[?#]/)[0] === path)) return null")
    expect(frameBack).toContain('<BackArrow label={label} signedIn className={className} />')
    // V4 (07/12/2026): the admin has its own frame, with the same arrow in the phone's top bar and above the page on a desktop
    expect(read('app/[locale]/admin/layout.tsx')).toContain('<AdminShell')
    expect(read('components/admin/AdminShell.tsx')).toContain('<BackArrow label={v.back} signedIn className="ak-top-btn" />')
    expect(read('components/admin/AdminNav.tsx')).toContain('<BackArrow label={back} signedIn className="ak-path-back" />')
    expect(count(SHELL, '<BackArrow')).toBe(2)
    expect(SHELL).toContain('<BackArrow label={t.common.back} signedIn className=')
    expect(SHELL).toContain('<BackArrow label={t.common.back} signedIn text className=')
    // على الحاسوب يُخفى من الغلاف لا من الرابط: `inline-flex` يغلب `hidden` (tests/app-shell.test.ts)
    expect(SHELL).toContain('<div className="no-print mb-3 hidden lg:block">')
  })

  it('الصفحات العمومية: في رأس الهاتف ورأس الحاسوب، ويعرف إن كان صاحبها داخلاً', () => {
    // الحساب يتعرف في الخادم ولّا في المتصفّح (الصفحات المخبّية، 04/12/2026): HeaderBack
    // رأس التصميم (06/12/2026) واحد لكلّ الشاشات: فلاش واحد قبل العلامة، برّا الروابط اللي تتخبّى تحت 1100px
    expect(count(HEADER, '<HeaderBack ')).toBe(1)
    const nav = HEADER.slice(HEADER.indexOf('<div className="nav">'), HEADER.indexOf('<Link className="brand"'))
    expect(nav).toContain('<HeaderBack initial={initial} label={t.common.back} className="nav-back" />')
    const css = read('styles/ds-extra.css')
    expect(css).toMatch(/:where\(\.ds\) \.nav-back \{\s+display: grid;/)
    expect(css).not.toMatch(/\.nav-back[^{]*\{[^}]*display: none/)
    expect(read('components/HeaderAccount.tsx')).toContain('<BackArrow label={label} signedIn={!!account?.user} className={className} />')
  })

  it('كلّ صفحة: إمّا في فضاء، إمّا برأس الموقع، إمّا من صفحات الدخول التي فلاشها من التخطيط', () => {
    const bare: string[] = []
    for (const page of PAGES) {
      const path = `/${page.parts.join('/')}`
      // العناوين المكسورة: الصفحة ترمي notFound() برك، و«ما لقيناهاش» فيها فلاشها (الاختبار اللي بعدو)
      if (page.file.endsWith('/[...introuvable]/page.tsx')) continue
      // صفحة تحوّل برك وما تعرض شي (/commencer/maison، صاحب المشروع 08/12/2026): ما فيها حتّى شاشة يرجع منها
      const own = read(page.file)
      if (own.includes('redirect(') && !/return\s*[(<]/.test(own)) continue
      // «المنزل الاقتصادي السريع» (13/12/2026): تجربة وحدها بالرابط برك، شريطها فوق وفيه «رجوع» متاعها
      if (page.file.includes('/maison-eco/')) {
        expect(read('components/maison-eco/ui/MaisonEco.tsx')).toContain('className="me-back" onClick={onBack}')
        expect(isBarePath(`/ar${path}`), page.file).toBe(false)
        continue
      }
      const inSpace = page.file.includes('/admin/') || page.file.includes('/tache/') || page.file.includes('/(espace)/') || page.file.includes('/(portal)/')
      // الرأس في الملفّ المشترك كي يكون (./models-list، ./partenaires-view…، 04/12/2026)
      if (inSpace || withShared(page.file).includes('PublicHeader')) {
        expect(isBarePath(`/ar${path}`), page.file).toBe(false)
        continue
      }
      bare.push(path)
    }
    expect(bare.sort()).toEqual([...BARE_PATHS].sort())
    for (const path of AUTH_PATHS) expect(BARE_PATHS).toContain(path)
    expect(LAYOUT).toContain('<BareBack label={getDict(locale).common.back} />')
    expect(ARROW).toContain('if (!isBarePath(pathname)) return null')
  })

  it('«ما لقيناهاش» (25/11/2026): بالعربي، بفلاشها، ولكلّ صفحة ما تتلقاش', () => {
    const CATCH = read('app/[locale]/[...introuvable]/page.tsx')
    expect(CATCH).toContain('notFound()')
    expect(CATCH).not.toContain('PublicHeader')
    // V4: الشاشة الجديدة (components/ds/v4/NotFoundV4.tsx)
    const VIEW = read('components/ds/v4/NotFoundV4.tsx')
    expect(read('app/[locale]/not-found.tsx')).toContain('<NotFoundV4View ')
    expect(VIEW).toContain('<BackArrow label={x.back} signedIn={signedIn}')
    // زرّ «رجوع» ثاني ممنوع: الفلاش برك
    expect(VIEW).not.toContain('common.back}</')
    expect(ar.auth.notFoundTitle).toBe('الصفحة هذي ما لقيناهاش')
    expect(fr.auth.notFoundTitle).toBe('Page introuvable')
    // الصفحة الأمّ متاع الرابط المكسور اللي في تصويرتو: الحضيرة (rapport مجلّد بلا صفحة)
    expect(parentOf('/ar/admin/chantiers/x1/rapport/abc')).toBe('/ar/admin/chantiers/x1')
  })

  it('الكلمة والسهم: «رجوع» باللغتين، وسهم يُقلب في العربية', () => {
    expect(ar.common.back).toBe('رجوع')
    expect(fr.common.back).toBe('Retour')
    expect(read('components/Icon.tsx')).toContain("back: ['M19 12H5', 'M11 6l-6 6 6 6'],")
    expect(ARROW).toContain('<Icon name="back" className="size-6 rtl:-scale-x-100" />')
    expect(ARROW).toContain('aria-label={text ? undefined : label}')
  })

  it('رابط حقيقي للصفحة الأمّ (يشتغل بلا سكريبت)، يرجع في التاريخ إن عرف، ولا يبقى ميّتاً', () => {
    expect(ARROW).toContain('<Link href={up} replace prefetch={false} onClick={back} data-back')
    expect(ARROW).toContain('window.history.go(-steps)')
    // لا «قبلها»: الأمّ تأخذ مكان الصفحة (replace)، فلا يدور الفلاش بين الاثنتين
    // (والثالثة: تبويب فتحتو صفحة منّا والمتصفّح ما خلّاش يتسكّر — tests/retour-archi.test.ts)
    expect(count(ARROW, 'router.replace(up)')).toBe(3)
    expect(ARROW).toContain('if (!leaving && window.location.href === from) router.replace(up)')
    // ضغطتان متتاليتان: رجوع واحد، لا صفحتان
    expect(ARROW).toContain('if (traversing) return')
    // بدّل اللغة في الطريق: لا يرجع للّغة القديمة
    expect(ARROW).toContain('router.replace(withLocale(url, locale))')
    // الصفحة الأولى بلا فلاش
    expect(ARROW).toContain('if (!parent) return null')
  })

  it('سجلّ الصفحات يُركَّب مع أوّل تحميل، في التبويب وحده، ولا يحمل إلّا عناوين', () => {
    expect(ARROW).toContain('\ninstallTrail()\n')
    expect(TRAIL).toContain('window.sessionStorage')
    expect(TRAIL).not.toContain('localStorage')
    expect(TRAIL).not.toContain('document.cookie')
    expect(TRAIL).not.toContain('fetch(')
    // ما لا نعرفه بيقين ← null، والفلاش يطلع للأمّ
    expect(TRAIL).toContain('if (stampOf(window.history.state, t.gen) !== t.cur) return null')
  })

  it('«ما يعطينيش من أوّل الصفحة» (26/11/2026): الرجوع والتقدّم يفتحو الصفحة من فوق، فوراً', () => {
    // المتصفّح ما يرجّعش للبلاصة القديمة، ونحن نطلعو فوق — حتّى لصفحة رجعت من ذاكرته كاملة
    expect(TRAIL).toContain("window.history.scrollRestoration = 'manual'")
    expect(TRAIL).toContain("window.addEventListener('popstate', toTop)")
    expect(TRAIL).toContain('if (event.persisted) toTop()')
    // الموقع يتزلّق بشويّة (scroll-behavior: smooth): هنا لا
    expect(TRAIL).toContain("behavior: 'instant'")
    // يتركّب قبل السجلّ، فلو تعطّل السجلّ يبقى يخدم
    expect(TRAIL).toContain('\n  startAtTop()\n  try {')
  })
})
