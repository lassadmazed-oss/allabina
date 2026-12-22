'use client'

import { useRef, type ReactNode } from 'react'
import { iconHref } from '@/components/ds/sprite-url'

/**
 * A button and its popup (Saif 22/12/2026: «reduce text a lot … keep the details as buttons that show popups»). The details
 * are drawn on the server and stay in the page; the browser's own <dialog> keeps the focus inside and closes with Escape.
 */
export default function EcoPopup({ id, label, title, close, className, children }: { id: string; label: ReactNode; title: string; close: string; className: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const open = () => {
    ref.current?.showModal()
    document.documentElement.classList.add('md-lock')
  }
  const shut = () => ref.current?.close()
  return (
    <>
      <button type="button" className={className} aria-haspopup="dialog" data-pop={id} onClick={open}>
        {label}
      </button>
      <dialog
        ref={ref}
        id={id}
        className="mx-pop"
        aria-labelledby={`${id}-h`}
        onClose={() => document.documentElement.classList.remove('md-lock')}
        onClick={(e) => e.target === ref.current && shut()}
      >
        <div className="mx-pop-in">
          <header className="mx-pop-head">
            <h2 id={`${id}-h`}>{title}</h2>
            <button type="button" className="mx-pop-x" aria-label={close} onClick={shut}>
              <svg className="i" aria-hidden="true">
                <use href={iconHref('close')} />
              </svg>
            </button>
          </header>
          {children}
        </div>
      </dialog>
    </>
  )
}
