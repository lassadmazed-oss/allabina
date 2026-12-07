/**
 * Form rows of the admin kit: one label, one field, one line of help. One column on a phone, two on a wide screen;
 * `wide` takes the whole line (a note, an address). Plain server components: the form posts to a server action.
 * The submit button with its "saving…" state is <Submit> (Submit.tsx, a client part).
 */

export function FormGrid({ children }: { children: React.ReactNode }) {
  return <div className="ak-form-grid">{children}</div>
}

export function Field({
  label,
  hint,
  error,
  required,
  optional,
  wide,
  htmlFor,
  children,
}: {
  label: React.ReactNode
  hint?: React.ReactNode
  error?: React.ReactNode
  /** shows a small "required" mark; the input itself still needs `required` */
  required?: string
  optional?: string
  wide?: boolean
  /** the input's id; without it the label wraps the field */
  htmlFor?: string
  children: React.ReactNode
}) {
  const head = (
    <span className="ak-field-l">
      {label}
      {required ? <em className="ak-field-req">{required}</em> : optional ? <em>{optional}</em> : null}
    </span>
  )
  return (
    <div className={`ak-field${wide ? ' ak-field--wide' : ''}${error ? ' ak-field--bad' : ''}`}>
      {htmlFor ? (
        <>
          <label htmlFor={htmlFor}>{head}</label>
          {children}
        </>
      ) : (
        <label>
          {head}
          {children}
        </label>
      )}
      {error ? (
        <span className="ak-field-err" role="alert">
          {error}
        </span>
      ) : hint ? (
        <span className="ak-field-h">{hint}</span>
      ) : null}
    </div>
  )
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`ak-input ${props.className ?? ''}`} />
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`ak-input ${props.className ?? ''}`} />
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={3} {...props} className={`ak-input ak-textarea ${props.className ?? ''}`} />
}

/** the buttons at the end of a form: the main one first (it sits at the start of the line) */
export function FormActions({ children }: { children: React.ReactNode }) {
  return <div className="ak-form-act">{children}</div>
}

/** a choice between a few options as pills (radio buttons): faster than a select when there are 2 to 5 options */
export function Choice({ name, options, value, label }: { name: string; options: readonly { value: string; label: string }[]; value?: string; label: string }) {
  return (
    <fieldset className="ak-choice">
      <legend className="sr-only">{label}</legend>
      {options.map((o) => (
        <label key={o.value}>
          <input type="radio" name={name} value={o.value} defaultChecked={o.value === value} />
          <span>{o.label}</span>
        </label>
      ))}
    </fieldset>
  )
}
