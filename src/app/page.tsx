import Link from 'next/link'
import { BookOpen, Brain, BarChart3, ChevronRight } from 'lucide-react'

export default function HomePage() {
  const isDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE === 'true'

  return (
    <main className="min-h-screen bg-navy-900 flex flex-col">
      {/* Demo banner */}
      {isDemoMode && (
        <div className="bg-amber-500/10 border-b border-amber-500/20 text-amber-300 text-xs text-center py-2 px-4">
          🧪 <strong>Demo Mode</strong> — Running with seeded data. Configure Supabase + AI credentials to enable full functionality.
        </div>
      )}

      {/* Nav */}
      <nav className="border-b border-slate-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center">
            <Brain className="w-4 h-4 text-white" />
          </div>
          <span className="font-bold text-lg tracking-tight">EduChimera</span>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/sign-in" className="btn-ghost text-sm">Sign in</Link>
          <Link href="/sign-up" className="btn-primary text-sm">Get started</Link>
        </div>
      </nav>

      {/* Hero */}
      <section className="flex-1 flex flex-col items-center justify-center px-6 py-20 text-center">
        <div className="inline-flex items-center gap-2 bg-indigo-500/10 border border-indigo-500/30 rounded-full px-4 py-1.5 text-indigo-300 text-sm mb-8">
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
          Built for Nigerian secondary schools
        </div>

        <h1 className="text-5xl sm:text-6xl font-extrabold tracking-tight mb-6 max-w-3xl">
          One lesson.{' '}
          <span className="bg-gradient-to-r from-indigo-400 via-violet-400 to-teal-400 bg-clip-text text-transparent">
            Limitless learning.
          </span>
        </h1>

        <p className="text-slate-400 text-lg max-w-xl mb-10 leading-relaxed">
          EduChimera transforms teacher-provided lessons into source-grounded assessments,
          instant grading and concept-level learning-gap analytics for JSS1–SS3.
        </p>

        <div className="flex flex-col sm:flex-row gap-3">
          <Link href="/sign-up" className="btn-primary flex items-center gap-2">
            Get started <ChevronRight className="w-4 h-4" />
          </Link>
          <Link href="/sign-in" className="btn-secondary flex items-center gap-2">
            Sign in
          </Link>
        </div>

        {/* Demo credentials hint */}
        <div className="mt-8 card max-w-sm text-left text-sm">
          <p className="text-slate-400 font-medium mb-2">Demo accounts</p>
          <div className="space-y-1 text-slate-500 font-mono text-xs">
            <div><span className="text-indigo-400">Teacher:</span> teacher@educhimera.demo / Demo1234!</div>
            <div><span className="text-teal-400">Student:</span> student@educhimera.demo / Demo1234!</div>
          </div>
        </div>
      </section>

      {/* Feature strip */}
      <section className="border-t border-slate-800 px-6 py-16">
        <div className="max-w-4xl mx-auto grid sm:grid-cols-3 gap-6">
          {[
            {
              icon: BookOpen,
              color: 'text-indigo-400',
              bg: 'bg-indigo-500/10',
              title: 'AI Lesson Studio',
              desc: 'Upload notes or paste text. AI generates a summary, key concepts and 5–10 source-grounded questions — with exact supporting quotes.',
            },
            {
              icon: Brain,
              color: 'text-violet-400',
              bg: 'bg-violet-500/10',
              title: 'Evidence Engine',
              desc: 'Every question links to the exact paragraph it came from. Unsupported questions are rejected automatically.',
            },
            {
              icon: BarChart3,
              color: 'text-teal-400',
              bg: 'bg-teal-500/10',
              title: 'Learning Gap Radar',
              desc: 'Concept-level accuracy from real student answers. Students see which concepts to revise.',
            },
          ].map(({ icon: Icon, color, bg, title, desc }) => (
            <div key={title} className="card">
              <div className={`w-10 h-10 rounded-xl ${bg} flex items-center justify-center mb-4`}>
                <Icon className={`w-5 h-5 ${color}`} />
              </div>
              <h3 className="font-semibold text-slate-100 mb-2">{title}</h3>
              <p className="text-slate-400 text-sm leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Core loop */}
      <section className="border-t border-slate-800 px-6 py-10 text-center">
        <div className="flex flex-wrap items-center justify-center gap-2 text-sm text-slate-500">
          {['Teach', 'Learn', 'Assess', 'Diagnose', 'Revise'].map((step, i, arr) => (
            <span key={step} className="flex items-center gap-2">
              <span className="text-slate-300 font-medium">{step}</span>
              {i < arr.length - 1 && <ChevronRight className="w-3 h-3 text-slate-700" />}
            </span>
          ))}
        </div>
      </section>
    </main>
  )
}
