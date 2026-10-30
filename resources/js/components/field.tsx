import { cloneElement, isValidElement, type ReactElement, type ReactNode, useId } from 'react'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

/**
 * A labelled form control with its validation message underneath. The label is linked to the control (clicking it
 * focuses the field, screen readers read it, tests find the field by its label) and the message is announced with it.
 */
export function Field({ label, error, hint, required, className, children }: {
  label: string
  error?: string
  hint?: ReactNode
  required?: boolean
  className?: string
  children: ReactNode
}) {
  const id = useId()
  const messageId = `${id}-message`
  const control = isValidElement(children) && !(children.props as { id?: string }).id
    ? cloneElement(children as ReactElement<Record<string, unknown>>, { id, 'aria-describedby': error || hint ? messageId : undefined })
    : children

  return (
    <div className={cn('grid content-start gap-1.5', className)}>
      {label && (
        <Label htmlFor={id}>
          {label}
          {required && <span className="text-destructive">*</span>}
        </Label>
      )}
      {control}
      {error ? <p id={messageId} className="text-xs text-destructive">{error}</p> : hint ? <p id={messageId} className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}
