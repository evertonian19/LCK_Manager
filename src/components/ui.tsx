import type { ReactNode } from 'react'

export const Btn = ({ children, onClick, disabled, kind = 'primary', className = '' }: {
  children: ReactNode; onClick?: () => void; disabled?: boolean; kind?: 'primary' | 'ghost' | 'danger'; className?: string
}) => (
  <button
    onClick={onClick} disabled={disabled}
    className={`rounded-lg px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
      kind === 'primary' ? 'bg-sky-600 text-white hover:bg-sky-500' : kind === 'danger' ? 'bg-red-700 text-white hover:bg-red-600' : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
    } ${className}`}
  >
    {children}
  </button>
)
export const Card = ({ children, className = '', title }: { children: ReactNode; className?: string; title?: string }) => (
  <section className={`rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 ${className}`}>
    {title && <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-zinc-400">{title}</h2>}
    {children}
  </section>
)
export const fmtDur = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
export const k = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n))
