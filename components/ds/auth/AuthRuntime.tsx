'use client'

import { useEffect } from 'react'
import { installPicker } from '@/lib/ds/picker'

/** كلام السكريبت بلغة الصفحة (العربية متاع auth.js كيما هي) */
const M = {
  ar: {
    show: 'ورّي كلمة السرّ',
    hide: 'خبّي كلمة السرّ',
    tel0: 'اكتب نمرة تليفونك.',
    telBad: 'النمرة فيها 8 أرقام، كيما 20 123 456.',
    mail0: 'اكتب الإيميل متاعك.',
    mailBad: 'الإيميل هذا موش صحيح، ثبّت فيه.',
    pass0: 'اختار كلمة سرّ.',
    passShort: 'كلمة السرّ لازمها 8 حروف على الأقل.',
    passLong: 'كلمة السرّ طويلة برشا: 72 حرف على الأكثر.',
    passNeed: 'اكتب كلمة السرّ.',
    first: 'اكتب اسمك.',
    last: 'اكتب لقبك.',
    wilaya: 'اختار ولايتك.',
    terms: 'وافق على الشروط باش تكمّل.',
    code: (n: number) => `كمّل الكود: ${n} أرقام.`,
    confirm: 'كلمة السرّ موش كيف كيف، عاود اكتبها.',
    confirm0: 'عاود اكتب كلمة السرّ.',
    fullName: 'اكتب اسمك ولقبك.',
    company: 'اكتب اسم الشركة.',
    category: 'اختار الصنف.',
    resendIn: 'عاود ابعثو بعد',
    resend: 'عاود ابعثو',
    ready: 'جاهز، اضغط «ادخل»',
    phoneOk: 'النمرة صحيحة، باقي كلمة السرّ',
    mailOk: 'الإيميل صحيح، باقي كلمة السرّ',
    typeMail: 'اكتب الإيميل، وحضيرتك تشعل',
    typePhone: 'اكتب نمرتك، وحضيرتك تشعل',
    resetOk: 'صحيح، كمّل',
    resetType: 'اكتب نمرتك ونرجّعولك حسابك',
    busyLogin: 'نشعلو في الضو…',
    busySend: 'نبعثو في الطلب…',
    codeFull: 'الكود كامل…',
    codeN: (n: number, of = 6) => `الكود: ${n} من ${of}`,
    namePh: 'اسمك ولقبك',
    wilPh: 'الولاية',
    wallFull: 'الحيط كامل!',
    wallMini: 'حجرات',
    wall: 'حجرات في الحيط',
    stamp: 'الكود',
    since: 'ar-TN-u-nu-latn',
  },
  fr: {
    show: 'Afficher le mot de passe',
    hide: 'Masquer le mot de passe',
    tel0: 'Saisissez votre numéro de téléphone.',
    telBad: 'Le numéro a 8 chiffres, comme 20 123 456.',
    mail0: 'Saisissez votre e-mail.',
    mailBad: 'Cet e-mail n’est pas valide, vérifiez-le.',
    pass0: 'Choisissez un mot de passe.',
    passShort: 'Le mot de passe doit avoir au moins 8 caractères.',
    passLong: 'Mot de passe trop long : 72 caractères au plus.',
    passNeed: 'Saisissez votre mot de passe.',
    first: 'Saisissez votre prénom.',
    last: 'Saisissez votre nom.',
    wilaya: 'Choisissez votre gouvernorat.',
    terms: 'Acceptez les conditions pour continuer.',
    code: (n: number) => `Complétez le code : ${n} chiffres.`,
    confirm: 'Les deux mots de passe ne sont pas identiques.',
    confirm0: 'Retapez le mot de passe.',
    fullName: 'Saisissez votre prénom et votre nom.',
    company: 'Saisissez le nom de la société.',
    category: 'Choisissez la catégorie.',
    resendIn: 'Renvoyer dans',
    resend: 'Renvoyer',
    ready: 'Prêt, appuyez sur « Entrer »',
    phoneOk: 'Numéro correct, reste le mot de passe',
    mailOk: 'E-mail correct, reste le mot de passe',
    typeMail: 'Votre e-mail, et le chantier s’allume',
    typePhone: 'Votre numéro, et le chantier s’allume',
    resetOk: 'C’est bon, continuez',
    resetType: 'Votre numéro, et on récupère votre compte',
    busyLogin: 'On allume la lumière…',
    busySend: 'Envoi en cours…',
    codeFull: 'Code complet…',
    codeN: (n: number, of = 6) => `Code : ${n} sur ${of}`,
    namePh: 'Prénom et nom',
    wilPh: 'Gouvernorat',
    wallFull: 'Le mur est complet !',
    wallMini: 'briques',
    wall: 'briques dans le mur',
    stamp: 'Le code',
    since: 'fr-TN',
  },
}

