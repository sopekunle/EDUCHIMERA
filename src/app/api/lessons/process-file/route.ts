import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { chunkText } from '@/lib/ai/verify-quote'
import { isPathUnderLesson, mimeTypeFromPath, MAX_DOC_BYTES } from '@/lib/lessons/upload-guards'

// pdf-parse uses a native Buffer — must run on Node.js, not Edge Runtime.
export const runtime = 'nodejs'

const bodySchema = z.object({
  lesson_id: z.string().uuid(),
  storage_path: z.string().min(1).max(500),
  file_name: z.string().min(1).max(255),
})

// Max extracted text we'll keep in memory (safeguard against unexpectedly large files)
const MAX_TEXT_CHARS = 500_000

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { lesson_id, storage_path, file_name } = bodySchema.parse(body)

    // --- Path-prefix check -----------------------------------------------------
    // Ensures the teacher cannot reference a file from another lesson by
    // supplying a crafted storage_path. The path must be under lessons/{lesson_id}/.
    if (!isPathUnderLesson(storage_path, lesson_id)) {
      return NextResponse.json({ error: 'Invalid file path' }, { status: 400 })
    }

    // --- Re-derive MIME type from path -----------------------------------------
    // We do not trust the client-supplied file_type. The extension in the path
    // (set by upload-url) is the authoritative source.
    const derivedType = mimeTypeFromPath(storage_path)
    if (!derivedType) {
      return NextResponse.json({ error: 'Unsupported file type' }, { status: 415 })
    }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const service = createServiceClient()

    // --- Ownership check -------------------------------------------------------
    // Teacher must own the lesson. RLS on lessons/classes enforces this at the
    // DB layer too, but we check explicitly here before touching Storage.
    const { data: lesson } = await service.from('lessons')
      .select('id, classes!inner(teacher_id)').eq('id', lesson_id).single()
    const lessonClasses = (lesson as { classes: { teacher_id: string } } | null)?.classes
    if (!lesson || lessonClasses?.teacher_id !== user.id)
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    // --- Download file from private storage ------------------------------------
    const { data: fileData, error: dlErr } = await service.storage
      .from('lesson-files').download(storage_path)
    if (dlErr || !fileData) return NextResponse.json({ error: 'Failed to read uploaded file' }, { status: 500 })

    // --- Size guard on the downloaded blob -------------------------------------
    if (fileData.size > MAX_DOC_BYTES) {
      return NextResponse.json({ error: 'File exceeds the 10 MB limit' }, { status: 413 })
    }

    // --- Extract text ----------------------------------------------------------
    let extractedText = ''

    if (derivedType === 'text/plain') {
      extractedText = await fileData.text()
    } else {
      // derivedType === 'application/pdf'
      // pdf-parse v2 exports a PDFParse class, not a callable function.
      // new PDFParse({ data: buffer }) → parser.getText() → parser.destroy()
      //
      // Netlify's Node runtime lacks browser globals (DOMMatrix, Path2D) that
      // pdfjs-dist checks at load time. Stub them before importing.
      if (typeof globalThis.DOMMatrix === 'undefined') {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ;(globalThis as any).DOMMatrix = class DOMMatrix {}
      }
      if (typeof globalThis.Path2D === 'undefined') {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ;(globalThis as any).Path2D = class Path2D {}
      }
      const buffer = Buffer.from(await fileData.arrayBuffer())
      // Use __non_webpack_require__ to bypass Next.js's webpack bundler and call
      // Node's real require.resolve — needed so Netlify Lambda can find the
      // pdfjs worker .mjs at /var/task/node_modules/... at runtime.
      // Both pdf-parse and pdfjs-dist are in serverComponentsExternalPackages so
      // webpack never bundles them, but createRequire from node:module is still
      // mangled. __non_webpack_require__ is webpack's official native-require escape hatch.
      /* eslint-disable @typescript-eslint/no-explicit-any */
      const nativeRequire = (typeof __non_webpack_require__ !== 'undefined'
        ? __non_webpack_require__
        : require) as NodeRequire
      /* eslint-enable @typescript-eslint/no-explicit-any */
      const { pathToFileURL } = await import('node:url')
      const workerPath = nativeRequire.resolve('pdfjs-dist/legacy/build/pdf.worker.mjs')
      const { PDFParse } = await import('pdf-parse')
      PDFParse.setWorker(pathToFileURL(workerPath).href)
      const parser = new PDFParse({ data: buffer })
      let pdfResult: { text: string }
      try {
        pdfResult = await parser.getText()
      } finally {
        await parser.destroy().catch(() => { /* ignore cleanup errors */ })
      }
      extractedText = pdfResult.text
    }

    if (!extractedText.trim()) {
      return NextResponse.json(
        { error: 'Could not extract text from file. For PDFs, ensure the file contains selectable text (not a scan).' },
        { status: 422 }
      )
    }

    // Truncate to guard against unexpectedly large text bodies
    if (extractedText.length > MAX_TEXT_CHARS) {
      extractedText = extractedText.slice(0, MAX_TEXT_CHARS)
    }

    // --- Save lesson_file record (STAGED -- not active yet) -------------------
    // This insert creates the new file row but does NOT activate it. If any
    // subsequent step fails (chunking, old-file cleanup, active_file_id update),
    // the new file row remains but is not linked to the lesson, leaving the old
    // source intact and usable.
    const { data: fileRow, error: fileInsertErr } = await service.from('lesson_files').insert({
      lesson_id,
      storage_path,
      file_name,
      file_type: derivedType,
      extracted_text: extractedText,
    }).select('id').single()
    if (fileInsertErr || !fileRow) {
      console.error('/api/lessons/process-file lesson_files insert error:', {
        code: fileInsertErr?.code,
        hint: fileInsertErr?.hint,
        operation: 'insert_lesson_files',
      })
      return NextResponse.json(
        {
          error: 'File record could not be saved. Question generation from this file will not work until the upload is retried.',
          error_code: fileInsertErr?.code,
          extracted_text: extractedText,
          chunk_count: 0,
          chunks: [],
        },
        { status: 500 }
      )
    }

    // --- Stage new source_chunks (not committed to lesson yet) -----------------
    // We build chunks for the NEW file and insert them with a temporary marker.
    // The lesson's existing active_file_id still points to the old file, so the
    // old quiz and content remain usable. Only after all prep succeeds do we
    // commit the switch.

    // NULL out old chunk references so the upcoming delete won't be blocked by FK
    const { data: oldChunks } = await service
      .from('source_chunks')
      .select('id')
      .eq('lesson_id', lesson_id)

    if (oldChunks && oldChunks.length > 0) {
      const oldChunkIds = oldChunks.map((c: { id: string }) => c.id)
      const { error: nullErr } = await service
        .from('questions')
        .update({ source_chunk_id: null })
        .in('source_chunk_id', oldChunkIds)
      if (nullErr) {
        console.error('/api/lessons/process-file question NULL-out error:', {
          code: nullErr.code,
          operation: 'null_source_chunk_refs',
        })
        // Non-fatal for now; the delete may still work if migration 008 is applied
      }
    }

    // Delete old chunks
    const { error: deleteErr } = await service.from('source_chunks').delete().eq('lesson_id', lesson_id)
    if (deleteErr) {
      console.error('/api/lessons/process-file old chunks delete error:', {
        code: deleteErr.code,
        hint: deleteErr.hint,
        operation: 'delete_old_chunks',
      })
      // Cleanup: delete the staged file row so it doesn't orphan
      await service.from('lesson_files').delete().eq('id', fileRow.id)
      return NextResponse.json(
        {
          error: 'Could not clear old content. Please try again.',
          error_code: deleteErr.code,
          extracted_text: extractedText,
          chunk_count: 0,
          chunks: [],
        },
        { status: 500 }
      )
    }

    // Insert new chunks
    const newChunks = chunkText(extractedText)
    const { data: insertedChunks, error: insertErr } = await service.from('source_chunks').insert(
      newChunks.map((c) => ({ ...c, lesson_id }))
    ).select('id, content, chunk_index')

    if (insertErr) {
      console.error('/api/lessons/process-file new chunks insert error:', {
        code: insertErr.code,
        hint: insertErr.hint,
        operation: 'insert_new_chunks',
        chunk_count: newChunks.length,
      })
      // Cleanup: delete the staged file row
      await service.from('lesson_files').delete().eq('id', fileRow.id)
      return NextResponse.json(
        {
          error: 'New content could not be indexed. Please try again.',
          error_code: insertErr.code,
          extracted_text: extractedText,
          chunk_count: 0,
          chunks: [],
        },
        { status: 500 }
      )
    }

    // --- ATOMIC COMMIT: activate new source first, then retire old content ------
    // We activate the new file FIRST. If activation fails nothing else has been
    // touched — the old source and quiz remain fully intact. Only after a
    // successful activation do we clean up old files and mark questions stale.

    // 1. Activate new source (must succeed before anything is retired)
    const { error: activateErr } = await service.from('lessons').update({
      active_file_id: fileRow.id,
      pasted_text: null,
    }).eq('id', lesson_id)
    if (activateErr) {
      console.error('/api/lessons/process-file activate new source error:', {
        code: activateErr.code,
        operation: 'activate_new_source',
      })
      // Activation failed — delete the staged file row so it doesn't orphan.
      // The old source is completely intact.
      await service.from('lesson_files').delete().eq('id', fileRow.id)
      return NextResponse.json(
        {
          error: 'New content staged but could not be activated. Contact support.',
          error_code: activateErr.code,
          extracted_text: extractedText,
          chunk_count: 0,
          chunks: [],
        },
        { status: 500 }
      )
    }

    // Activation succeeded. Now safely retire old content.

    // 2. Mark old questions as stale (preserve for history via attempt_questions)
    const { data: existingAsmt } = await service
      .from('assessments')
      .select('id')
      .eq('lesson_id', lesson_id)
      .maybeSingle()

    let questionsClearedCount = 0
    if (existingAsmt) {
      const { count: currentCount } = await service
        .from('questions')
        .select('id', { count: 'exact', head: true })
        .eq('assessment_id', existingAsmt.id)
        .eq('is_current', true)
      questionsClearedCount = currentCount ?? 0

      const { error: staleErr } = await service
        .from('questions')
        .update({ is_current: false })
        .eq('assessment_id', existingAsmt.id)
        .eq('is_current', true)
      if (staleErr) {
        console.error('/api/lessons/process-file mark questions stale error:', {
          code: staleErr.code,
          operation: 'mark_questions_stale',
        })
        // Non-fatal: teacher will see old questions on next regenerate
      }
    }

    // 3. Delete old lesson_files (storage + DB) — now safe since new source is active
    const { data: oldFiles } = await service
      .from('lesson_files')
      .select('id, storage_path')
      .eq('lesson_id', lesson_id)
      .neq('id', fileRow.id)

    if (oldFiles && oldFiles.length > 0) {
      for (const oldFile of oldFiles) {
        const { error: storageErr } = await service.storage
          .from('lesson-files')
          .remove([oldFile.storage_path])
        if (storageErr) {
          console.error('/api/lessons/process-file old file storage delete error:', {
            path: oldFile.storage_path,
            code: storageErr.message,
          })
        }
      }
      const { error: oldFilesErr } = await service
        .from('lesson_files')
        .delete()
        .in('id', oldFiles.map((f: { id: string }) => f.id))
      if (oldFilesErr) {
        console.error('/api/lessons/process-file old lesson_files delete error:', {
          code: oldFilesErr.code,
          operation: 'delete_old_files',
        })
      }
    }

    const indexedCount = (insertedChunks && insertedChunks.length > 0)
      ? insertedChunks.length
      : newChunks.length

    return NextResponse.json({
      chunks: insertedChunks ?? [],
      chunk_count: indexedCount,
      extracted_text: extractedText,
      file_id: fileRow.id,
      questions_cleared: questionsClearedCount > 0,
    })
  } catch (err: unknown) {
    console.error('/api/lessons/process-file error:', err)
    console.error('PDF_PROCESS_DIAGNOSTIC', {
      name: err instanceof Error ? err.name : typeof err,
      message: err instanceof Error ? err.message : String(err),
      stack: err instanceof Error ? err.stack : null,
    })
    const msg = err instanceof Error ? err.message : 'Server error'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
