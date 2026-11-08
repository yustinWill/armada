import { useForm as useInertiaForm } from '@inertiajs/react'
import { useEffect, useRef } from 'react'

const at = (data: unknown, key: string) => key.split('.').reduce<unknown>((v, k) => (v as Record<string, unknown> | null | undefined)?.[k], data)

/**
 * Inertia's useForm, but a field's red error goes away as soon as that field is changed, not only at the next save.
 * The values the errors were given for are kept; an error whose field (dotted, e.g. "lines.2.qty") no longer
 * holds that value is cleared. An error on no field ("session") stays until the next save.
 */
export const useForm = ((...args: Parameters<typeof useInertiaForm>) => {
  const form = useInertiaForm(...args)
  const judged = useRef(form.data)
  useEffect(() => { judged.current = form.data }, [form.errors])
  useEffect(() => {
    const fixed = Object.keys(form.errors).filter(k => at(form.data, k) !== at(judged.current, k))
    if (fixed.length) form.clearErrors(...(fixed as never[]))
  }, [form.data])
  return form
}) as typeof useInertiaForm
