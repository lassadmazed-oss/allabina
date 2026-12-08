// اللقطة الواحدة، مشتركة بين capture.mjs وcapture-general.mjs (التصميم الجديد، 07/12/2026).
//
// الرأس في التصميم الجديد يطفو فوق الصفحة (position: fixed)، وصفحة الشريك عندها شريط تحت (data-dock).
// كلّ عنصر ثابت يتصوّر وحدو على خلفية شفّافة (`<اسم>-bars.png`، الرأس في حالتو بعد التمرير: غامق
// باللوغو الذهبي) ويتحطّ في الفيديو فوق الصفحة اللي تتمرّر تحتو، كيف في الهاتف. الصفحة الكاملة
// تتصوّر بلاهم.
import { join } from 'node:path'

export const CONTEXT = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  locale: 'ar-TN',
  // بلا أنيماسيون الظهور عند التمرير (lib/ds/runtime.ts ما يزيدش anim-ready): الصفحة الكاملة تبان كلّها
  reducedMotion: 'reduce',
}

// مؤشّر أدوات التطوير («N»)، زرّ «للأعلى» والإشعارات العابرة ما يظهروش في الفيديو
export const HIDE_ALWAYS = 'nextjs-portal,.to-top,.ax-toast{display:none!important}'

export function makeShooter(page, out, manifest) {
  async function settle() {
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
    // الصور «lazy» تحت الشاشة لا تُحمَّل وحدها: تُفرض، ولا ننتظر أكثر من 20 ثانية
    await page.evaluate(async () => {
      await document.fonts.ready
      for (const i of document.images) i.loading = 'eager'
      const all = Promise.all([...document.images].map((i) => (i.complete ? 0 : new Promise((r) => { i.addEventListener('load', r); i.addEventListener('error', r) }))))
      // 20 ثانية: تصاور الكروت من /api/files تطوّل على سيرفور التطوير (07/12/2026: كروت المعماريين طلعت فارغة بـ8)
      await Promise.race([all, new Promise((r) => setTimeout(r, 20000))])
      await Promise.all([...document.images].filter((i) => i.complete && i.naturalWidth).map((i) => i.decode().catch(() => {})))
    })
    await page.waitForTimeout(400)
  }

  /** marks: [[اسم، محدِّد CSS، نصّ يحتويه (اختياري)، أقلّ ارتفاع (30 بالأصل)]] — مواضع تُبرَز في الفيديو، بإحداثيات الصفحة */
  async function shoot(name, { marks = [] } = {}) {
    await settle()
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(250)
    const meta = await page.evaluate((marks) => {
      // العناصر الثابتة الظاهرة (الرأس، الشريط اللي تحت): تتعلّم باش تتصوّر وحدها
      for (const el of document.querySelectorAll('[data-vbar]')) el.removeAttribute('data-vbar')
      let bars = 0
      for (const el of document.querySelectorAll('body *')) {
        const st = getComputedStyle(el)
        if (st.position !== 'fixed' || st.display === 'none' || st.visibility === 'hidden') continue
        if (el.closest('nextjs-portal, .to-top, .ax-toast')) continue
        const r = el.getBoundingClientRect()
        if (r.height < 20 || r.width < 100 || r.bottom <= 0 || r.top >= innerHeight) continue
        if (el.parentElement?.closest('[data-vbar]')) continue
        el.setAttribute('data-vbar', '')
        bars++
      }
      // أصغر عنصر يطابق (البطاقة لا الصفحة كلّها)، بارتفاع 30 على الأقلّ
      const find = (sel, text, minH = 30) =>
        [...document.querySelectorAll(sel)]
          .filter((el) => !el.closest('[data-vbar]') && (!text || el.textContent.includes(text)) && el.getBoundingClientRect().height >= minH)
          .sort((a, b) => a.getBoundingClientRect().width * a.getBoundingClientRect().height - b.getBoundingClientRect().width * b.getBoundingClientRect().height)[0]
      const rect = (el) => {
        const r = el.getBoundingClientRect()
        return { x: r.x, y: r.y + window.scrollY, w: r.width, h: r.height }
      }
      const out = {}
      for (const [k, sel, text, minH] of marks) {
        const el = find(sel, text, minH)
        out[k] = el ? rect(el) : null
      }
      return { bars, docHeight: document.documentElement.scrollHeight, marks: out }
    }, marks)

    // 1. الشاشة كيما هي (للمراجعة)
    const vp = `${name}-vp.png`
    await page.screenshot({ path: join(out, vp), animations: 'disabled' })

    // 2. العناصر الثابتة وحدها على خلفية شفّافة، والرأس في حالتو بعد التمرير
    let barsFile = null
    if (meta.bars > 0) {
      await page.evaluate(() => document.querySelector('header.site-header')?.classList.add('is-scrolled'))
      const st = await page.addStyleTag({
        content: 'html,body{background:transparent!important}body *{visibility:hidden!important}[data-vbar],[data-vbar] *{visibility:visible!important}',
      })
      await page.waitForTimeout(450)
      barsFile = `${name}-bars.png`
      await page.screenshot({ path: join(out, barsFile), omitBackground: true, animations: 'disabled' })
      await st.evaluate((el) => el.remove())
      await page.evaluate(() => document.querySelector('header.site-header')?.classList.remove('is-scrolled'))
    }

    // 3. الصفحة كاملة بلا العناصر الثابتة. `content-visibility: auto` (app/globals.css: #architects، #site-footer…)
    //    يخلّي الأقسام اللي برّا الشاشة فارغة في اللقطة الكاملة: تترسم الكلّ
    const st = await page.addStyleTag({ content: '[data-vbar]{display:none!important}*{content-visibility:visible!important}' })
    const file = `${name}.png`
    await page.screenshot({ path: join(out, file), fullPage: true, animations: 'disabled' })
    await st.evaluate((el) => el.remove())

    manifest.shots[name] = { file, vp, bars: barsFile, top: 0, bottom: 0, docHeight: meta.docHeight, marks: meta.marks }
    const missing = Object.entries(meta.marks).filter(([, v]) => !v).map(([k]) => k)
    console.log(`${name}: ${Math.round(meta.docHeight)}px, ${meta.bars} bar(s)${missing.length ? ` — missing marks: ${missing.join(', ')}` : ''}`)
  }

  return { settle, shoot }
}
