// Thin React wrappers over the pm- design system classes
// (public/design/css/pawmap-components.css). Keep markup identical to the
// styleguide so the design session's updates flow straight through.
import { forwardRef, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { signedUrl } from '../lib/supabase'

const cx = (...c) => c.filter(Boolean).join(' ')

export function Icon({ name, className, label, ...rest }) {
  return (
    <svg className={cx('pm-icon', className)} aria-hidden={label ? undefined : true} role={label ? 'img' : undefined} aria-label={label} {...rest}>
      <use href={`/design/icons.svg#${name}`} />
    </svg>
  )
}

/** variant: primary (default) | sun | pink | teal | ghost | danger | sunset | alt */
export const Button = forwardRef(function Button(
  { variant, size, block, icon, iconOnly, busy, to, className, children, type = 'button', ...rest },
  ref,
) {
  const cls = cx(
    'pm-btn',
    variant && `pm-btn--${variant}`,
    size && `pm-btn--${size}`,
    block && 'pm-btn--block',
    iconOnly && 'pm-btn--icon',
    busy && 'is-busy',
    className,
  )
  const content = (
    <>
      {icon && <Icon name={icon} />}
      {busy ? (
        <span className="pm-loader-hop" role="img" aria-label="Working">
          <span />
          <span />
          <span />
        </span>
      ) : (
        children
      )}
    </>
  )
  if (to) {
    return (
      <Link ref={ref} to={to} className={cls} {...rest}>
        {content}
      </Link>
    )
  }
  return (
    <button ref={ref} type={type} className={cls} disabled={busy || rest.disabled} {...rest}>
      {content}
    </button>
  )
})

/** status: lost | found | sighting | injured | urgent | litter | resolved | evidence */
export function Chip({ status, solid, icon, children, className }) {
  return (
    <span className={cx('pm-chip', status && `pm-chip--${status}`, solid && 'pm-chip--solid', className)}>
      {icon && <Icon name={icon} />}
      {children}
    </span>
  )
}

export function Card({ as: As = 'div', variant, interactive, className, children, ...rest }) {
  return (
    <As className={cx('pm-card', variant && `pm-card--${variant}`, interactive && 'pm-card--interactive', className)} {...rest}>
      {children}
    </As>
  )
}

export function Field({ label, optional, help, error, htmlFor, children, className }) {
  return (
    <div className={cx('pm-field', error && 'pm-field--error', className)}>
      {label && (
        <label className="pm-label" htmlFor={htmlFor}>
          {label} {optional && <span className="pm-optional">(optional)</span>}
        </label>
      )}
      {children}
      {(error || help) && <p className="pm-help">{error || help}</p>}
    </div>
  )
}

export const Input = forwardRef(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cx('pm-input', className)} {...rest} />
})
export const Textarea = forwardRef(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cx('pm-textarea', className)} {...rest} />
})
export const Select = forwardRef(function Select({ className, children, ...rest }, ref) {
  return (
    <select ref={ref} className={cx('pm-select', className)} {...rest}>
      {children}
    </select>
  )
})

export function Check({ label, ...rest }) {
  return (
    <label className="pm-check">
      <input type="checkbox" {...rest} />
      {label}
    </label>
  )
}

