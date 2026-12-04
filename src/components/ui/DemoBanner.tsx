import { FlaskConical } from 'lucide-react'

interface Props {
  message?: string
}

export function DemoBanner({ message = 'This is seeded demo content for judges. It was not generated live.' }: Props) {
  return (
    <div className="flex items-center gap-2 bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs px-3 py-2 rounded-lg">
      <FlaskConical className="w-3.5 h-3.5 shrink-0" />
      <span>{message}</span>
    </div>
  )
}
