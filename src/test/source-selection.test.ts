/**
 * Tests for source selection and generation shortfall reporting.
 *
 * Covers:
 *   1. POST /api/lessons/[id]/select-source route handler
 *      - 401 when unauthenticated
 *      - 403 when teacher doesn't own the lesson
 *      - 404 when file_id doesn't belong to the lesson
 *      - 200 when setting active_file_id to a valid file
 *      - 200 when clearing active_file_id (null)
 *   2. generate route source-text selection logic (pure-function mirror)
 *      - active_file_id = null → pasted_text used, source_label = "Lesson Notes"
 *      - active_file_id = <id> → that file's extracted_text used exclusively
 *      - active file has no text → error
 *      - source_label appears in response
 *   3. Shortfall reporting (pure-function mirror)
 *      - verified < requested → message names the shortfall
 *      - verified = requested → clean success message
 *      - source label included in both messages
 *
 * What is NOT tested here:
 *   - Live Supabase: the actual UPDATE to lessons.active_file_id.
 *   - Live provider calls for the refill loop.
 */

import { vi, describe, it, expect, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// ---- Stable test constants ------------------------------------------------
const LESSON_ID  = '55555555-5555-4555-a555-555555555555'
const TEACHER_ID = '66666666-6666-4666-a666-666666666666'
const OTHER_ID   = '77777777-7777-4777-a777-777777777777'
const FILE_ID    = '88888888-8888-4888-a888-888888888888'

// ---- Module-level mocks ---------------------------------------------------
const mockGetUser          = vi.fn()
const mockAuthFromChain    = vi.fn()
const mockServiceFromChain = vi.fn()

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: mockGetUser },
    from: mockAuthFromChain,
  }),
  createServiceClient: () => ({
    from: mockServiceFromChain,
  }),
}))

import { POST } from '@/app/api/lessons/[id]/select-source/route'

function makeRequest(body: Record<string, unknown>, lessonId = LESSON_ID) {
  return new NextRequest(`http://localhost/api/lessons/${lessonId}/select-source`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

/** Wire the auth chain for ownership check */
function setupAuthOwner(teacherId: string) {
  mockGetUser.mockResolvedValue({ data: { user: { id: teacherId } } })
  mockAuthFromChain.mockImplementation((table: string) => {
    if (table === 'lessons') {
      // PostgREST returns joined relations as arrays.
      // The select-source route uses classes[0].teacher_id.
      return {
        select: () => ({ eq: () => ({ single: () => Promise.resolve({
          data: { id: LESSON_ID, classes: [{ teacher_id: TEACHER_ID }] },
          error: null,
        }) }) }),
        update: () => ({ eq: () => Promise.resolve({ data: null, error: null }) }),
      }
    }
    return {
      select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }) }),
      update: () => ({ eq: () => Promise.resolve({ data: null, error: null }) }),
    }
  })
}

beforeEach(() => vi.resetAllMocks())

// ============================================================================
// 1. select-source route
// ============================================================================

describe('POST /api/lessons/[id]/select-source — auth boundaries', () => {
  it('returns 401 when unauthenticated', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })
    mockAuthFromChain.mockImplementation(() => ({
      select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }) }),
    }))
    const res = await POST(makeRequest({ file_id: null }), { params: { id: LESSON_ID } })
    expect(res.status).toBe(401)
  })

  it('returns 403 when authenticated teacher does not own the lesson', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: OTHER_ID } } })
    mockAuthFromChain.mockImplementation((table: string) => {
      if (table === 'lessons') {
        return {
          select: () => ({ eq: () => ({ single: () => Promise.resolve({
            data: { id: LESSON_ID, classes: [{ teacher_id: TEACHER_ID }] },  // owner is TEACHER_ID, not OTHER_ID
            error: null,
          }) }) }),
        }
      }
      return { update: () => ({ eq: () => Promise.resolve({ data: null, error: null }) }) }
    })
    const res = await POST(makeRequest({ file_id: null }), { params: { id: LESSON_ID } })
    expect(res.status).toBe(403)
  })
})

