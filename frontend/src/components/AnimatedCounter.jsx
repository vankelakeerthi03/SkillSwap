import { useEffect, useState } from 'react'

export function AnimatedCounter({ value = 0, duration = 900 }) {
  const [display, setDisplay] = useState(0)

  useEffect(() => {
    const target = Number.isFinite(Number(value)) ? Number(value) : 0
    const startTime = performance.now()
    let frameId

    const tick = (now) => {
      const progress = Math.min((now - startTime) / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      setDisplay(Math.round(target * eased))
      if (progress < 1) {
        frameId = requestAnimationFrame(tick)
      }
    }

    frameId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frameId)
  }, [value, duration])

  return <span>{display.toLocaleString()}</span>
}
