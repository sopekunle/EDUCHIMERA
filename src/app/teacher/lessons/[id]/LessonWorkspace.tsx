'use client'

import { useState, useRef } from 'react'
import {
  ArrowLeft, Upload, Sparkles, CheckCircle2,
  XCircle, Trash2, Loader2, Globe, FileText, Video, Pencil, Save, X
} from 'lucide-react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { DemoBanner } from '@/components/ui/DemoBanner'
import type { Lesson, Question, Assessment, SourceChunk } from '@/types'

interface Props {
  lesson: Lesson & { is_demo: boolean }
  questions: (Question & { source_chunks?: { content: string } | null })[]
  assessment: Assessment | null
  sourceChunks: SourceChunk[]
}

type VideoMode = 'youtube' | 'link'

export function LessonWorkspace({ lesson: initial, questions: initialQs, assessment: initialAsmt, sourceChunks: initialChunks }: Props) {
  const supabase = createClient()

  // Lesson state
  const [lesson, setLesson] = useState(initial)
  const [questions, setQuestions] = useState(initialQs)
  const [assessment, setAssessment] = useState(initialAsmt)
  const [chunks, setChunks] = useState(initialChunks)

  // UI state
  const [pastedText, setPastedText] = useState(lesson.pasted_text ?? '')
  const [videoMode, setVideoMode] = useState<VideoMode>('youtube')
  const [videoUrl, setVideoUrl] = useState(lesson.video_url ?? '')
  const [uploading, setUploading] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [questionCount, setQuestionCount] = useState(
    initialAsmt?.settings?.question_count ?? 5
  )
  const [publishing, setPublishing] = useState(false)
  const [savingText, setSavingText] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const hasText = pastedText.trim().length > 50 || chunks.length > 0

  // ---- Save pasted text ----
  async function saveText() {
    if (!pastedText.trim()) return
    setSavingText(true)
    setError(null)

    const res = await fetch('/api/lessons/save-text', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lesson_id: lesson.id, text: pastedText }),
    })
    const json = await res.json()
    if (!res.ok) { setError(json.error ?? 'Failed to save text'); setSavingText(false); return }
    setChunks(json.chunks ?? [])
    setSuccess('Notes saved and indexed.')
    setSavingText(false)
  }

  // ---- File upload ----
  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    const allowed = ['text/plain', 'application/pdf']
    if (!allowed.includes(file.type)) {
      const isDocx = file.name.endsWith('.docx') || file.name.endsWith('.doc') ||
        file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      if (isDocx) {
        setError('DOCX is not supported. Please paste the text directly into Lesson Notes, or export your document as a PDF or plain .txt file.')
      } else {
        setError('Only TXT and PDF files are allowed.')
      }
      return
    }
    if (file.size > 10 * 1024 * 1024) { setError('File must be under 10 MB.'); return }

    setUploading(true); setError(null)

    // 1. Get signed upload URL
    const urlRes = await fetch('/api/storage/upload-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lesson_id: lesson.id, file_name: file.name, file_type: file.type, file_size: file.size }),
    })
    const { signed_url, storage_path, error: urlErr } = await urlRes.json()
    if (!urlRes.ok) { setError(urlErr ?? 'Could not get upload URL'); setUploading(false); return }

    // 2. Upload direct to Supabase Storage
    const uploadRes = await fetch(signed_url, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } })
    if (!uploadRes.ok) { setError('Upload failed. Try again.'); setUploading(false); return }

    // 3. Process file (extract text, create chunks)
    const procRes = await fetch('/api/lessons/process-file', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lesson_id: lesson.id, storage_path, file_name: file.name, file_type: file.type }),
    })
    const procJson = await procRes.json()

    // If the server returned extracted_text even on a failed response (the
    // indexing-failed 500 path), show it in Lesson Notes so the teacher can
    // still use Save & Index without re-uploading the file.
    if (procJson.extracted_text) {
      setPastedText(procJson.extracted_text)
    }

    if (!procRes.ok) {
      // Indexing failed but text may have been extracted -- message already set above.
      const baseMsg = procJson.error ?? 'File processing failed'
      const indexed = procJson.chunk_count === 0 && procJson.extracted_text
        ? `${baseMsg} The text has been placed in Lesson Notes — click Save & Index to index it.`
        : baseMsg
      setError(indexed)
      setUploading(false)
      return
    }

    setChunks(procJson.chunks ?? [])
    // The new file is automatically set as the active source by process-file.
    // Old files, notes and questions have been cleared by the replacement flow.
    if (procJson.questions_cleared) {
      setQuestions([])
    }
    const chunkCount: number = typeof procJson.chunk_count === 'number'
      ? procJson.chunk_count
      : (procJson.chunks ?? []).length
    const questionsNote = procJson.questions_cleared
      ? ' Old quiz cleared — regenerate questions from the new content.'
      : ''
    setSuccess(`${file.name} uploaded — ${chunkCount} chunk${chunkCount !== 1 ? 's' : ''} indexed.${questionsNote}`)
    setUploading(false)
  }

  // ---- Save video URL ----
  async function saveVideo() {
    setError(null)
    const type = videoMode === 'youtube' ? 'youtube' : 'https_link'

    const { error: err } = await supabase.from('lessons').update({ video_url: videoUrl, video_type: type }).eq('id', lesson.id)
    if (err) { setError(err.message); return }
    setLesson({ ...lesson, video_url: videoUrl, video_type: type })
    setSuccess('Video saved.')
  }

  // ---- AI generation ----
  async function generateQuestions() {
    setGenerating(true); setError(null)

    const res = await fetch('/api/ai/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lesson_id: lesson.id, question_count: questionCount }),
    })
    const json = await res.json()
    if (!res.ok) { setError(json.error ?? 'Generation failed'); setGenerating(false); return }

    setQuestions(json.questions ?? [])
    setAssessment(json.assessment ?? assessment)
    const verified: number = json.verified ?? json.questions?.length ?? 0
    const requested: number = json.requested ?? questionCount
    const skipped: number = json.skipped ?? 0
    const sourceNote = json.source_label ? ` from "${json.source_label}"` : ''
    const skippedNote = skipped > 0 ? ` (${skipped} rejected by quote check)` : ''
    setSuccess(
      verified < requested
        ? `Generated ${verified} of ${requested} requested questions${sourceNote}${skippedNote}. The provider could not verify enough quotes for the remaining ${requested - verified}.`
        : `Generated ${verified} verified question${verified !== 1 ? 's' : ''}${sourceNote}.`
    )
    setGenerating(false)
  }

  // ---- Edit question state ----
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState<{
    question_text: string
    options: string[]
    concept: string
    difficulty: 'easy' | 'medium' | 'hard'
    correct_answer: string
  } | null>(null)
  const [saving, setSaving] = useState(false)
  const [loadingEdit, setLoadingEdit] = useState(false)

  async function startEdit(q: Question) {
    setLoadingEdit(true)
    setError(null)
    // Fetch the real answer key — never stored on the client Question object.
    // Fail closed: if the fetch fails or returns a non-OK response, do NOT open
    // the form; show an error so the teacher can retry.
    let correctAnswer: string
    try {
      const res = await fetch(`/api/questions/${q.id}`)
      if (!res.ok) {
        setError('Could not load answer key. Please try again.')
        setLoadingEdit(false)
        return
      }
      const json = await res.json()
      if (!json.correct_answer) {
        setError('Answer key missing for this question. Please try again.')
        setLoadingEdit(false)
        return
      }
      correctAnswer = json.correct_answer
    } catch {
      setError('Could not reach the server. Please check your connection and try again.')
      setLoadingEdit(false)
      return
    }
    setEditingId(q.id)
    setEditDraft({
      question_text: q.question_text,
      options: (q.options as string[]).slice(),
      concept: q.concept,
      difficulty: q.difficulty,
      correct_answer: correctAnswer,
    })
    setLoadingEdit(false)
  }

  function cancelEdit() {
    setEditingId(null)
    setEditDraft(null)
  }

  async function saveEdit(qid: string) {
    if (!editDraft) return
    setSaving(true); setError(null)
    const res = await fetch(`/api/questions/${qid}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editDraft),
    })
    const json = await res.json()
    if (!res.ok) { setError(json.error ?? 'Failed to save changes.'); setSaving(false); return }
    setQuestions(questions.map((q) => q.id === qid ? { ...q, ...json.question } : q))
    setEditingId(null)
    setEditDraft(null)
    setSaving(false)
    setSuccess('Question updated.')
  }

  // ---- Delete question ----
  async function deleteQuestion(qid: string) {
    const { error: err } = await supabase.from('questions').delete().eq('id', qid)
    if (err) { setError(err.message); return }
    setQuestions(questions.filter((q) => q.id !== qid))
  }

  // ---- Publish lesson ----
  async function publishLesson() {
    if (!questions.length) { setError('Add at least one question before publishing.'); return }
    setPublishing(true); setError(null)

    const { error: err } = await supabase.from('lessons').update({ status: 'published' }).eq('id', lesson.id)
    if (err) { setError(err.message); setPublishing(false); return }
    setLesson({ ...lesson, status: 'published' })
    setSuccess('Lesson published! Students can now view and take the quiz.')
    setPublishing(false)
  }

  const isYouTube = (url: string) => /youtu\.?be/.test(url)
  const getYouTubeId = (url: string) => {
    const m = url.match(/(?:v=|youtu\.be\/)([A-Za-z0-9_-]{11})/)
    return m?.[1]
  }

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between mb-6 gap-4 flex-wrap">
        <div>
          <Link href="/teacher/dashboard" className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-slate-200 mb-2">
            <ArrowLeft className="w-4 h-4" /> Dashboard
          </Link>
          <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            {lesson.title}
            <span className={lesson.status === 'published' ? 'badge-teal' : 'badge bg-slate-700/50 text-slate-400 border border-slate-600'}>
              {lesson.status}
            </span>
          </h1>
          <p className="text-slate-500 text-sm mt-1">{lesson.level} · {lesson.subject}</p>
        </div>
        <button
          onClick={publishLesson}
          disabled={publishing || lesson.status === 'published' || !questions.length}
          className="btn-primary flex items-center gap-2 text-sm"
        >
          {publishing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />}
          {lesson.status === 'published' ? 'Published' : 'Publish Lesson'}
        </button>
      </div>

      {lesson.is_demo && <div className="mb-4"><DemoBanner /></div>}

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-sm rounded-xl px-4 py-3 mb-4 flex items-start gap-2">
          <XCircle className="w-4 h-4 shrink-0 mt-0.5" /> {error}
        </div>
      )}
      {success && (
        <div className="bg-teal-500/10 border border-teal-500/30 text-teal-300 text-sm rounded-xl px-4 py-3 mb-4 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> {success}
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-6">
        {/* LEFT: Content */}
        <div className="space-y-6">
          {/* Notes */}
          <div className="card">
            <h2 className="font-semibold text-slate-100 mb-3 flex items-center gap-2">
              <FileText className="w-4 h-4 text-indigo-400" /> Lesson Notes
            </h2>
            <textarea
              className="input text-sm font-mono"
              rows={8}
              placeholder="Paste lesson notes here (minimum 50 characters to generate questions)…"
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
            />
            <div className="flex items-center justify-between mt-3">
              <div>
                <input ref={fileRef} type="file" accept=".txt,.pdf" className="hidden" onChange={handleFileUpload} />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className="btn-secondary text-xs flex items-center gap-1.5"
                >
                  {uploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                  Upload TXT/PDF
                </button>
              </div>
              <button
                onClick={saveText}
                disabled={savingText || !pastedText.trim()}
                className="btn-primary text-xs flex items-center gap-1.5"
              >
                {savingText && <Loader2 className="w-3 h-3 animate-spin" />}
                Save & Index
              </button>
            </div>
            {chunks.length > 0 && (
              <p className="text-xs text-teal-400 mt-2">✓ {chunks.length} source chunks indexed</p>
            )}
          </div>

          {/* Video */}
          <div className="card">
            <h2 className="font-semibold text-slate-100 mb-3 flex items-center gap-2">
              <Video className="w-4 h-4 text-red-400" /> Video
            </h2>
            <div className="flex gap-2 mb-3">
              {(['youtube', 'link'] as VideoMode[]).map((m) => (
                <button key={m} type="button"
                  onClick={() => setVideoMode(m)}
                  className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${videoMode === m ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-300' : 'border-slate-700 text-slate-500 hover:border-slate-600'}`}>
                  {m === 'youtube' ? 'YouTube' : 'HTTPS Link'}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                className="input text-sm"
                placeholder={videoMode === 'youtube' ? 'https://youtube.com/watch?v=…' : 'https://example.com/video.mp4'}
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
              />
              <button onClick={saveVideo} className="btn-secondary text-xs px-3 shrink-0">Save</button>
            </div>

            {/* Video preview */}
            {lesson.video_url && isYouTube(lesson.video_url) && (
              <div className="mt-3 aspect-video rounded-xl overflow-hidden">
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${getYouTubeId(lesson.video_url)}`}
                  className="w-full h-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  title="Lesson video"
                />
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: AI + Questions */}
        <div className="space-y-6">
          <div className="card">
            <h2 className="font-semibold text-slate-100 mb-1 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-violet-400" /> AI Question Generator
            </h2>
            <p className="text-xs text-slate-500 mb-3">
              Generates source-grounded questions from your notes. Only verified quotes are kept.
            </p>
            <div className="flex items-center gap-2 mb-3">
              <label className="text-xs text-slate-400 shrink-0">Questions:</label>
              <input
                type="number"
                min={1}
                max={50}
                value={questionCount}
                onChange={(e) => {
                  const v = Math.max(1, Math.min(50, parseInt(e.target.value, 10) || 5))
                  setQuestionCount(v)
                }}
                className="input text-sm w-20 text-center"
              />
              <span className="text-xs text-slate-500">1–50</span>
            </div>
            {/* Generation source selector */}
            <button
              onClick={generateQuestions}
              disabled={generating || !hasText}
              className="btn-primary w-full flex items-center justify-center gap-2 text-sm"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {generating ? 'Generating…' : `Generate ${questionCount} Question${questionCount !== 1 ? 's' : ''}`}
            </button>
            {!hasText && (
              <p className="text-xs text-slate-500 mt-2 text-center">Save notes first to enable generation.</p>
            )}
          </div>

          {/* Question list */}
          {questions.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-300">
                {questions.length} Question{questions.length !== 1 ? 's' : ''} — review before publishing
              </h3>
              {questions.map((q, i) => (
                <div key={q.id} className="card text-sm space-y-2">
                  {editingId === q.id && editDraft ? (
                    // ---- Edit mode ----
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-slate-500">Q{i + 1} — editing</span>
                        <div className="flex gap-1">
                          <button
                            onClick={() => saveEdit(q.id)}
                            disabled={saving}
                            className="btn-primary text-xs flex items-center gap-1 px-2.5 py-1"
                          >
                            {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                            Save
                          </button>
                          <button onClick={cancelEdit} className="btn-secondary text-xs flex items-center gap-1 px-2.5 py-1">
                            <X className="w-3 h-3" /> Cancel
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="text-xs text-slate-500 block mb-1">Question text</label>
                        <textarea
                          className="input text-sm w-full"
                          rows={3}
                          value={editDraft.question_text}
                          onChange={(e) => setEditDraft({ ...editDraft, question_text: e.target.value })}
                        />
                      </div>

                      <div>
                        <label className="text-xs text-slate-500 block mb-1">Options (one per line)</label>
                        {editDraft.options.map((opt, oi) => (
                          <input
                            key={oi}
                            className="input text-sm w-full mb-1"
                            value={opt}
                            onChange={(e) => {
                              const next = editDraft.options.slice()
                              next[oi] = e.target.value
                              setEditDraft({ ...editDraft, options: next })
                            }}
                          />
                        ))}
                      </div>

                      <div>
                        <label className="text-xs text-slate-500 block mb-1">Correct answer</label>
                        <select
                          className="input text-sm w-full"
                          value={editDraft.correct_answer}
                          onChange={(e) => setEditDraft({ ...editDraft, correct_answer: e.target.value })}
                        >
                          {editDraft.options.filter(Boolean).map((opt, oi) => (
                            <option key={oi} value={opt}>{opt}</option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-xs text-slate-500 block mb-1">Concept</label>
                          <input
                            className="input text-sm w-full"
                            value={editDraft.concept}
                            onChange={(e) => setEditDraft({ ...editDraft, concept: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className="text-xs text-slate-500 block mb-1">Difficulty</label>
                          <select
                            className="input text-sm w-full"
                            value={editDraft.difficulty}
                            onChange={(e) => setEditDraft({ ...editDraft, difficulty: e.target.value as 'easy' | 'medium' | 'hard' })}
                          >
                            <option value="easy">Easy</option>
                            <option value="medium">Medium</option>
                            <option value="hard">Hard</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  ) : (
                    // ---- Read mode ----
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs text-slate-500 shrink-0">Q{i + 1}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className={`badge text-xs ${q.type === 'mcq' ? 'badge-indigo' : 'badge-violet'}`}>{q.type.toUpperCase()}</span>
                          <span className={`badge text-xs ${q.difficulty === 'easy' ? 'badge-teal' : q.difficulty === 'medium' ? 'badge-indigo' : 'badge-violet'}`}>{q.difficulty}</span>
                          {q.quote_verified
                            ? <CheckCircle2 className="w-3.5 h-3.5 text-teal-400" aria-label="Quote verified" />
                            : <XCircle className="w-3.5 h-3.5 text-red-400" aria-label="Quote not verified" />}
                          <button
                            onClick={() => startEdit(q)}
                            disabled={!!editingId || loadingEdit}
                            className="text-slate-500 hover:text-indigo-400 p-0.5"
                            aria-label="Edit question"
                          >
                            {loadingEdit ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Pencil className="w-3.5 h-3.5" />}
                          </button>
                          <button onClick={() => deleteQuestion(q.id)} className="text-slate-500 hover:text-red-400 p-0.5">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-slate-200 font-medium">{q.question_text}</p>
                      <div className="space-y-1">
                        {(q.options as string[]).map((opt, oi) => (
                          <div key={oi} className="text-slate-400 text-xs pl-2">{opt}</div>
                        ))}
                      </div>
                      <div className="text-xs text-slate-500 italic border-t border-slate-800 pt-2">
                        <span className="text-indigo-400">Concept:</span> {q.concept}
                      </div>
                      <div className="text-xs text-slate-600 bg-navy-900 rounded-lg p-2 font-mono">
                        &ldquo;{q.supporting_quote}&rdquo;
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
