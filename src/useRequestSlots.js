import { useEffect, useRef } from 'react'
import { createRequestSlots } from './requests.js'

/**
 * Request slots for a controller (see requests.js): `start(key)` aborts the
 * request before it in that place; unmounting aborts every one still asking.
 */
export function useRequestSlots() {
  const ref = useRef(null)
  if (!ref.current) ref.current = createRequestSlots()
  useEffect(() => () => ref.current.abortAll(), [])
  return ref.current
}
