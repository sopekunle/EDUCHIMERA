import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { TeacherSidebar } from '@/components/teacher/TeacherSidebar'

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/sign-in')

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'teacher') redirect('/student/dashboard')

  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-navy-900">
      <TeacherSidebar />
      <main className="flex-1 overflow-auto">
        {children}
      </main>
    </div>
  )
}
