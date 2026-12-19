import { portalNames, type Portal } from '../hooks/usePageTitle'
import '../styles.css'

export function PortalBrand({ portal }: { portal: Portal }) {
  return <p className="app-brand">{portalNames[portal]}</p>
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? <small id={id} className="field-error" role="alert">{message}</small> : null
}
