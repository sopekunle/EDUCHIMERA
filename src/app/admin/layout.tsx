import { redirect } from 'next/navigation'
import { requireAdmin } from '@/lib/auth/require-admin'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const auth = await requireAdmin()
  if (!auth.ok) {
    // 401 → sign in; 403 → back to their dashboard
    redirect(auth.status === 401 ? '/sign-in' : '/teacher/dashboard')
  }

  return (
    <div className="min-h-screen bg-navy-900 text-slate-100">
      <header className="border-b border-slate-800 bg-navy-800 px-6 py-3 flex items-center gap-4">
        <div className="text-sm font-bold text-slate-100">EduChimera Admin</div>
        <span className="badge bg-red-500/20 text-red-300 border border-red-500/30 text-xs">admin</span>
      </header>
      <main className="p-4 sm:p-6 max-w-4xl mx-auto">{children}</main>
    </div>
  )
}
