import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Bot, MessageCircle, X } from 'lucide-react'
import { AIChatPanel } from './ai/AIChatPanel'

export function AIChatWidget() {
  const [open, setOpen] = useState(false)

  return (
    <div className="fixed bottom-5 right-5 z-[60]">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            className="mb-4 flex h-[min(590px,calc(100dvh-120px))] w-[min(390px,calc(100vw-32px))] flex-col"
          >
            <AIChatPanel compact />
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-label={open ? 'Close SkillSwap AI' : 'Open SkillSwap AI'}
          className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/20 bg-gradient-to-br from-violet-600 via-purple-600 to-pink-500 text-white shadow-2xl shadow-violet-900/50 transition hover:scale-105 hover:brightness-110"
        >
          {open ? <X className="h-6 w-6" /> : <Bot className="h-7 w-7" />}
        </button>
      </div>
    </div>
  )
}
