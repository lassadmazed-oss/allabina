import { Ic3d } from './Bits'

/** Nothing to show: a 3D icon, one sentence, and the action that fills the space (when there is one). */
export default function Empty({ ai = 'toolbox', title, text, action }: { ai?: string; title: React.ReactNode; text?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="ak-empty">
      <Ic3d name={ai} size={56} />
      <p className="ak-empty-t">{title}</p>
      {text ? <p className="ak-empty-s">{text}</p> : null}
      {action ? <div className="ak-empty-a">{action}</div> : null}
    </div>
  )
}
