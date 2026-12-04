import { createClient } from '@/lib/supabase/server'
import { TeacherDashboardClient } from './TeacherDashboardClient'

export default async function TeacherDashboard() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: profile } = await supabase
    .from('profiles').select('full_name').eq('id', user!.id).single()

  const { data: classes, error: classesError } = await supabase
    .from('classes')
    .select('id, name, level, subject, created_at')
    .eq('teacher_id', user!.id)
    .order('created_at')
  if (classesError) throw new Error('Failed to load your classes.')

  const classIds = (classes ?? []).map((c: { id: string }) => c.id)

  // All lessons (for counts) and recent 10 (for the list)
  const { data: allLessons, error: lessonsError } = classIds.length
    ? await supabase
        .from('lessons')
        .select('id, status, class_id')
        .in('class_id', classIds)
    : { data: [], error: null }
  if (lessonsError) throw new Error('Failed to load your lessons.')

  const { data: recentLessons } = classIds.length
    ? await supabase
        .from('lessons')
        .select('id, title, status, is_demo, updated_at, class_id')
        .in('class_id', classIds)
        .order('updated_at', { ascending: false })
        .limit(10)
    : { data: [] }

  // Count lessons per class
  const countByClass: Record<string, number> = {}
  for (const l of allLessons ?? []) {
    const lesson = l as { class_id: string }
    countByClass[lesson.class_id] = (countByClass[lesson.class_id] ?? 0) + 1
  }

  type ClassRow = { id: string; name: string; level: string; subject: string; created_at: string }
  const enrichedClasses = (classes ?? []).map((c: ClassRow) => ({
    ...c,
    lesson_count: countByClass[c.id] ?? 0,
  }))

  const publishedCount = (allLessons ?? []).filter(
    (l: { status: string }) => l.status === 'published'
  ).length
  const draftCount = (allLessons ?? []).filter(
    (l: { status: string }) => l.status === 'draft'
  ).length

  return (
    <TeacherDashboardClient
      teacherName={profile?.full_name ?? ''}
      classes={enrichedClasses}
      lessons={recentLessons ?? []}
      totalLessons={(allLessons ?? []).length}
      publishedCount={publishedCount}
      draftCount={draftCount}
    />
  )
}
