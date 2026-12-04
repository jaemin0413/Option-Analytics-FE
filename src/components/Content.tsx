import { useId, useState, type ReactNode } from 'react'
import { copy, t, type CopyKey, type CopyVars } from '../copy'
type Topic<Key> = Key extends `tip.${infer Name}.simple` ? Name : never
export function Tip({ topic, vars }: { topic: Topic<CopyKey>; vars?: CopyVars }) {
  return <details className="inline-tip"><summary aria-label={t('tip.open')}>?</summary><div className="tip-body"><p>{t(`tip.${topic}.simple`, vars)}</p><details><summary>?</summary><p className="small">{t(`tip.${topic}.detail`, vars)}</p></details></div></details>
}
export function Message({ id, vars, className }: { id: CopyKey; vars?: CopyVars; className?: string }) {
  return <span className={(className ?? '') + (copy[id].startsWith('⟦') ? ' copy-placeholder' : '')}>{t(id, vars)}</span>
}
export function Heading({ title, tip, vars, level = 2 }: { title: ReactNode; tip?: Topic<CopyKey>; vars?: CopyVars; level?: 1 | 2 }) {
  const [open, setOpen] = useState(false)
  const id = useId(), Tag = level === 1 ? 'h1' : 'h2'
  return <div className="section-heading" onKeyDown={event => { if (event.key === 'Escape') setOpen(false) }}>
    <div className="row heading-row"><Tag>{title}</Tag>{tip && <button className="tip-toggle" type="button" aria-label={t('tip.open')}
      aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>?</button>}</div>
    {tip && <div className="tip-body" hidden={!open} id={id}><p>{t(`tip.${tip}.simple`, vars)}</p><details><summary>?</summary><p className="small">{t(`tip.${tip}.detail`, vars)}</p></details></div>}
  </div>
}
