import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { MARKER, patchReactDomSource, reactDomClientFiles } from '../scripts/patch-react-hydration.mjs'

/**
 * غلطة React #418 على التليفون (04/12/2026، «باهي كمّل»): كي يكون الحريف داخل لحسابو، مرّات React يلقى
 * عنصر (كيما div.home-over) فيه مكوّن سرفر يستنّى، يعاود يبدا فيه، أما مؤشّر الـ hydration يكون فات لولدو،
 * فيطيّح الغلطة ويعاود يبني الصفحة الكلّ في التليفون (ثقيلة). React صلّحها في 19.3 (#35494)، أما Next 15.5
 * جايب معاه React 19.2 متاعو. scripts/patch-react-hydration.mjs يحطّ نفس الإصلاح الرسمي قبل كلّ build.
 */

// شكل الكود في react-dom 19.2 (production) كيما هو، مقصوص.
const V192 = [
  'function popToNextHostParent(fiber) {',
  '  for (hydrationParentFiber = fiber.return; hydrationParentFiber; )',
  '    switch (hydrationParentFiber.tag) {',
  '      case 5:',
  '      case 31:',
  '      case 13:',
  '        rootOrSingletonContext = !1;',
  '        return;',
  '      case 27:',
  '      case 3:',
  '        rootOrSingletonContext = !0;',
  '        return;',
  '      default:',
  '        hydrationParentFiber = hydrationParentFiber.return;',
  '    }',
  '}',
  'function popHydrationState(fiber) {',
  '  if (fiber !== hydrationParentFiber) return !1;',
  '  return !0;',
  '}',
  'function replaySuspendedUnitOfWork(unitOfWork) {',
  '  var next = unitOfWork, current = next.alternate;',
  '  switch (next.tag) {',
  '    case 0:',
  '      break;',
  '    case 5:',
  '      resetHooksOnUnwind(next);',
  '    default:',
  '      unwindInterruptedWork(current, next);',
  '  }',
  '}',
].join('\n')

// شكل الكود في react-dom 19.3.1 الرسمي (الإصلاح مكتوب في الـ switch نفسها).
const V193 = [
  '    case 5:',
  '      resetHooksOnUnwind(next);',
  '      var fiber = next;',
  '      fiber === hydrationParentFiber &&',
  '        (isHydrating',
  '          ? (popToNextHostParent(fiber),',
  '            5 === fiber.tag &&',
  '              null != fiber.stateNode &&',
  '              (nextHydratableInstance = fiber.stateNode))',
  '          : (popToNextHostParent(fiber), (isHydrating = !0)));',
  '    default:',
].join('\n')

const REPLAY_FIXED = /case 5:\s*resetHooksOnUnwind\((\w+)\);\s*popHydrationStateOnInterruptedWork\(\1\);\s*default:/

describe('الإصلاح على كود react-dom 19.2', () => {
  const res = patchReactDomSource(V192)

  it('يتحطّ: الدالّة قبل popHydrationState، والنداء في الـ replay بعد resetHooksOnUnwind', () => {
    expect(res.status).toBe('patched')
    expect(res.code.indexOf('function ' + MARKER)).toBeLessThan(res.code.indexOf('function popHydrationState('))
    expect(res.code).toMatch(REPLAY_FIXED)
    expect(() => new Function(res.code)).not.toThrow()
  })

  it('ما يتحطّش مرّتين', () => {
    const again = patchReactDomSource(res.code)
    expect(again.status).toBe('already')
    expect(again.code).toBe(res.code)
  })

  it('يرجّع المؤشّر للعنصر نفسو باش React ينجم يعاود يلقاه', () => {
    const run = new Function(
      'state',
      `var hydrationParentFiber = state.parent, isHydrating = state.hydrating,
           nextHydratableInstance = state.next, rootOrSingletonContext = !1;
       ${res.code}
       ${MARKER}(state.fiber);
       return { parent: hydrationParentFiber, hydrating: isHydrating, next: nextHydratableInstance };`,
    )
    const root = { tag: 3, return: null }
    const div = { tag: 5, return: root, stateNode: 'div.home-over' }
    // React كان يستنّى أوّل ولد (الهيدر) كي وقف الـ div: هذا اللي يطيّح #418.
    expect(run({ parent: div, hydrating: true, next: 'header.app-bar', fiber: div })).toEqual({
      parent: root,
      hydrating: true,
      next: 'div.home-over',
    })
    // عنصر موش هو الأب متاع الـ hydration توّا: ما يتبدّل شي.
    const other = { tag: 5, return: root, stateNode: 'p' }
    expect(run({ parent: div, hydrating: true, next: 'header.app-bar', fiber: other })).toEqual({
      parent: div,
      hydrating: true,
      next: 'header.app-bar',
    })
    // كان الـ hydration موقوفة تحت العنصر هذا: ترجع تخدم من الأب.
    expect(run({ parent: div, hydrating: false, next: 'header.app-bar', fiber: div })).toEqual({
      parent: root,
      hydrating: true,
      next: 'header.app-bar',
    })
  })
})

describe('كي تتبدّل نسخة React', () => {
  it('React 19.3 فيه الإصلاح: ما نزيدو شي', () => {
    const res = patchReactDomSource(V193)
    expect(res.status).toBe('upstream')
    expect(res.code).toBe(V193)
  })

  it('كود ما نعرفوش: يقول علاش، وما يبدّل شي', () => {
    const res = patchReactDomSource('function somethingElse() {}')
    expect(res.status).toBe('unknown')
    expect(res.reason).toMatch(/popHydrationState/)
  })
})

describe('React اللي فعلاً في node_modules/next', () => {
  const require = createRequire(path.join(process.cwd(), 'package.json'))
  const nextDir = path.dirname(require.resolve('next/package.json'))
  const files = reactDomClientFiles(nextDir).filter((f) => existsSync(f))

  it('كلّ نسخة react-dom متاع المتصفّح فيها الإصلاح', () => {
    expect(files.length).toBeGreaterThanOrEqual(4)
    for (const f of files) {
      const status = patchReactDomSource(readFileSync(f, 'utf8')).status
      expect(['already', 'upstream'], f).toContain(status)
    }
  })

  it('السكريبت يخدم قبل كلّ build، وفي postinstall بلا ما يطيّح npm install', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
    // النشر التلقائي (08/12/2026): فحص الترحيلات بين الرقعة والبناية (scripts/check-migrations.mjs)
    expect(pkg.scripts.build).toBe('node scripts/patch-react-hydration.mjs && node scripts/check-migrations.mjs && next build')
    expect(pkg.scripts.postinstall).toBe('node scripts/patch-react-hydration.mjs --soft')
  })
})
