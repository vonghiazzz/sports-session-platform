import { useId, useState, type ReactNode } from 'react'
import './CollapsibleSection.css'

/** Preserve mounted form state and accessible region/heading semantics. */
export function CollapsibleSection({ className = '', id, labelledBy, label, heading, summary, children }: {
  readonly className?: string
  readonly id?: string
  readonly labelledBy?: string
  readonly label: string
  readonly heading: ReactNode
  readonly summary?: ReactNode
  readonly children: ReactNode
}) {
  const [expanded, setExpanded] = useState(true)
  const bodyId = useId()
  return (
    <section id={id} className={`${className} section-disclosure`}
      aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : label} data-expanded={expanded}>
      <div className="section-disclosure-header">
        <div className="section-disclosure-heading">
          {heading}
          {!expanded && summary && <div className="section-disclosure-summary">{summary}</div>}
        </div>
        <button type="button" className="section-disclosure-toggle"
          aria-label={`${expanded ? 'Thu gọn' : 'Mở rộng'} ${label}`}
          aria-expanded={expanded} aria-controls={bodyId} onClick={() => setExpanded(value => !value)}>
          <span aria-hidden="true" className="section-disclosure-chevron" />
        </button>
      </div>
      <div id={bodyId} className="section-disclosure-content" hidden={!expanded}>{children}</div>
    </section>
  )
}
