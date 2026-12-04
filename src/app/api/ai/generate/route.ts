import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { generateLessonContent } from '@/lib/ai/adapter'
import { verifyQuote, chunkText } from '@/lib/ai/verify-quote'

const bodySchema = z.object({
  lesson_id: z.string().uuid(),
  question_count: z.number().int().min(1).max(50).default(5),
})

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { lesson_id, question_count } = bodySchema.parse(body)

    // Auth check
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    // Role check — authenticated client; RLS profiles_own allows reading own row
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
    if (profile?.role !== 'teacher') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    // Service-role client for all teacher writes (answer_keys, storage) and
    // ownership verification via JOIN (teacher RLS on lessons covers this too,
    // but service-role keeps the ownership check explicit and consistent).
    const service = createServiceClient()

    // Ownership check
    const { data: lesson } = await service.from('lessons')
      .select('id, pasted_text, active_file_id, classes!inner(teacher_id)')
      .eq('id', lesson_id)
      .single()
    if (!lesson) return NextResponse.json({ error: 'Lesson not found' }, { status: 404 })
    const lessonClasses = lesson.classes as unknown as { teacher_id: string }
    if (lessonClasses.teacher_id !== user.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    // Build source text from the active source only.
    //   active_file_id = null  → use pasted_text
    //   active_file_id = <id>  → use that file's extracted_text exclusively
    // This prevents silently including content from previous uploads.
    let sourceText: string
    let sourceLabel: string

    const activeFileId = (lesson as unknown as { active_file_id: string | null }).active_file_id

    if (activeFileId) {
      const { data: activeFile } = await service
        .from('lesson_files')
        .select('extracted_text, file_name')
        .eq('id', activeFileId)
        .single()
      if (!activeFile?.extracted_text?.trim()) {
        return NextResponse.json(
          { error: 'The selected source file has no extractable text. Switch to a different source or paste notes directly.' },
          { status: 400 }
        )
      }
      sourceText = activeFile.extracted_text.trim()
      sourceLabel = activeFile.file_name
    } else {
      sourceText = (lesson.pasted_text ?? '').trim()
      sourceLabel = 'Lesson Notes'
    }

    if (sourceText.length < 50) {
      return NextResponse.json(
        { error: `Not enough text in "${sourceLabel}" to generate questions. Add notes or select a source file.` },
        { status: 400 }
      )
    }

    // Ensure source chunks exist (needed for chunk-matching during verification)
    let { data: existingChunks } = await service.from('source_chunks')
      .select('id, content, chunk_index')
      .eq('lesson_id', lesson_id)
      .order('chunk_index')

    if (!existingChunks || existingChunks.length === 0) {
      const newChunks = chunkText(sourceText)
      const { data: inserted } = await service.from('source_chunks').insert(
        newChunks.map((c) => ({ ...c, lesson_id }))
      ).select('id, content, chunk_index')
      existingChunks = inserted ?? []
    }

    // Generate via AI — pass teacher-selected count.
    // The adapter returns up to question_count candidates; quote verification
    // below may reject some. We run up to MAX_REFILL_ROUNDS rounds of refill
    // to reach the target, requesting only the remaining shortfall each time.
    const MAX_REFILL_ROUNDS = 3

    type VerifiedQuestion = {
      type: string; question_text: string; options: string[]
      correct_answer: string; explanation: string; concept: string
      difficulty: string; supporting_quote: string; source_chunk_id: string | null; quote_verified: boolean
    }
    const verifiedQuestions: VerifiedQuestion[] = []
    const seenQuestionTexts = new Set<string>()
    let totalSkipped = 0
    let summaryOut = ''
    let conceptsOut: string[] = []

    // Per-round counts for safe diagnostics (no content logged)
    const roundStats: Array<{ round: number; requested: number; returned: number; rejected: number; duplicates: number }> = []

    for (let round = 0; round <= MAX_REFILL_ROUNDS; round++) {
      const shortfall = question_count - verifiedQuestions.length
      if (shortfall <= 0) break

      const output = await generateLessonContent(sourceText, shortfall)
      if (round === 0) {
        summaryOut = output.summary
        conceptsOut = output.key_concepts
      }

      const roundReturned = output.questions.length
      let roundRejected = 0
      let roundDuplicates = 0

      for (const q of output.questions) {
        // Skip duplicates already in the verified set
        const textKey = q.question_text.trim().toLowerCase()
        if (seenQuestionTexts.has(textKey)) {
          roundDuplicates++
          continue
        }

        if (!verifyQuote(sourceText, q.supporting_quote)) {
          roundRejected++
          totalSkipped++
          continue
        }

        // Find the chunk that contains the quote
        type ChunkRow = { id: string; content: string; chunk_index: number }
        const matchingChunk = (existingChunks as ChunkRow[] ?? []).find((c) =>
          verifyQuote(c.content, q.supporting_quote)
        ) ?? (existingChunks as ChunkRow[])[0]

        seenQuestionTexts.add(textKey)
        verifiedQuestions.push({
          ...q,
          source_chunk_id: matchingChunk?.id ?? null,
          quote_verified: true,
        })

        if (verifiedQuestions.length >= question_count) break
      }

      roundStats.push({ round, requested: shortfall, returned: roundReturned, rejected: roundRejected, duplicates: roundDuplicates })
      // Safe diagnostics: counts only, no content
      console.log('/api/ai/generate round stats:', JSON.stringify(roundStats[round]))
    }

    if (verifiedQuestions.length === 0) {
      return NextResponse.json({ error: 'No questions passed quote verification. Try with more detailed notes.' }, { status: 422 })
    }

    // Upsert assessment. The timer is finalized only after the saved question
    // count is known. pass_pct and release_policy are preserved.
    type SavedSettings = {
      duration_mins: number | null
      pass_pct: number
      release_policy: string
      question_count: number
    }

    let assessmentId: string
    let preservedSettings: Partial<SavedSettings> = {}
    const { data: existingAsmt } = await service.from('assessments')
      .select('id, settings').eq('lesson_id', lesson_id).maybeSingle()

    if (existingAsmt) {
      assessmentId = existingAsmt.id
      preservedSettings = (existingAsmt.settings ?? {}) as Partial<SavedSettings>
      await service.from('questions')
        .update({ is_current: false })
        .eq('assessment_id', assessmentId)
        .eq('is_current', true)
    } else {
      const { data: newAsmt, error: createErr } = await service.from('assessments').insert({
        lesson_id,
        settings: {
          duration_mins: null,
          pass_pct: 50,
          release_policy: 'immediate',
          question_count,
        },
      }).select('id').single()
      if (createErr || !newAsmt) {
        return NextResponse.json({ error: 'Could not create the assessment.' }, { status: 500 })
      }
      assessmentId = newAsmt.id
    }

    type InsertedQuestion = { id: string; type: string; question_text: string; options: string[]; concept: string; difficulty: string; supporting_quote: string; quote_verified: boolean; order_index: number }
    const insertedQuestions: InsertedQuestion[] = []
    for (let i = 0; i < verifiedQuestions.length; i++) {
      const vq = verifiedQuestions[i]
      const { data: qRow } = await service.from('questions').insert({
        assessment_id: assessmentId,
        type: vq.type,
        question_text: vq.question_text,
        options: vq.options,
        concept: vq.concept,
        difficulty: vq.difficulty,
        source_chunk_id: vq.source_chunk_id,
        supporting_quote: vq.supporting_quote,
        quote_verified: true,
        order_index: i,
      }).select('id, type, question_text, options, concept, difficulty, supporting_quote, quote_verified, order_index').single()

      if (qRow) {
        await service.from('answer_keys').insert({
          question_id: qRow.id,
          correct_answer: vq.correct_answer,
          explanation: vq.explanation,
        })
        insertedQuestions.push(qRow)
      }
    }

    // Set duration_mins = one minute per saved question.
    // Done after insertion so the count reflects what actually persisted,
    // not the teacher's requested count (some questions may fail quote checks).
    const savedCount = insertedQuestions.length
    if (savedCount === 0) {
      return NextResponse.json({ error: 'Questions could not be saved.' }, { status: 500 })
    }

    const timedSettings: SavedSettings = {
      duration_mins: savedCount,
      pass_pct: preservedSettings.pass_pct ?? 50,
      release_policy: preservedSettings.release_policy ?? 'immediate',
      question_count: savedCount,
    }
    const { error: timerErr } = await service.from('assessments')
      .update({ settings: timedSettings })
      .eq('id', assessmentId)
    if (timerErr) {
      return NextResponse.json({
        error: 'Questions were saved, but the quiz timer could not be updated.',
      }, { status: 500 })
    }

    // Update lesson with AI summary (store in description if empty and using pasted text source)
    if (!activeFileId && !lesson.pasted_text && summaryOut) {
      await service.from('lessons').update({ description: summaryOut }).eq('id', lesson_id)
    }

    return NextResponse.json({
      questions: insertedQuestions,
      assessment: { id: assessmentId },
      summary: summaryOut,
      key_concepts: conceptsOut,
      skipped: totalSkipped,
      requested: question_count,
      verified: insertedQuestions.length,
      source_label: sourceLabel,
    })
  } catch (err: unknown) {
    console.error('/api/ai/generate error:', err)
    const msg = err instanceof Error ? err.message : 'Internal server error'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