describe('POST /api/lessons/[id]/select-source — file ownership check', () => {
  it('returns 404 when file_id does not belong to the lesson', async () => {
    setupAuthOwner(TEACHER_ID)
    // Service-role returns a file belonging to a DIFFERENT lesson
    mockServiceFromChain.mockImplementation((table: string) => {
      if (table === 'lesson_files') {
        return {
          select: () => ({ eq: () => ({ single: () => Promise.resolve({
            data: { id: FILE_ID, lesson_id: 'different-lesson-id', file_name: 'other.pdf' },
            error: null,
          }) }) }),
        }
      }
      return {}
    })
    const res = await POST(makeRequest({ file_id: FILE_ID }), { params: { id: LESSON_ID } })
    expect(res.status).toBe(404)
  })

  it('returns 404 when file_id is not found at all', async () => {
    setupAuthOwner(TEACHER_ID)
    mockServiceFromChain.mockImplementation((table: string) => {
      if (table === 'lesson_files') {
        return {
          select: () => ({ eq: () => ({ single: () => Promise.resolve({
            data: null,
            error: { code: 'PGRST116', message: 'not found' },
          }) }) }),
        }
      }
      return {}
    })
    const res = await POST(makeRequest({ file_id: FILE_ID }), { params: { id: LESSON_ID } })
    expect(res.status).toBe(404)
  })

  it('returns 200 and active_file_id when setting a valid file', async () => {
    setupAuthOwner(TEACHER_ID)
    mockServiceFromChain.mockImplementation((table: string) => {
      if (table === 'lesson_files') {
        return {
          select: () => ({ eq: () => ({ single: () => Promise.resolve({
            data: { id: FILE_ID, lesson_id: LESSON_ID, file_name: 'notes.pdf' },
            error: null,
          }) }) }),
        }
      }
      return {}
    })
    const res = await POST(makeRequest({ file_id: FILE_ID }), { params: { id: LESSON_ID } })
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.active_file_id).toBe(FILE_ID)
  })

  it('returns 200 when clearing active_file_id to null', async () => {
    setupAuthOwner(TEACHER_ID)
    // No service-role call needed for file_id = null
    mockServiceFromChain.mockImplementation(() => ({}))
    const res = await POST(makeRequest({ file_id: null }), { params: { id: LESSON_ID } })
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.active_file_id).toBeNull()
  })

  it('does not call service-role file check when file_id is null', async () => {
    setupAuthOwner(TEACHER_ID)
    const fileSelectSpy = vi.fn()
    mockServiceFromChain.mockImplementation((table: string) => {
      if (table === 'lesson_files') return { select: fileSelectSpy }
      return {}
    })
    await POST(makeRequest({ file_id: null }), { params: { id: LESSON_ID } })
    expect(fileSelectSpy).not.toHaveBeenCalled()
  })
})

// ============================================================================
// 2. Generate route: source-text selection logic (pure-function mirror)
// ============================================================================

/**
 * Mirrors the source-text selection logic in /api/ai/generate/route.ts.
 * Returns the source text and label that the route would use.
 */
function resolveSource(
  activeFileId: string | null,
  pastedText: string | null,
  files: Array<{ id: string; extracted_text: string | null; file_name: string }>,
): { sourceText: string; sourceLabel: string; error?: string } {
  if (activeFileId) {
    const file = files.find(f => f.id === activeFileId)
    if (!file?.extracted_text?.trim()) {
      return {
        sourceText: '',
        sourceLabel: '',
        error: 'The selected source file has no extractable text. Switch to a different source or paste notes directly.',
      }
    }
    return { sourceText: file.extracted_text.trim(), sourceLabel: file.file_name }
  }
  return { sourceText: (pastedText ?? '').trim(), sourceLabel: 'Lesson Notes' }
}

