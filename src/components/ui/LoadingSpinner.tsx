import { Loader2 } from 'lucide-react'

interface Props {
  className?: string
  size?: number
  label?: string
}

export function LoadingSpinner({ className = '', size = 20, label = 'Loading…' }: Props) {
  return (
    <div className={`flex items-center justify-center gap-2 text-slate-400 ${className}`} role="status">
      <Loader2 style={{ width: size, height: size }} className="animate-spin" />
      <span className="text-sm">{label}</span>
    </div>
  )
}

export function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <LoadingSpinner size={28} label="Loading…" />
    </div>
  )
}
