import { useCallback, useEffect, useRef } from 'react'
import { useEditor } from '../store'

/**
 * Slider / fader sürüklemelerini tek bir geri alma adımına gruplar.
 * İlk değişiklikte mevcut proje anlık görüntüsü geçmişe eklenir; pointer bırakma,
 * tuş bırakma veya odak kaybına kadar sonraki değişiklikler kayıt üretmez.
 */
export function useLiveHistory() {
  const active = useRef(false)
  const cleanup = useRef<(() => void) | null>(null)

  useEffect(
    () => () => {
      cleanup.current?.()
      cleanup.current = null
      active.current = false
    },
    [],
  )

  const end = useCallback(() => {
    cleanup.current?.()
    cleanup.current = null
    active.current = false
  }, [])

  const begin = useCallback(() => {
    if (active.current) return
    active.current = true
    useEditor.getState().pushHistory(true)
    const finish = () => {
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
      cleanup.current = null
      active.current = false
    }
    cleanup.current = finish
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
  }, [])

  return { begin, end }
}
