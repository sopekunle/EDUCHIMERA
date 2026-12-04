'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Brain, LogOut } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

export function StudentNav() {
  const router = useRouter()
  async function handleSignOut() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/sign-in')
  }

  return (
    <header className="border-b border-slate-800 bg-navy-800 px-6 py-3 flex items-center justify-between">
      <Link href="/student/dashboard" className="flex items-center gap-2">
        <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-teal-500 to-indigo-600 flex items-center justify-center">
          <Brain className="w-3.5 h-3.5 text-white" />
        </div>
        <span className="font-bold text-sm">EduChimera</span>
        <span className="text-xs text-teal-400 ml-1">Student</span>
      </Link>
      <button onClick={handleSignOut} className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-300 transition-colors">
        <LogOut className="w-4 h-4" /> Sign out
      </button>
    </header>
  )
}