describe('generate route: source-text selection', () => {
  const FILE = { id: FILE_ID, extracted_text: 'PDF content about photosynthesis.', file_name: 'bio.pdf' }

  it('uses pasted_text when active_file_id is null', () => {
    const r = resolveSource(null, 'Pasted lesson notes.', [FILE])
    expect(r.sourceText).toBe('Pasted lesson notes.')
    expect(r.sourceLabel).toBe('Lesson Notes')
    expect(r.error).toBeUndefined()
  })

  it('uses the active file text exclusively when active_file_id is set', () => {
    const r = resolveSource(FILE_ID, 'Pasted lesson notes.', [FILE])
    expect(r.sourceText).toBe(FILE.extracted_text.trim())
    expect(r.sourceLabel).toBe('bio.pdf')
    expect(r.error).toBeUndefined()
    // Pasted text must NOT be included
    expect(r.sourceText).not.toContain('Pasted lesson notes.')
  })

  it('returns an error when the active file has no extracted text', () => {
    const emptyFile = { id: FILE_ID, extracted_text: null, file_name: 'empty.pdf' }
    const r = resolveSource(FILE_ID, 'Some notes.', [emptyFile])
    expect(r.error).toBeTruthy()
    expect(r.sourceText).toBe('')
  })

  it('returns an error when the active file has only whitespace', () => {
    const blankFile = { id: FILE_ID, extracted_text: '   \n\t  ', file_name: 'blank.pdf' }
    const r = resolveSource(FILE_ID, 'Some notes.', [blankFile])
    expect(r.error).toBeTruthy()
  })

  it('source_label is Lesson Notes when no file is active regardless of uploads', () => {
    const r = resolveSource(null, 'My notes.', [FILE])
    expect(r.sourceLabel).toBe('Lesson Notes')
  })
})

// ============================================================================
// 3. Shortfall reporting (pure-function mirror of workspace success message)
// ============================================================================

function buildSuccessMessage(verified: number, requested: number, sourceLabel: string, skipped: number): string {
  const sourceNote = sourceLabel ? ` from "${sourceLabel}"` : ''
  const skippedNote = skipped > 0 ? ` (${skipped} rejected by quote check)` : ''
  if (verified < requested) {
    return `Generated ${verified} of ${requested} requested questions${sourceNote}${skippedNote}. The provider could not verify enough quotes for the remaining ${requested - verified}.`
  }
  return `Generated ${verified} verified question${verified !== 1 ? 's' : ''}${sourceNote}.`
}

describe('shortfall reporting', () => {
  it('reports a shortfall with the remaining count and source label', () => {
    const msg = buildSuccessMessage(37, 50, 'bio.pdf', 13)
    expect(msg).toContain('37 of 50')
    expect(msg).toContain('from "bio.pdf"')
    expect(msg).toContain('remaining 13')
    expect(msg).toContain('13 rejected by quote check')
  })

  it('reports clean success when verified equals requested', () => {
    const msg = buildSuccessMessage(50, 50, 'bio.pdf', 0)
    expect(msg).toContain('50 verified questions')
    expect(msg).toContain('from "bio.pdf"')
    expect(msg).not.toContain('of 50')
    expect(msg).not.toContain('remaining')
  })

  it('uses singular "question" for exactly 1 verified', () => {
    const msg = buildSuccessMessage(1, 1, 'Lesson Notes', 0)
    expect(msg).toMatch(/1 verified question[^s]/)
  })

  it('shortfall message names the gap even with 0 skipped', () => {
    const msg = buildSuccessMessage(45, 50, 'notes.txt', 0)
    expect(msg).toContain('remaining 5')
    expect(msg).not.toContain('rejected')
  })

  it('source label is omitted from message when empty string', () => {
    const msg = buildSuccessMessage(5, 5, '', 0)
    expect(msg).not.toContain('from "')
  })
})
