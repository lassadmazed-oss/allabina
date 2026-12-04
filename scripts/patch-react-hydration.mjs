#!/usr/bin/env node
// Backport of React's own fix for hydration error #418 on a replayed host component.
//
// Upstream: React PR #35494 "[Fiber] Correctly handle replaying when hydrating"
// (commit c18662405c), shipped in react-dom 19.3. Next 15.5 bundles its own
// react-dom 19.2 canary in next/dist/compiled/react-dom*, which does not have it.
//
// The bug: while hydrating, a host element (e.g. <div class="home-over">) whose
// children include an async server component suspends during its own
// beginWork. React replays that fiber, but the hydration cursor already points
// at the element's first child, so the element cannot be claimed again → #418
// and React rebuilds the whole page on the client (slow on phones).
//
// The fix (same code as react-dom 19.3.1, line for line): before replaying a
// HostComponent, pop the hydration state back to its parent and point the
// cursor at the element itself.
//
// Usage: node scripts/patch-react-hydration.mjs [--soft]
//   --soft: print a warning instead of failing when the code is not recognised
//           (used by postinstall so `npm install` never breaks).
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const MARKER = 'popHydrationStateOnInterruptedWork'

const FN_LINES = [
  'function popHydrationStateOnInterruptedWork(fiber) {',
  '  // Backport of React #35494 (react-dom 19.3): see scripts/patch-react-hydration.mjs',
  '  if (fiber !== hydrationParentFiber) return;',
  '  if (!isHydrating) {',
  '    popToNextHostParent(fiber);',
  '    isHydrating = !0;',
  '    return;',
  '  }',
  '  popToNextHostParent(fiber);',
  '  5 === fiber.tag &&',
  '    null != fiber.stateNode &&',
  '    (nextHydratableInstance = fiber.stateNode);',
  '}',
]

// The function the fix is inserted before (it shares the same module variables).
const POP_STATE = /^([ \t]*)function popHydrationState\(fiber\) \{/gm
// The replay switch of replaySuspendedUnitOfWork in react-dom 19.2.
const REPLAY = /case 5:(\r?\n)([ \t]*)resetHooksOnUnwind\((\w+)\);(\r?\n[ \t]*default:)/g
// The same switch once React itself has the fix (react-dom >= 19.3, inlined).
const UPSTREAM_FIXED =
  /case 5:\s*resetHooksOnUnwind\((\w+)\);\s*var (\w+) = \1;\s*\2 === hydrationParentFiber &&/

/**
 * @param {string} src a react-dom client build
 * @returns {{ status: 'patched' | 'already' | 'upstream' | 'unknown', code: string, reason?: string }}
 */
export function patchReactDomSource(src) {
  if (src.includes(MARKER)) return { status: 'already', code: src }
  if (UPSTREAM_FIXED.test(src)) return { status: 'upstream', code: src }

  const pops = [...src.matchAll(POP_STATE)]
  const replays = [...src.matchAll(REPLAY)]
  if (pops.length !== 1) {
    return { status: 'unknown', code: src, reason: `popHydrationState found ${pops.length} times (expected 1)` }
  }
  if (replays.length !== 1) {
    return { status: 'unknown', code: src, reason: `replay "case 5: resetHooksOnUnwind" found ${replays.length} times (expected 1)` }
  }

  const indent = pops[0][1]
  const fn = FN_LINES.map((line) => indent + line).join('\n') + '\n'
  let code = src.replace(POP_STATE, (m) => fn + m)
  code = code.replace(
    REPLAY,
    (_m, nl, ind, v, tail) =>
      `case 5:${nl}${ind}resetHooksOnUnwind(${v});${nl}${ind}${MARKER}(${v});${tail}`,
  )
  return { status: 'patched', code }
}

/** Every react-dom client build Next can put in a browser bundle. */
export function reactDomClientFiles(nextDir) {
  const files = []
  for (const pkg of ['react-dom', 'react-dom-experimental']) {
    for (const name of [
      'react-dom-client.production.js',
      'react-dom-client.development.js',
      'react-dom-profiling.profiling.js',
      'react-dom-profiling.development.js',
    ]) {
      files.push(path.join(nextDir, 'dist', 'compiled', pkg, 'cjs', name))
    }
  }
  return files
}

function findNextDir(fromDir) {
  const require = createRequire(path.join(fromDir, 'package.json'))
  return path.dirname(require.resolve('next/package.json'))
}

export function run({ root = process.cwd(), soft = false, log = console.log } = {}) {
  const nextDir = findNextDir(root)
  const problems = []
  let seen = 0
  for (const file of reactDomClientFiles(nextDir)) {
    if (!existsSync(file)) continue
    seen++
    const rel = path.relative(nextDir, file)
    const src = readFileSync(file, 'utf8')
    const res = patchReactDomSource(src)
    if (res.status === 'patched') {
      writeFileSync(file, res.code)
      log(`[patch-react-hydration] patched ${rel}`)
    } else if (res.status === 'unknown') {
      problems.push(`${rel}: ${res.reason}`)
    }
  }
  const main = path.join(nextDir, 'dist', 'compiled', 'react-dom', 'cjs', 'react-dom-client.production.js')
  if (!existsSync(main)) problems.push('next/dist/compiled/react-dom/cjs/react-dom-client.production.js is missing')

  if (problems.length) {
    const msg =
      '[patch-react-hydration] the bundled react-dom is not the version this patch knows.\n' +
      problems.map((p) => '  - ' + p).join('\n') +
      '\nCheck whether this Next version already ships react-dom >= 19.3 (fix #35494) and update or remove the patch.'
    if (soft) {
      log(msg)
      return 0
    }
    console.error(msg)
    return 1
  }
  log(`[patch-react-hydration] ok (${seen} react-dom client builds checked)`)
  return 0
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  process.exitCode = run({ root, soft: process.argv.includes('--soft') })
}
