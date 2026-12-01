import type { ReactNode } from 'react'

export const Btn = ({ children, onClick, disabled, kind = 'primary', className = '' }: {
  children: ReactNode; onClick?: () => void; disabled?: boolean; kind?: 'primary' | 'ghost' | 'danger'; className?: string
}) => (
  <button onClick={onClick} disabled={disabled} className={`lol-sbtn ${kind === 'primary' ? 'primary' : kind === 'danger' ? 'danger' : ''} ${className}`}>
    {children}
  </button>
)
export const Card = ({ children, className = '', title }: { children: ReactNode; className?: string; title?: string }) => (
  <section className={`lol-card ${className}`}>
    {title && <h2>{title}</h2>}
    {children}
  </section>
)
export const fmtDur = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
export const k = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n))
