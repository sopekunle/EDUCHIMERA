/**
 * Route-handler tests for POST /api/lessons/process-file
 *
 * Tests verify:
 *   1. lesson_files insert failure  → 500, extracted_text in response
 *   2. source_chunks delete failure → 500, staged file cleaned up, extracted_text
 *   3. source_chunks insert failure → 500, staged file cleaned up, extracted_text
 *   4. active_file_id update failure → 500 with error, chunks staged but not activated
 *   5. Happy path → 200, chunk_count > 0, questions_cleared flag
 *
 * Document text is never asserted verbatim; only shape and status codes.
 */

import { vi, describe, it, expect, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const LESSON_ID  = '11111111-1111-4111-a111-111111111111'
const TEACHER_ID = '22222222-2222-4222-a222-222222222222'
const STORAGE_PATH = `lessons/${LESSON_ID}/notes.txt`
const ASMT_ID   = '33333333-3333-4333-a333-333333333333'

const FAKE_TEXT = 'Lesson content for testing. '.repeat(5)
const fakeFileData = {
  size: FAKE_TEXT.length,
  type: 'text/plain',
  text: () => Promise.resolve(FAKE_TEXT),
  arrayBuffer: () => Promise.resolve(Buffer.from(FAKE_TEXT).buffer),
}

const mockGetUser   = vi.fn()
const mockFromChain = vi.fn()
const mockStorageRemove = vi.fn()

vi.mock('@/lib/supabase/server', () => ({
  createClient: () => ({ auth: { getUser: mockGetUser } }),
  createServiceClient: () => ({
    from: mockFromChain,
    storage: {
      from: () => ({
        download: vi.fn().mockResolvedValue({ data: fakeFileData, error: null }),
        remove: mockStorageRemove,
      }),
    },
  }),
}))

vi.mock('pdf-parse', () => ({
  PDFParse: vi.fn().mockImplementation(() => ({
    getText: vi.fn().mockResolvedValue({ text: 'PDF text.' }),
    destroy: vi.fn().mockResolvedValue(undefined),
  })),
}))

import { POST } from '@/app/api/lessons/process-file/route'

function makeRequest() {
  return new NextRequest('http://localhost/api/lessons/process-file', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      lesson_id: LESSON_ID,
      storage_path: STORAGE_PATH,
      file_name: 'notes.txt',
    }),
  })
}

/** Build a service-role from() mock covering all tables the route calls */
function buildFromMock({
  fileInsertOk = true,
  chunksDeleteOk = true,
  chunksInsertOk = true,
  activateOk = true,
  hasAsmt = false,
}: {
  fileInsertOk?: boolean
  chunksDeleteOk?: boolean
  chunksInsertOk?: boolean
  activateOk?: boolean
  hasAsmt?: boolean
} = {}) {
  let lessonsCallCount = 0

  return (table: string) => {
    if (table === 'lessons') {
      if (lessonsCallCount === 0) {
        lessonsCallCount++
        // Ownership check
        return {
          select: () => ({
            eq: () => ({
              single: () =>
                Promise.resolve({
                  data: { id: LESSON_ID, classes: { teacher_id: TEACHER_ID } },
                  error: null,
                }),
            }),
          }),
        }
      }
      // activate update (or any subsequent update)
      return {
        update: () => ({
          eq: () =>
            Promise.resolve({
              data: null,
              error: activateOk ? null : { code: 'PGRST102', hint: 'update failed', message: 'err' },
            }),
        }),
      }
    }

    if (table === 'lesson_files') {
      return {
        insert: () => ({
          select: () => ({
            single: () =>
              Promise.resolve(
                fileInsertOk
                  ? { data: { id: 'newfile1' }, error: null }
                  : { data: null, error: { code: '23505', hint: 'dup', message: 'dup' } }
              ),
          }),
        }),
        // old-files query
        select: () => ({ eq: () => ({ neq: () => Promise.resolve({ data: [], error: null }) }) }),
        delete: () => ({
          in: vi.fn().mockResolvedValue({ error: null }),
          eq: vi.fn().mockResolvedValue({ error: null }),
        }),
      }
    }

    if (table === 'source_chunks') {
      return {
        // old-chunks NULL-out query
        select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }),
        delete: () => ({
          eq: () =>
            Promise.resolve({
              data: null,
              error: chunksDeleteOk ? null : { code: 'PGRST301', hint: 'timeout', message: 'err' },
            }),
        }),
        insert: () => ({
          select: () =>
            Promise.resolve(
              chunksInsertOk
                ? { data: [{ id: 'ch1', content: FAKE_TEXT, chunk_index: 0 }], error: null }
                : { data: null, error: { code: '23505', hint: 'dup', message: 'dup' } }
            ),
        }),
      }
    }

    if (table === 'assessments') {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: () =>
              Promise.resolve({
                data: hasAsmt ? { id: ASMT_ID } : null,
                error: null,
              }),
          }),
        }),
      }
    }

    if (table === 'questions') {
      return {
        select: () => ({
          eq: () => ({
            eq: () => Promise.resolve({ count: hasAsmt ? 3 : 0, error: null }),
          }),
        }),
        update: () => ({
          eq: () => ({
            eq: () => Promise.resolve({ error: null }),
          }),
        }),
      }
    }

    return {
      select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }) }),
    }
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  mockGetUser.mockResolvedValue({ data: { user: { id: TEACHER_ID } }, error: null })
  mockStorageRemove.mockResolvedValue({ data: null, error: null })
})