/** options: [{value, label, status?}] */
export function Segmented({ legend, name, value, onChange, options, className }) {
  return (
    <fieldset className={cx('pm-segmented', className)}>
      {legend && <legend className="pm-label">{legend}</legend>}
      <div className="pm-segmented__options">
        {options.map((o) => (
          <label key={o.value} data-status={o.status}>
            <input type="radio" name={name} checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Native <dialog> bottom sheet (centred modal from 768px). */
export function Sheet({ open, onClose, title, children, footer, labelledBy = 'sheet-title' }) {
  const ref = useRef(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      className="pm-sheet"
      aria-labelledby={labelledBy}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose?.()}
    >
      <div className="pm-sheet__header">
        <h2 className="pm-h3" id={labelledBy}>
          {title}
        </h2>
        <Button variant="ghost" iconOnly size="sm" icon="close" aria-label="Close" onClick={onClose} />
      </div>
      <div className="pm-sheet__body pm-stack">{children}</div>
      {footer && <div className="pm-sheet__footer">{footer}</div>}
    </dialog>
  )
}

export function Alert({ kind, icon = 'paw', children, className }) {
  return (
    <div className={cx('pm-alert', kind && `pm-alert--${kind}`, className)} role={kind === 'error' ? 'alert' : undefined}>
      <Icon name={icon} />
      <div>{children}</div>
    </div>
  )
}

export function Empty({ title, children, note, action, icon = 'paw', sleepy = true }) {
  return (
    <div className="pm-card pm-empty">
      <div className="pm-empty__art">
        <Icon name={icon} />
        {sleepy && (
          <span className="pm-zzz" aria-hidden="true">
            <span>z</span>
            <span>z</span>
            <span>z</span>
          </span>
        )}
      </div>
      <h3 className="pm-h3">{title}</h3>
      {children && <p className="pm-muted" style={{ maxWidth: '36ch' }}>{children}</p>}
      {note && <p className="pm-note">{note}</p>}
      {action}
    </div>
  )
}

export function Loading({ label = 'Loading', kind = 'paws' }) {
  if (kind === 'pin') {
    return (
      <span className="pm-loader-pin" role="img" aria-label={label}>
        <span>
          <span className="pm-shape pm-shape--pin" />
        </span>
      </span>
    )
  }
  return (
    <div className="pm-loading-block">
      <span className="pm-loader-paws" role="img" aria-label={label}>
        <span />
        <span />
        <span />
        <span />
      </span>
    </div>
  )
}

export function Skeleton({ lines = 3 }) {
  return (
    <div className="pm-card pm-stack" aria-hidden="true">
      <div className="pm-skeleton pm-skeleton--title" />
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="pm-skeleton pm-skeleton--text" />
      ))}
    </div>
  )
}

export function ErrorBox({ error, retry }) {
  if (!error) return null
  return (
    <Alert kind="error" icon="alert">
      <span>{error.message || String(error)}</span>
      {retry && (
        <Button size="sm" variant="ghost" onClick={retry} style={{ marginInlineStart: 8 }}>
          Try again
        </Button>
      )}
    </Alert>
  )
}

/** The Safe Streets meter: sunset bands with a marker at the 70% target. */
export function Meter({ label, value, target, caption, tone }) {
  const v = value == null ? null : Math.max(0, Math.min(100, Number(value)))
  return (
    <div className={cx('pm-meter', tone && `pm-meter--${tone}`)}>
      <div className="pm-meter__row">
        <span className="pm-meter__label">{label}</span>
        <span className="pm-meter__value">{v == null ? 'Not measured' : `${Math.round(v)}%`}</span>
      </div>
      <div
        className="pm-progress pm-meter__bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={v ?? undefined}
        aria-label={label}
      >
        <span style={{ '--pm-progress': `${v ?? 0}%` }} />
        {target != null && <i className="pm-meter__target" style={{ left: `${target}%` }} title={`Target ${target}%`} />}
      </div>
      {caption && <p className="pm-caption pm-muted">{caption}</p>}
    </div>
  )
}

export function Stat({ value, label, icon }) {
  return (
    <div className="pm-stat">
      {icon && <Icon name={icon} />}
      <b className="pm-stat__value">{value ?? '—'}</b>
      <span className="pm-stat__label">{label}</span>
    </div>
  )
}

/** Private photo, blurred until tapped when it may be distressing. */
export function Photo({ path, graphic, alt = 'Report photo', hideGraphic = true, onReveal }) {
  const [url, setUrl] = useState(null)
  const [shown, setShown] = useState(!graphic || !hideGraphic)
  useEffect(() => {
    let live = true
    signedUrl(path).then((u) => live && setUrl(u))
    return () => {
      live = false
    }
  }, [path])
  if (!url) return <div className="pm-photo pm-skeleton pm-skeleton--media" />
  return (
    <div className={cx('pm-photo', !shown && 'is-blurred')}>
      <img src={url} alt={alt} loading="lazy" />
      {!shown && (
        <button
          type="button"
          className="pm-photo__reveal"
          onClick={() => {
            setShown(true)
            onReveal?.()
          }}
        >
          <Icon name="eye-off" />
          This photo may be upsetting. Tap to show.
        </button>
      )}
    </div>
  )
}

export function PageHeader({ eyebrow, title, children, actions }) {
  return (
    <header className="pm-page-header">
      <div className="pm-stack" style={{ '--pm-stack-gap': 'var(--pm-space-2)' }}>
        {eyebrow && <span className="pm-caption">{eyebrow}</span>}
        <h1 className="pm-h2">{title}</h1>
        {children && <p className="pm-muted">{children}</p>}
      </div>
      {actions && <div className="pm-cluster">{actions}</div>}
    </header>
  )
}

export function Page({ children, narrow, className }) {
  return <main className={cx('pm-page pm-container', narrow && 'pm-page--narrow', className)}>{children}</main>
}

export { cx }
