import { motion } from 'framer-motion'

export function AmbientBackground() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <motion.div
        animate={{ x: [0, 28, -12, 0], y: [0, -20, 18, 0] }}
        transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -left-28 top-12 h-[420px] w-[420px] rounded-full bg-purple-700/20 blur-[110px]"
      />
      <motion.div
        animate={{ x: [0, -24, 16, 0], y: [0, 26, -14, 0] }}
        transition={{ duration: 26, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -right-24 top-1/3 h-[380px] w-[380px] rounded-full bg-pink-600/15 blur-[110px]"
      />
      <motion.div
        animate={{ x: [0, 18, -18, 0], y: [0, -16, 12, 0] }}
        transition={{ duration: 28, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute bottom-0 left-1/3 h-[360px] w-[360px] rounded-full bg-indigo-700/18 blur-[120px]"
      />
    </div>
  )
}