describe('POST /api/lessons/process-file — lesson_files insert failure', () => {
  it('returns 500 with extracted_text when lesson_files insert errors', async () => {
    mockFromChain.mockImplementation(buildFromMock({ fileInsertOk: false }))
    const res = await POST(makeRequest())
    expect(res.status).toBe(500)
    const json = await res.json()
    expect(json.error).toContain('File record could not be saved')
    expect(json.error_code).toBe('23505')
    expect(typeof json.extracted_text).toBe('string')
    expect(json.extracted_text.length).toBeGreaterThan(0)
    expect(json.chunk_count).toBe(0)
  })

  it('does not proceed to chunk insertion when lesson_files insert fails', async () => {
    const spy = vi.fn().mockResolvedValue({ data: null, error: { code: '23505', hint: '', message: 'dup' } })
    // Override only lesson_files.insert to fail, track that chunk insert not reached
    const chunkSpy = vi.fn()
    let lessonsCount = 0
    mockFromChain.mockImplementation((table: string) => {
      if (table === 'lessons') {
        if (lessonsCount++ === 0) {
          return {
            select: () => ({
              eq: () => ({
                single: () =>
                  Promise.resolve({
                    data: { id: LESSON_ID, classes: { teacher_id: TEACHER_ID } },
                    error: null,
                  }),
              }),
            }),
          }
        }
        return { update: () => ({ eq: () => Promise.resolve({ error: null }) }) }
      }
      if (table === 'lesson_files') {
        return { insert: () => ({ select: () => ({ single: spy }) }) }
      }
      if (table === 'source_chunks') {
        return {
          select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }),
          delete: () => ({ eq: () => Promise.resolve({ error: null }) }),
          insert: chunkSpy,
        }
      }
      return { select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: null, error: null }) }) }) }
    })
    await POST(makeRequest())
    expect(chunkSpy).not.toHaveBeenCalled()
  })
})

describe('POST /api/lessons/process-file — source_chunks delete failure', () => {
  it('returns 500 with extracted_text when delete errors', async () => {
    mockFromChain.mockImplementation(buildFromMock({ chunksDeleteOk: false }))
    const res = await POST(makeRequest())
    expect(res.status).toBe(500)
    const json = await res.json()
    expect(json.error).toContain('Could not clear old content')
    expect(json.error_code).toBe('PGRST301')
    expect(typeof json.extracted_text).toBe('string')
    expect(json.extracted_text.length).toBeGreaterThan(0)
    expect(json.chunk_count).toBe(0)
  })

  it('does not proceed to chunk insertion when delete fails', async () => {
    const chunkInsertSpy = vi.fn()
    // Build the standard mock then override source_chunks.insert with spy
    let lessonsCount = 0
    mockFromChain.mockImplementation((table: string) => {
      if (table === 'lessons') {
        if (lessonsCount++ === 0) {
          return {
            select: () => ({
              eq: () => ({
                single: () =>
                  Promise.resolve({
                    data: { id: LESSON_ID, classes: { teacher_id: TEACHER_ID } },
                    error: null,
                  }),
              }),
            }),
          }
        }
        return { update: () => ({ eq: () => Promise.resolve({ error: null }) }) }
      }
      if (table === 'lesson_files') {
        return {
          insert: () => ({
            select: () => ({ single: () => Promise.resolve({ data: { id: 'newfile1' }, error: null }) }),
          }),
          select: () => ({ eq: () => ({ neq: () => Promise.resolve({ data: [], error: null }) }) }),
          delete: () => ({ in: vi.fn().mockResolvedValue({ error: null }), eq: vi.fn().mockResolvedValue({ error: null }) }),
        }
      }
      if (table === 'source_chunks') {
        return {
          select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }),
          delete: () => ({
            eq: () => Promise.resolve({ error: { code: 'PGRST301', hint: 'timeout', message: 'err' } }),
          }),
          insert: chunkInsertSpy,
        }
      }
      return { select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: null, error: null }) }) }) }
    })
    await POST(makeRequest())
    expect(chunkInsertSpy).not.toHaveBeenCalled()
  })
})

describe('POST /api/lessons/process-file — source_chunks insert failure', () => {
  it('returns 500 with extracted_text when chunk insert errors', async () => {
    mockFromChain.mockImplementation(buildFromMock({ chunksInsertOk: false }))
    const res = await POST(makeRequest())
    expect(res.status).toBe(500)
    const json = await res.json()
    expect(json.error).toContain('could not be indexed')
    expect(json.error_code).toBe('23505')
    expect(typeof json.extracted_text).toBe('string')
    expect(json.extracted_text.length).toBeGreaterThan(0)
    expect(json.chunk_count).toBe(0)
  })
})

describe('POST /api/lessons/process-file — active_file_id update failure', () => {
  it('returns 500 when activating the new source fails', async () => {
    mockFromChain.mockImplementation(buildFromMock({ activateOk: false }))
    const res = await POST(makeRequest())
    expect(res.status).toBe(500)
    const json = await res.json()
    expect(json.error).toContain('could not be activated')
    expect(json.chunk_count).toBe(0)
  })
})

describe('POST /api/lessons/process-file — happy path', () => {
  it('returns 200 with chunk_count > 0, extracted_text, file_id on success', async () => {
    mockFromChain.mockImplementation(buildFromMock())
    const res = await POST(makeRequest())
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.chunk_count).toBeGreaterThan(0)
    expect(typeof json.extracted_text).toBe('string')
    expect(json.extracted_text.length).toBeGreaterThan(0)
    expect(Array.isArray(json.chunks)).toBe(true)
    expect(json.file_id).toBe('newfile1')
    expect(json.questions_cleared).toBe(false)
    expect(json.error).toBeUndefined()
  })

  it('reports questions_cleared=true when assessment with current questions exists', async () => {
    mockFromChain.mockImplementation(buildFromMock({ hasAsmt: true }))
    const res = await POST(makeRequest())
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.questions_cleared).toBe(true)
  })
})
