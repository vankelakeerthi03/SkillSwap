import { useEffect, useRef, useState } from 'react'
import { Bot, Send, Sparkles, User, LoaderCircle } from 'lucide-react'
import { aiAssistantApi } from '../../services/aiAssistant'
import { extractApiError } from '../../services/api'

const suggestions = [
  'Find mentors who teach Python',
  'Show my upcoming bookings',
  'How can I join a learning room?',
  'Help me create a learning path',
]

export function AIChatPanel({ compact = false }) {
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: "Hi! I'm SkillSwap AI. 👋\n\nI can help you discover mentors, explore skills, understand bookings and learning rooms, and guide you around SkillSwap.\n\nAsk me anything in English or Telugu!",
    },
  ])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const bottomRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  const sendMessage = async (event) => {
    event?.preventDefault()
    const message = input.trim()

    if (!message || loading) return

    setInput('')
    setError('')
    setMessages((current) => [...current, { role: 'user', content: message }])
    setLoading(true)

    try {
      const response = await aiAssistantApi.chat(message)
      setMessages((current) => [
        ...current,
        {
          role: 'assistant',
          content: response.data.reply || 'I could not generate a response. Please try again.',
        },
      ])
    } catch (err) {
      setError(extractApiError(err, 'AI is temporarily unavailable. Please try again.'))
    } finally {
      setLoading(false)
      inputRef.current?.focus()
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-violet-400/20 bg-[#080d20]/95 shadow-2xl shadow-violet-950/30">
      <div className="flex items-center gap-3 border-b border-white/[0.08] bg-gradient-to-r from-violet-600/15 via-purple-500/10 to-pink-500/10 px-4 py-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-pink-500 shadow-lg shadow-violet-500/20">
          <Bot className="h-5 w-5 text-white" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-white">SkillSwap AI</p>
          <p className="text-[11px] text-emerald-300">Your learning companion</p>
        </div>
        <Sparkles className="h-5 w-5 text-pink-300" />
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        {messages.map((message, index) => (
          <div
            key={`${index}-${message.role}`}
            className={`flex items-start gap-2.5 ${
              message.role === 'user' ? 'flex-row-reverse' : ''
            }`}
          >
            <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
              message.role === 'user'
                ? 'bg-violet-500/20 text-violet-200'
                : 'bg-gradient-to-br from-violet-500/30 to-pink-500/30 text-pink-200'
            }`}>
              {message.role === 'user' ? <User size={16} /> : <Bot size={17} />}
            </div>
            <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-3 text-sm leading-6 ${
              message.role === 'user'
                ? 'rounded-tr-sm bg-violet-600/80 text-white'
                : 'rounded-tl-sm border border-white/[0.07] bg-white/[0.045] text-slate-200'
            }`}>
              {message.content}
            </div>
          </div>
        ))}

        {messages.length === 1 && (
          <div className="mt-1 space-y-2">
            <p className="text-xs font-semibold text-slate-500">TRY ASKING</p>
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => {
                  setInput(suggestion)
                  inputRef.current?.focus()
                }}
                className="block w-full rounded-xl border border-violet-400/15 bg-violet-500/[0.06] px-3 py-2.5 text-left text-xs text-slate-300 transition hover:border-pink-400/30 hover:bg-violet-500/10 hover:text-white"
              >
                {suggestion}
              </button>
            ))}
          </div>
        )}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-violet-300">
            <LoaderCircle className="h-4 w-4 animate-spin" />
            SkillSwap AI is thinking...
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-400/20 bg-red-500/10 p-3 text-xs text-red-200">
            {error}
            <button
              type="button"
              onClick={() => setError('')}
              className="ml-2 underline"
            >
              Dismiss
            </button>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      <form onSubmit={sendMessage} className="border-t border-white/[0.08] bg-[#070b19] p-3">
        <div className="flex items-end gap-2 rounded-2xl border border-violet-400/20 bg-white/[0.04] p-2 focus-within:border-violet-400/50">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                sendMessage()
              }
            }}
            rows={1}
            maxLength={4000}
            placeholder="Ask SkillSwap AI anything..."
            className="max-h-28 min-h-10 flex-1 resize-y bg-transparent px-2 py-2 text-sm text-white outline-none placeholder:text-slate-500"
          />
          <button
            type="submit"
            disabled={!input.trim() || loading}
            aria-label="Send message"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-pink-500 text-white shadow-lg shadow-violet-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {loading
              ? <LoaderCircle className="h-4 w-4 animate-spin" />
              : <Send className="h-4 w-4" />}
          </button>
        </div>
        <p className="mt-2 text-center text-[10px] text-slate-600">
          SkillSwap AI can make mistakes. Verify important information.
        </p>
      </form>
    </div>
  )
}