type Field = HTMLInputElement | HTMLSelectElement

/**
 * auth.js متاع التصميم (07/12/2026) على صفحات الدخول والتسجيل والكود والإيميل: النمرة تتكتب «20 123 456»، الإيميل
 * والاسم يتعلّمو صحاح، العين متاع كلمة السرّ و«Caps Lock»، قوّة كلمة السرّ، «بالتليفون / بالإيميل»، «زيد إيميل»،
 * الشاشات (نسيت كلمة السرّ ← رجوع، والرابط #reset)، خانات الكود الستّة، «عاود ابعثو» بالعدّاد، التوست، والرسمة.
 *
 * الإرسال للخادم موش هنا: كلّ فورمولار يمشي لعمليتو (loginAction، requestPhoneCodeAction…) كيما قبل. السكريبت
 * يثبّت الخانات قبل برك (كلام التصميم تحت كلّ خانة) — والخادم يعاود يثبّت كلّ شيء وحدو.
 */
export default function AuthRuntime({ fr }: { fr: boolean }) {
  useEffect(() => {
    const W = fr ? M.fr : M.ar
    const root = document.querySelector<HTMLElement>('.ds-c-auth')
    const stage = root?.querySelector<HTMLElement>('[data-stage]')
    if (!root || !stage) return
    const $ = <T extends Element>(s: string, r: ParentNode = root) => r.querySelector<T>(s)
    const $$ = <T extends Element>(s: string, r: ParentNode = root) => [...r.querySelectorAll<T>(s)]
    const ac = new AbortController()
    const on = { signal: ac.signal }
    const timers: number[] = []
    const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms))
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const touch = matchMedia('(hover: none)').matches
    const trail: string[] = []

    /* ---------- الأرقام والتليفون والإيميل ---------- */
    const digits = (v: string) => String(v || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\D/g, '')
    const local = (v: string) => {
      let d = digits(v)
      if (d.length > 8 && d.startsWith('00216')) d = d.slice(5)
      else if (d.length > 8 && d.startsWith('216')) d = d.slice(3)
      return d.slice(0, 8)
    }
    const fmtTel = (d: string) => [d.slice(0, 2), d.slice(2, 5), d.slice(5, 8)].filter(Boolean).join(' ')
    const okTel = (d: string) => /^[2-9]\d{7}$/.test(d)
    const okMail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim())
    const fieldOf = (el: Element | null) => el?.closest<HTMLElement>('.ax-f') ?? null

    /* ---------- الغلطة تحت الخانة ---------- */
    function bad(el: Element | null, msg: string) {
      const f = fieldOf(el)
      if (!el || !f) return
      const out = $<HTMLElement>('.ax-err > span', f)
      f.classList.toggle('is-bad', !!msg)
      if (out) out.textContent = msg
      el.setAttribute('aria-invalid', msg ? 'true' : 'false')
      if (msg) {
        f.classList.remove('is-shake')
        void f.offsetWidth
        f.classList.add('is-shake')
      }
    }
    const clearOn = (e: Event) => {
      const f = fieldOf(e.target as Element)
      if (f?.classList.contains('is-bad')) bad(e.target as Element, '')
    }
    stage.addEventListener('input', clearOn, on)
    stage.addEventListener('change', clearOn, on)
    stage.addEventListener('animationend', (e) => (e as AnimationEvent).animationName === 'ds-axShake' && fieldOf(e.target as Element)?.classList.remove('is-shake'), on)

    /* ---------- النمرة: أرقام برك، «20 123 456» ---------- */
    const paintTel = (inp: HTMLInputElement) => {
      const pos = inp.selectionStart == null ? inp.value.length : inp.selectionStart
      const before = Math.min(8, digits(inp.value.slice(0, pos)).length)
      const d = local(inp.value)
      inp.value = fmtTel(d)
      if (document.activeElement === inp) {
        let p = 0
        let n = 0
        const keep = Math.min(before, d.length)
        while (p < inp.value.length && n < keep) {
          if (/\d/.test(inp.value[p])) n++
          p++
        }
        try {
          inp.setSelectionRange(p, p)
        } catch {
          /* بعض الأنواع ما تقبلش */
        }
      }
      fieldOf(inp)?.classList.toggle('is-ok', okTel(d))
    }
    $$<HTMLInputElement>('[data-tel]').forEach((inp) => {
      inp.addEventListener('input', () => paintTel(inp), on)
      if (inp.value) paintTel(inp)
    })
    const paintMail = (inp: HTMLInputElement) => fieldOf(inp)?.classList.toggle('is-ok', okMail(inp.value))
    $$<HTMLInputElement>('[data-mail]').forEach((inp) => {
      inp.addEventListener('input', () => paintMail(inp), on)
      if (inp.value) paintMail(inp)
    })
    $$<HTMLInputElement>('[data-namein]').forEach((inp) => inp.addEventListener('input', () => fieldOf(inp)?.classList.toggle('is-ok', inp.value.trim().length >= 2), on))

    /* ---------- العين متاع كلمة السرّ، وتنبيه Caps Lock ---------- */
    $$<HTMLButtonElement>('[data-eye]').forEach((b) =>
      b.addEventListener(
        'click',
        () => {
          const inp = b.closest('.ax-box')?.querySelector('input')
          if (!inp) return
          const show = inp.type === 'password'
          inp.type = show ? 'text' : 'password'
          b.setAttribute('aria-pressed', String(show))
          b.setAttribute('aria-label', show ? W.hide : W.show)
          inp.focus({ preventScroll: true })
          try {
            inp.setSelectionRange(inp.value.length, inp.value.length)
          } catch {
            /* لا شيء */
          }
        },
        on,
      ),
    )
    $$<HTMLInputElement>('.ax-box input[autocomplete$="password"]').forEach((inp) => {
      const hint = $<HTMLElement>('[data-caps]', fieldOf(inp) ?? root)
      if (!hint) return
      const check = (e: KeyboardEvent) => {
        if (e.getModifierState) hint.hidden = !e.getModifierState('CapsLock')
      }
      inp.addEventListener('keydown', check, on)
      inp.addEventListener('keyup', check, on)
      inp.addEventListener('blur', () => (hint.hidden = true), on)
    })

    /* ---------- قوّة كلمة السرّ ---------- */
    const strength = (p: string) => {
      if (!p) return 0
      let s = 0
      if (p.length >= 8) s++
      if (/\d/.test(p) && /[^\d\s]/.test(p)) s++
      if ((/[A-Z]/.test(p) && /[a-z]/.test(p)) || /[^\w\s؀-ۿ]/.test(p)) s++
      if (p.length >= 12) s++
      return Math.max(1, s)
    }
    const RULES: Record<string, (p: string) => boolean> = { len: (p) => p.length >= 8, num: (p) => /\d/.test(p), abc: (p) => /[^\d\s]/.test(p) }
    $$<HTMLInputElement>('[data-strength]').forEach((inp) => {
      const f = fieldOf(inp)
      if (!f) return
      const bars = $<HTMLElement>('.ax-bars', f)
      const paint = () => {
        if (bars) bars.dataset.s = String(strength(inp.value))
        $$<HTMLElement>('[data-rule]', f).forEach((li) => li.classList.toggle('is-ok', RULES[li.dataset.rule ?? '']?.(inp.value) ?? false))
      }
      inp.addEventListener('input', paint, on)
      paint()
    })

    /* ---------- بالتليفون ولّا بالإيميل (كلّ فورمولار وحدو): اللي مخبّي مسكّر، ما يتبعثش ---------- */
    const setBy = (form: HTMLFormElement) => {
      const m = form.querySelector<HTMLInputElement>('.ax-seg input:checked')?.value
      if (!m) return
      $$<HTMLElement>('[data-by]', form).forEach((box) => {
        const show = box.dataset.by === m
        box.hidden = !show
        $$<HTMLInputElement>('input', box).forEach((i) => (i.disabled = !show))
      })
    }
    $$<HTMLFormElement>('form').forEach((form) => {
      if (!form.querySelector('.ax-seg')) return
      setBy(form)
      form.addEventListener(
        'change',
        (e) => {
          const r = e.target as HTMLInputElement
          if (!r.closest('.ax-seg')) return
          setBy(form)
          const box = form.querySelector<HTMLInputElement>(`[data-by="${r.value}"] input`)
          if (box && !touch) box.focus({ preventScroll: true })
          art.read()
        },
        on,
      )
      // الخادم ردّ بغلطة وReact رجّع الفورمولار لأصلو: نرجّعو الخانة اللي تتبان معاه
      form.addEventListener('reset', () => later(() => (setBy(form), art.read()), 0), on)
    })

    /* ---------- «زيد إيميل» (التسجيل) ---------- */
    const more = $<HTMLButtonElement>('[data-more]')
    more?.addEventListener(
      'click',
      () => {
        const box = document.getElementById(more.getAttribute('aria-controls') ?? '')
        if (!box) return
        const open = box.hidden
        box.hidden = !open
        more.setAttribute('aria-expanded', String(open))
        $$<HTMLInputElement>('input', box).forEach((i) => (i.disabled = !open))
        if (open) {
          box.classList.remove('is-in')
          void box.offsetWidth
          box.classList.add('is-in')
          box.querySelector('input')?.focus()
        }
      },
      on,
    )

    /* ---------- الشاشات ---------- */
    const views = $$<HTMLElement>('[data-view]', stage)
    const curView = () => views.find((v) => !v.hidden)
    function enter(v: HTMLElement) {
      ;[...v.children].forEach((c, i) => (c as HTMLElement).style.setProperty('--k', String(i)))
      $$<HTMLElement>('.ax-form > *', v).forEach((c, i) => c.style.setProperty('--k', String(i + 3)))
      v.classList.remove('is-in')
      void v.offsetWidth
      v.classList.add('is-in')
    }
    function show(name: string, back = false) {
      const cur = curView()
      const next = views.find((v) => v.dataset.view === name)
      if (!next || cur === next) return
      if ('root' in next.dataset) trail.length = 0
      else if (!back && cur?.dataset.view) trail.push(cur.dataset.view)
      const go = () => {
        if (cur) {
          cur.hidden = true
          cur.classList.remove('is-out', 'is-in')
        }
        next.hidden = false
        next.style.setProperty('--dir', back ? '-1' : '1')
        enter(next)
        const top = stage!.getBoundingClientRect().top
        if (top < 0) window.scrollTo({ top: Math.max(0, scrollY + top - 90), behavior: reduce ? 'auto' : 'smooth' })
        const auto = [...next.querySelectorAll<HTMLElement>('[data-autofocus]')].find((el) => !(el as HTMLInputElement).disabled)
        if (auto && (!touch || auto.dataset.autofocus === 'always')) auto.focus({ preventScroll: true })
        else $<HTMLElement>('.ax-h', next)?.focus({ preventScroll: true })
        art.view()
      }
      if (cur && !reduce) {
        cur.style.setProperty('--dir', back ? '-1' : '1')
        cur.classList.add('is-out')
        later(go, 170)
      } else go()
    }
    stage.addEventListener(
      'click',
      (e) => {
        const t = e.target as Element
        // «نسيتها؟» رابط حقيقي (بلا سكريبت يمشي لصفحة الاسترجاع): هنا يحلّ الشاشة متاعو كان موجودة
        const g = t.closest<HTMLElement>('[data-go]')
        if (g && views.some((v) => v.dataset.view === g.dataset.go)) {
          e.preventDefault()
          show(g.dataset.go ?? '')
          return
        }
        // «رجوع» داخل المسرح: الزرّ برك (الروابط تمشي لصفحتها)
        const b = t.closest('button[data-back]')
        if (b && views.length > 1) {
          e.preventDefault()
          show(trail.pop() || views[0].dataset.view || '', true)
        }
      },
      on,
    )

    /* ---------- خانات الكود الستّة: تتعبّى وحدها، تتلصق، وتبعث وحدها كي تكمل ---------- */
    const otp = $<HTMLElement>('[data-otp]')
    const boxes = otp ? $$<HTMLInputElement>('input', otp) : []
    // ستّة (كود SMS) ولّا ثمانية (رمز الاسترجاع): الطول هو عدد الخانات
    const N = boxes.length || 6
    const code = () => boxes.map((b) => b.value).join('')
    const mark = (b: HTMLInputElement) => b.classList.toggle('is-filled', !!b.value)
    let auto = 0
    function full() {
      if (!otp) return
      art.read()
      clearTimeout(auto)
      if (code().length === N) {
        otp.classList.add('is-done')
        // يبعث وحدو في فورمولار الكود برك؛ رمز الاسترجاع معاه كلمة السرّ الجديدة، يستنّى الزرّ
        auto = window.setTimeout(() => {
          const f = otp.closest('form')
          if (f && f.dataset.form === 'code' && !f.querySelector('.ax-btn.is-busy')) f.requestSubmit()
        }, 420)
      } else otp.classList.remove('is-done')
    }
    function fill(from: number, str: string) {
      let i = from
      digits(str)
        .split('')
        .forEach((d) => {
          if (i < N) {
            boxes[i].value = d
            i++
          }
        })
      boxes.forEach(mark)
      boxes[Math.min(i, N - 1)].focus()
      full()
    }
    boxes.forEach((b, i) => {
      b.addEventListener(
        'input',
        (e) => {
          let v = digits(b.value)
          // رقم يتكتب فوق رقم: يقعد الجديد. أما الكود الكلّ في ضربة (تعبئة التليفون من الرسالة): يتفرّق على الخانات
          const typed = (e as InputEvent).data ?? ''
          if (v.length > 1 && (e as InputEvent).inputType === 'insertText' && typed.length <= 1) v = v.slice(-1)
          if (v.length > 1) {
            fill(v.length >= N ? 0 : i, v)
            return
          }
          b.value = v
          mark(b)
          if (v && i < N - 1) boxes[i + 1].focus()
          full()
        },
        on,
      )
      b.addEventListener(
        'keydown',
        (e) => {
          if (e.key === 'Backspace' && !b.value && i > 0) {
            e.preventDefault()
            boxes[i - 1].value = ''
            mark(boxes[i - 1])
            boxes[i - 1].focus()
            full()
          } else if (e.key === 'ArrowLeft' && i > 0) {
            e.preventDefault()
            boxes[i - 1].focus()
          } else if (e.key === 'ArrowRight' && i < N - 1) {
            e.preventDefault()
            boxes[i + 1].focus()
          }
        },
        on,
      )
      b.addEventListener(
        'paste',
        (e) => {
          e.preventDefault()
          const t = digits(e.clipboardData?.getData('text') ?? '')
          if (t) fill(t.length >= N ? 0 : i, t)
        },
        on,
      )
      b.addEventListener('focus', () => later(() => b.select(), 0), on)
      mark(b)
    })
    // الخادم ردّ بغلطة وReact فرّغ الفورمولار: الخانات ترجع فارغة بلونها
    otp?.closest('form')?.addEventListener(
      'reset',
      () =>
        later(() => {
          boxes.forEach(mark)
          full()
        }, 0),
      on,
    )

    /* «عاود ابعثو» بالعدّاد: الكود توّا خرج — الزرّ يستنّى (الخادم عندو حدودو زادة) */
    const rs = $<HTMLButtonElement>('[data-resend]')
    const wait = Number(rs?.dataset.wait ?? 0)
    if (rs && wait > 0) {
      let t = wait
      const paint = () => {
        rs.disabled = t > 0
        rs.innerHTML = t > 0 ? `${W.resendIn} <span dir="ltr">${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}</span>` : W.resend
      }
      paint()
      const tick = window.setInterval(() => {
        t--
        paint()
        if (t <= 0) clearInterval(tick)
      }, 1000)
      timers.push(tick)
    }

    /* ---------- التوست: «تمّ» من الخادم ---------- */
    const toastEl = $<HTMLElement>('.ax-toast')
    const said = toastEl?.dataset.toast
    if (toastEl && said) {
      const out = $<HTMLElement>('span', toastEl)
      if (out) out.textContent = said
      later(() => toastEl.classList.add('is-on'), 400)
      later(() => toastEl.classList.remove('is-on'), 3600)
    }

    /* =========================================================
       الرسمة اللي على جنب الفورمولار
       ========================================================= */
    const art = (() => {
      const site = $<HTMLElement>('[data-art="site"]')
      const card = $<HTMLElement>('[data-art="badge"]')
      const noop = { read() {}, view() {} }
      const panel = site || card
      if (!panel) return noop

      /* الطبقات (data-depth) تتحرّك عكس الفارة، والبطاقة تميل */
      const layers = $$<HTMLElement>('[data-depth]', panel)
      const tilt = $<HTMLElement>('[data-tilt]', panel)
      if (!reduce && !touch) {
        let raf = 0
        let mx = 0
        let my = 0
        const paint = () => {
          raf = 0
          layers.forEach((l) => {
            const k = Number(l.dataset.depth) || 0
            l.style.translate = `${(-mx * k * 18).toFixed(1)}px ${(-my * k * 14).toFixed(1)}px`
          })
          if (tilt) {
            tilt.style.setProperty('--ry', `${(mx * 12).toFixed(2)}deg`)
            tilt.style.setProperty('--rx', `${(-my * 9).toFixed(2)}deg`)
          }
        }
        panel.addEventListener(
          'pointermove',
          (e) => {
            const r = panel.getBoundingClientRect()
            mx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2))
            my = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2))
            if (!raf) raf = requestAnimationFrame(paint)
          },
          on,
        )
        panel.addEventListener(
          'pointerleave',
          () => {
            mx = 0
            my = 0
            if (!raf) raf = requestAnimationFrame(paint)
          },
          on,
        )
      }

      /* ---------- الدخول: الحضيرة على أرضها ---------- */
      if (site) {
        const sayEl = $<HTMLElement>('[data-site-t]', site)
        let last = ''
        const say = (t: string) => {
          if (!sayEl || t === last) return
          last = t
          sayEl.textContent = t
          sayEl.classList.remove('is-swap')
          void sayEl.offsetWidth
          sayEl.classList.add('is-swap')
        }
        const set = (p: number, msg?: string) => {
          const v = Math.max(0, Math.min(1, p))
          site.style.setProperty('--p', v.toFixed(3))
          site.classList.toggle('has-p', v > 0.001)
          site.classList.toggle('is-ready', v >= 0.999)
          $$<HTMLElement>('.st-chip', site).forEach((c, i) => c.classList.toggle('is-on', v >= [0.3, 0.62, 0.999][i]))
          const f = $('form', curView() || stage)
          if (f) f.classList.toggle('is-ready', v >= 0.999)
          if (msg) say(msg)
        }
        const idOf = (form: HTMLFormElement) => {
          const byMail = form.querySelector<HTMLInputElement>('.ax-seg input:checked')?.value === 'mail'
          const inp = form.querySelector<HTMLInputElement>(`[data-by="${byMail ? 'mail' : 'phone'}"] input`)
          const v = inp?.value ?? ''
          return { byMail, score: byMail ? (okMail(v) ? 1 : Math.min(0.85, v.trim().length / 16)) : okTel(local(v)) ? 1 : Math.min(0.85, local(v).length / 8) }
        }
        const read = () => {
          const v = curView()
          if (!v || site.classList.contains('is-open')) return
          const form = $<HTMLFormElement>('form', v)
          const name = v.dataset.view
          if (name === 'login' && form) {
            const { byMail, score } = idOf(form)
            const pw = Math.min(1, (form.querySelector<HTMLInputElement>('input[name="password"]')?.value.length ?? 0) / 8)
            const p = score * 0.5 + pw * 0.5
            set(p, p >= 0.999 ? W.ready : score === 1 ? (byMail ? W.mailOk : W.phoneOk) : byMail ? W.typeMail : W.typePhone)
          } else if (name === 'reset' && form) {
            const { score } = idOf(form)
            set(score, score === 1 ? W.resetOk : W.resetType)
          } else if (name === 'email' && form) {
            // «نسيت كلمة السرّ» ← الإيميل: الحضيرة تشعل مع الإيميل
            const v = form.querySelector<HTMLInputElement>('input[type="email"]')?.value ?? ''
            const score = okMail(v) ? 1 : Math.min(0.85, v.trim().length / 16)
            set(score, score === 1 ? W.resetOk : W.typeMail)
          } else if (otp) {
            const n = code().length
            set(n / N, n === N ? W.codeFull : W.codeN(n, N))
          }
        }
        stage.addEventListener('input', read, on)
        stage.addEventListener('change', read, on)
        document.addEventListener(
          'ax:busy',
          (e) => {
            const d = (e as CustomEvent<{ on: boolean; kind: string }>).detail
            site.classList.toggle('is-turn', d.on)
            if (d.on) say(d.kind === 'login' ? W.busyLogin : W.busySend)
            else read()
          },
          on,
        )
        return { read, view: read }
      }

      /* ---------- التسجيل: البطاقة وحيطها ---------- */
      const badge = card!
      const form = $<HTMLFormElement>('form[data-form="signup"]', stage)
      const nameOut = $<HTMLElement>('[data-b-name]', badge)
      const wilOut = $<HTMLElement>('[data-b-wil]', badge)
      const telOut = $<HTMLElement>('[data-b-tel]', badge)
      const stampB = $<HTMLElement>('[data-st-b]', badge)
      const since = $<HTMLElement>('[data-b-since]', badge)
      if (since) {
        try {
          since.textContent = new Intl.DateTimeFormat(W.since, { month: 'long', year: 'numeric' }).format(new Date())
        } catch {
          since.textContent = String(new Date().getFullYear())
        }
      }
      const put = (el: HTMLElement | null, text: string, ph: string) => {
        if (!el) return
        const t = text || ph
        if (el.textContent !== t) {
          el.textContent = t
          if (text) {
            el.classList.remove('bd-pop')
            void el.offsetWidth
            el.classList.add('bd-pop')
          }
        }
        el.classList.toggle('is-ph', !text)
      }
      const had: Record<string, boolean> = {}
      const val = (n: string) => (form?.elements.namedItem(n) as Field | null)?.value.trim() ?? ''
      const read = () => {
        if (!form) {
          if (otp && !badge.classList.contains('is-on')) {
            const n = code().length
            badge.style.setProperty('--sp', (n / N).toFixed(3))
            if (stampB) stampB.textContent = `${n}/${N}`
          }
          return
        }
        const first = val('first')
        const lastName = val('last')
        put(nameOut, `${first} ${lastName}`.trim(), W.namePh)
        const ini = `${first.charAt(0)}${lastName ? ` ${lastName.charAt(0)}` : ''}`.toUpperCase()
        $$<HTMLElement>('[data-b-ini]').forEach((o) => (o.textContent = ini))
        badge.classList.toggle('has-ini', !!first)
        $$<HTMLElement>('.ax-mini').forEach((m) => m.classList.toggle('has-ini', !!first))
        const sel = (form.elements.namedItem('governorate') ?? form.elements.namedItem('governorate_code')) as HTMLSelectElement | null
        put(wilOut, sel && sel.value ? (sel.selectedOptions[0]?.textContent ?? '') : '', W.wilPh)
        const d = local(val('phone'))
        if (telOut) telOut.textContent = `+216 ${fmtTel((d + '••••••••').slice(0, 8))}`
        const pass = (form.elements.namedItem('password') as HTMLInputElement | null)?.value ?? ''
        const terms = form.elements.namedItem('accepted') as HTMLInputElement | null
        const again = form.elements.namedItem('password2') as HTMLInputElement | null
        const ok: Record<string, boolean> = {
          first: first.length >= 2,
          last: lastName.length >= 2,
          phone: okTel(d),
          wilaya: !!sel?.value,
          pass: pass.length >= 8,
          terms: terms ? terms.checked : !!again && pass.length >= 8 && again.value === pass,
        }
        let n = 0
        Object.keys(ok).forEach((k) => {
          if (ok[k]) n++
          if (!!had[k] !== ok[k]) {
            had[k] = ok[k]
            $$<HTMLElement>(`[data-brick="${k}"]`).forEach((b) => b.classList.toggle('is-set', ok[k]))
            if (ok[k]) {
              badge.classList.remove('is-tap')
              void badge.offsetWidth
              badge.classList.add('is-tap')
            }
          }
        })
        $$<HTMLElement>('[data-b-n]').forEach((o) => (o.textContent = String(n)))
        $$<HTMLElement>('[data-b-msg]').forEach((o) => (o.textContent = n === 6 ? W.wallFull : o.closest('.ax-mini') ? W.wallMini : W.wall))
        const was = badge.classList.contains('is-full')
        badge.classList.toggle('is-full', n === 6)
        $$<HTMLElement>('.ax-mini').forEach((m) => m.classList.toggle('is-full', n === 6))
        if (n === 6 && !was) {
          badge.classList.remove('is-pulse')
          void badge.offsetWidth
          badge.classList.add('is-pulse')
        }
        form.classList.toggle('is-ready', n === 6)
      }
      if (form) {
        form.addEventListener('input', read, on)
        form.addEventListener('change', read, on)
        $$<HTMLInputElement>('[data-namein]', form).forEach((i) => {
          i.addEventListener('focus', () => badge.classList.add('is-typing'), on)
          i.addEventListener('blur', () => badge.classList.remove('is-typing'), on)
        })
      }
      return { read, view: read }
    })()

    /* ---------- قبل ما يمشي للخادم: كلام التصميم تحت كلّ خانة ناقصة ---------- */
    const telMsg = (el: Field) => {
      const d = local(el.value)
      return !d ? W.tel0 : okTel(d) ? '' : W.telBad
    }
    const mailMsg = (el: Field, optional = false) => {
      const v = el.value.trim()
      return !v ? (optional ? '' : W.mail0) : okMail(v) ? '' : W.mailBad
    }
    const need = (list: [Element | null | undefined, string][]) => {
      let first: HTMLElement | null = null
      list.forEach(([el, msg]) => {
        if (!el) return
        bad(el, msg)
        if (msg && !first) first = el as HTMLElement
      })
      return first as HTMLElement | null
    }
    const againMsg = (form: HTMLFormElement) => {
      const again = form.elements.namedItem('password2') as HTMLInputElement | null
      const pass = form.elements.namedItem('password') as HTMLInputElement | null
      if (!again) return ''
      return !again.value ? W.confirm0 : again.value === pass?.value ? '' : W.confirm
    }
    const byOf = (form: HTMLFormElement): [Field | null, string] => {
      const byMail = form.querySelector<HTMLInputElement>('.ax-seg input:checked')?.value === 'mail'
      const inp = form.querySelector<HTMLInputElement>(`[data-by="${byMail ? 'mail' : 'phone'}"] input`)
      return [inp, inp ? (byMail ? mailMsg(inp) : telMsg(inp)) : '']
    }
    const CHECKS: Record<string, (form: HTMLFormElement) => HTMLElement | null> = {
      login: (form) => {
        const pass = form.querySelector<HTMLInputElement>('input[name="password"]')
        return need([byOf(form), [pass, pass?.value ? '' : W.passNeed]])
      },
      reset: (form) => need([byOf(form)]),
      signup: (form) => {
        const E = (n: string) => form.elements.namedItem(n) as Field | null
        const pass = E('password')
        const mail = E('email')
        const terms = E('accepted') as HTMLInputElement | null
        const gov = E('governorate') ?? E('governorate_code')
        return need([
          [E('first'), (E('first')?.value.trim().length ?? 0) >= 2 ? '' : W.first],
          [E('last'), (E('last')?.value.trim().length ?? 0) >= 2 ? '' : W.last],
          [E('phone'), E('phone') ? telMsg(E('phone')!) : ''],
          [gov, gov?.value ? '' : W.wilaya],
          [pass, !pass ? '' : pass.value.length > 72 ? W.passLong : pass.value.length >= 8 ? '' : pass.value ? W.passShort : W.pass0],
          [E('password2'), againMsg(form)],
          [mail, !mail || mail.closest('[hidden]') || (mail as HTMLInputElement).disabled ? '' : mailMsg(mail, true)],
          [terms, terms?.checked ? '' : W.terms],
        ])
      },
      // رمز الاسترجاع: التليفون ولّا الإيميل، الرمز بطولو، وكلمة السرّ الجديدة مرّتين
      redeem: (form) => {
        const pass = form.elements.namedItem('password') as Field | null
        const one = form.querySelector<HTMLInputElement>('input[data-id]:not(:disabled)')
        const idMsg = !one ? '' : one.type === 'email' ? mailMsg(one) : telMsg(one)
        return need([
          [one, idMsg],
          [boxes.find((b) => !b.value) || boxes[0], code().length === N ? '' : W.code(N)],
          [pass, !pass ? '' : pass.value.length >= 8 ? '' : pass.value ? W.passShort : W.pass0],
          [form.elements.namedItem('password2') as Field | null, againMsg(form)],
        ])
      },
      // «افتح فضاء الحريف» في نفس الحساب: الاسم، الرقم (ثابت كي يدخل بيه)، الولاية، والإيميل اختياري
      link: (form) => {
        const E = (n: string) => form.elements.namedItem(n) as Field | null
        const phone = E('phone') as HTMLInputElement | null
        const mail = E('email')
        return need([
          [E('full_name'), (E('full_name')?.value.trim().length ?? 0) >= 2 ? '' : W.fullName],
          [phone, !phone || phone.readOnly ? '' : telMsg(phone)],
          [E('governorate_code'), E('governorate_code')?.value ? '' : W.wilaya],
          [mail, mail ? mailMsg(mail, true) : ''],
        ])
      },
      // «سجّل شركتك» (الشريك): الشركة، الصنف كي يكون مزوّد، المسؤول، الرقم، الإيميل اختياري، كلمة السرّ مرّتين؛
      // الفروع (BranchFields) بلا خانة غلطة: الخانة الأولى تتثبّت بكلام المتصفّح، والخادم يعاود يثبّت
      company: (form) => {
        const E = (n: string) => form.elements.namedItem(n) as Field | null
        const pass = E('password')
        const mail = E('email')
        const first = need([
          [E('company'), (E('company')?.value.trim().length ?? 0) >= 2 ? '' : W.company],
          [E('category'), E('category')?.value ? '' : W.category],
          [E('contact'), (E('contact')?.value.trim().length ?? 0) >= 2 ? '' : W.fullName],
          [E('phone'), E('phone') ? telMsg(E('phone')!) : ''],
          [mail, mail ? mailMsg(mail, true) : ''],
          [pass, !pass ? '' : pass.value.length > 72 ? W.passLong : pass.value.length >= 8 ? '' : pass.value ? W.passShort : W.pass0],
          [E('password2'), againMsg(form)],
        ])
        if (first) return first
        const branch = form.querySelector<HTMLInputElement>('#su-branches input[required]')
        if (branch && !branch.checkValidity()) {
          branch.reportValidity()
          return branch
        }
        return null
      },
      code: () => need([[boxes.find((b) => !b.value) || boxes[0], code().length === N ? '' : W.code(N)]]),
      email: (form) => {
        const mail = form.elements.namedItem('email') as Field | null
        return need([[mail, mail ? mailMsg(mail) : '']])
      },
    }
    $$<HTMLFormElement>('form[data-form]', stage).forEach((form) => (form.noValidate = true))
    // قبل React: غلطة هنا توقّف الإرسال (React ما يبعثش فورمولار defaultPrevented)
    stage.addEventListener(
      'submit',
      (e) => {
        const form = e.target as HTMLFormElement
        const check = CHECKS[form.dataset.form ?? '']
        if (!check) return
        const first = check(form)
        if (first) {
          e.preventDefault()
          first.focus()
        }
      },
      on,
    )

    /* الولاية: «الاختيار» متاع التصميم (picker.js) — الـ<select> يقعد في الصفحة مخبّي، والفورمولار يبعثو كيما قبل */
    const pickers: (() => void)[] = $$<HTMLElement>('[data-picker]', stage)
      .filter((el) => !el.parentElement?.closest('[data-picker]'))
      .map((el) => installPicker(el))

    /* الشاشة الأولى تدخل كيما الأخرين، والرابط #reset يحلّ «نسيت كلمة السرّ؟» طول */
    const first = curView()
    if (first) enter(first)
    art.read()
    const deep = location.hash.slice(1)
    if (deep === 'reset' && views.some((v) => v.dataset.view === deep)) show(deep)

    return () => {
      ac.abort()
      pickers.forEach((off) => off())
      clearTimeout(auto)
      timers.forEach((id) => {
        clearTimeout(id)
        clearInterval(id)
      })
    }
  }, [fr])
  return null
}
