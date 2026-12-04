import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { StudentNav } from '@/components/student/StudentNav'

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/sign-in')

  const { data: profile } = await supabase
    .from('profiles').select('role').eq('id', user.id).single()

  if (profile?.role !== 'student') redirect('/teacher/dashboard')

  return (
    <div className="min-h-screen bg-navy-900 flex flex-col">
      <StudentNav />
      <main className="flex-1">{children}</main>
    </div>
  )
}
