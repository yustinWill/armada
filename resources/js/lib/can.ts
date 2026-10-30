import { usePage } from '@inertiajs/react'
import type { Ability, SharedProps } from '@/types'

/** can('approve'): whether the user's role may do it in this company. Hide what it can't; the server refuses it anyway. */
export const useCan = () => {
  const { can } = usePage<SharedProps>().props
  return (ability: Ability) => can.includes(ability)
}
