import { createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import Link from 'next/link'
import { ChevronRight, BookOpen } from 'lucide-react'
import { DemoBanner } from '@/components/ui/DemoBanner'
import { lessonQuizCardState } from '@/lib/quiz/lesson-quiz-card'

function getYouTubeId(url: string) {
  const m = url.match(/(?:v=|youtu\.be\/)([A-Za-z0-9_-]{11})/)
  return m?.[1]
}

export default async function StudentLessonPage({ params }: { params: { id: string } }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/sign-in')

  const { data: lesson } = await supabase
    .from('lessons')
    .select('*, classes!inner(name, teacher_id)')
    .eq('id', params.id)
    .eq('status', 'published')
    .single()

  if (!lesson) notFound()

  // Verify enrollment
  const { data: enrollment } = await supabase
    .from('enrollments')
    .select('class_id')
    .eq('class_id', lesson.class_id)
    .eq('student_id', user.id)
    .maybeSingle()

  if (!enrollment) redirect('/student/dashboard')

  // Get assessment if exists, plus question count so we can grey out "Start Quiz"
  // when the teacher hasn't generated questions yet.
  const { data: assessmentRaw } = await supabase
    .from('assessments').select('id, questions(count)').eq('lesson_id', params.id).maybeSingle()
  const assessment = assessmentRaw
    ? { id: assessmentRaw.id, questionCount: (assessmentRaw.questions as unknown as { count: number }[])[0]?.count ?? 0 }
    : null

  // Get previous attempt
  const { data: attempt } = assessment
    ? await supabase.from('attempts')
        .select('id, status, score_pct')
        .eq('assessment_id', assessment.id)
        .eq('student_id', user.id)
        .maybeSingle()
    : { data: null }

  const isYT = lesson.video_url && lesson.video_type === 'youtube'
  const ytId = lesson.video_url ? getYouTubeId(lesson.video_url) : null
  const quizCardState = lessonQuizCardState({ assessment, attempt })

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto">
      <Link href="/student/dashboard" className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-slate-200 mb-4">
        ← Dashboard
      </Link>

      {lesson.is_demo && <div className="mb-4"><DemoBanner /></div>}

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-100 mb-1">{lesson.title}</h1>
        <p className="text-slate-500 text-sm">{(lesson.classes as { name: string }).name} · {lesson.level} · {lesson.subject}</p>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        {/* Main content */}
        <div className="md:col-span-2 space-y-6">
          {/* Video */}
          {lesson.video_url && (
            <div className="card p-0 overflow-hidden">
              {isYT && ytId ? (
                <div className="aspect-video">
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${ytId}`}
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    title={lesson.title}
                  />
                </div>
              ) : (
                <div className="aspect-video bg-navy-900 flex items-center justify-center">
                  <video controls className="max-h-full max-w-full" src={lesson.video_url}>
                    Your browser does not support HTML5 video.
                  </video>
                </div>
              )}
            </div>
          )}

          {/* Notes */}
          {lesson.pasted_text && (
            <div className="card">
              <h2 className="font-semibold text-slate-100 mb-3 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-indigo-400" /> Lesson Notes
              </h2>
              <div className="text-slate-300 text-sm leading-relaxed whitespace-pre-wrap max-h-96 overflow-y-auto pr-2">
                {lesson.pasted_text}
              </div>
            </div>
          )}

          {/* Description / summary */}
          {lesson.description && (
            <div className="card">
              <h2 className="font-semibold text-slate-100 mb-2">Summary</h2>
              <p className="text-slate-400 text-sm leading-relaxed">{lesson.description}</p>
            </div>
          )}

          {/* Objectives */}
          {lesson.objectives?.length > 0 && (
            <div className="card">
              <h2 className="font-semibold text-slate-100 mb-3">Learning Objectives</h2>
              <ul className="space-y-2">
                {(lesson.objectives as string[]).map((obj, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-slate-300">
                    <span className="w-5 h-5 rounded-full bg-indigo-500/20 text-indigo-400 text-xs flex items-center justify-center shrink-0 mt-0.5">{i + 1}</span>
                    {obj}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          {/* Quiz card */}
          {quizCardState && (
            <div className="card">
              <h3 className="font-semibold text-slate-100 mb-2 text-sm">Assessment</h3>
              {quizCardState === 'submitted' || quizCardState === 'expired' ? (
                <div className="space-y-3">
                  <div className="text-center py-3">
                    <div className="text-3xl font-bold text-teal-400">{attempt!.score_pct}%</div>
                    <div className="text-xs text-slate-500 mt-1">
                      {quizCardState === 'expired' ? 'Time expired — score 0%' : 'Your score'}
                    </div>
                  </div>
                  <Link
                    href={`/student/results/${attempt!.id}`}
                    className="btn-secondary w-full text-center text-sm flex items-center justify-center gap-1"
                  >
                    View Results <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                  {quizCardState === 'submitted' && (
                    <Link
                      href={`/student/results/${attempt!.id}?tab=gap`}
                      className="text-xs text-teal-400 hover:text-teal-300 flex items-center justify-center gap-1"
                    >
                      Learning Gap Analysis
                    </Link>
                  )}
                </div>
              ) : quizCardState === 'no_questions' ? (
                <div className="text-center py-3 text-slate-500 text-xs">
                  No questions yet. Check back after your teacher generates them.
                </div>
              ) : (
                <Link
                  href={`/student/quiz/${assessment!.id}`}
                  className="btn-primary w-full text-center text-sm flex items-center justify-center gap-1"
                >
                  Start Quiz <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
