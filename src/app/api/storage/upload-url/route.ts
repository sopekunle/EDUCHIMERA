import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { uploadRequestSchema } from '@/lib/validation/schemas'
import { ALLOWED_MIME_TYPES, MAX_DOC_BYTES } from '@/lib/lessons/upload-guards'

type LessonWithClass = { id: string; classes: { teacher_id: string } }

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const parsed = uploadRequestSchema.safeParse(body)
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })

    const { lesson_id, file_name, file_type, file_size } = parsed.data

    // --- Server-side enforcement of type and size limits -----------------------
    // The Zod schema already validates these, but we guard explicitly here so
    // the limits are enforced at the route level regardless of schema changes.
    if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(file_type)) {
      return NextResponse.json({ error: 'Only TXT and PDF files are allowed' }, { status: 415 })
    }
    if (file_size > MAX_DOC_BYTES) {
      return NextResponse.json({ error: 'File must be under 10 MB' }, { status: 413 })
    }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const service = createServiceClient()
    const { data: lesson } = await service.from('lessons')
      .select('id, classes!inner(teacher_id)')
      .eq('id', lesson_id)
      .single()

    const typedLesson = lesson as LessonWithClass | null
    if (!typedLesson || typedLesson.classes.teacher_id !== user.id)
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    // Build the storage path under the lesson's own prefix.
    // process-file will verify the path starts with this prefix before reading.
    const safeName = file_name.replace(/[^a-zA-Z0-9._-]/g, '_')
    const storage_path = `lessons/${lesson_id}/${Date.now()}_${safeName}`

    const { data: signedData, error: signErr } = await service.storage
      .from('lesson-files')
      .createSignedUploadUrl(storage_path)

    if (signErr || !signedData) {
      return NextResponse.json({ error: signErr?.message ?? 'Could not create upload URL' }, { status: 500 })
    }

    return NextResponse.json({ signed_url: signedData.signedUrl, storage_path })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Server error'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
