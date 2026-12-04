import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { BookOpen, ChevronRight, FlaskConical } from 'lucide-react'
import { EmptyState } from '@/components/ui/EmptyState'

export default async function StudentDashboard() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: profile } = await supabase.from('profiles').select('full_name').eq('id', user!.id).single()

  // Get enrolled classes
  const { data: enrollments } = await supabase
    .from('enrollments').select('class_id').eq('student_id', user!.id)
  const classIds = enrollments?.map((e) => e.class_id) ?? []

  // Get published lessons for enrolled classes
  const { data: lessons } = classIds.length
    ? await supabase
        .from('lessons')
        .select('id, title, subject, level, description, is_demo, class_id, classes(name)')
        .in('class_id', classIds)
        .eq('status', 'published')
        .order('updated_at', { ascending: false })
    : { data: [] }

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-100">
          Welcome back, {profile?.full_name?.split(' ')[0] ?? 'Student'} 👋
        </h1>
        <p className="text-slate-400 text-sm mt-1">Your published lessons are ready to study.</p>
      </div>

      <h2 className="text-base font-semibold text-slate-200 mb-4">My Lessons</h2>

      {!lessons?.length ? (
        <EmptyState
          icon={BookOpen}
          title="No lessons yet"
          description="You're not enrolled in any classes, or your teacher hasn't published lessons yet. Contact your teacher to get enrolled."
        />
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {lessons.map((lesson) => (
            <Link
              key={lesson.id}
              href={`/student/lessons/${lesson.id}`}
              className="card hover:border-slate-700 transition-colors group flex flex-col gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-slate-100 text-sm flex items-center gap-2">
                    {lesson.title}
                    {lesson.is_demo && <FlaskConical className="w-3 h-3 text-amber-400 shrink-0" />}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {(lesson.classes as unknown as { name: string } | null)?.name} · {lesson.level} · {lesson.subject}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-slate-400 shrink-0 mt-0.5" />
              </div>
              {lesson.description && (
                <p className="text-xs text-slate-500 line-clamp-2">{lesson.description}</p>
              )}
              <div className="flex gap-2 mt-1">
                <span className="badge-teal">Published</span>
                <span className="badge-indigo">{lesson.level}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
