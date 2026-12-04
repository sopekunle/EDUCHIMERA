/**
 * Route-handler tests for POST /api/lessons/save-text
 *
 * These tests call the actual POST handler with mocked Supabase responses.
 * They verify:
 *   1. delete failure  → 500 with error_code (not false success)
 *   2. insert failure  → 500 with error_code (not false success)
 *   3. happy path      → 200 with chunks array
 *   4. NULL-out step   → questions.update called with { source_chunk_id: null }
 *                        before source_chunks.delete, when chunks exist
 *   5. NULL-out skipped when no existing chunks (no-op optimisation)
 *
 * What is NOT covered here:
 *   - Live Supabase FK constraint (23503): schema-reviewed in
 *     001_init.sql line 127; fixed by migration 008 (ON DELETE SET NULL).
 *   - The authenticated RLS client path for delete/insert: the route uses
 *     the authenticated supabase client for those operations (teacher RLS).
 *     Mocked here with the same factory for simplicity.
 */

import { vi, describe, it, expect, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// ---- Stable test constants ------------------------------------------------
const LESSON_ID  = '33333333-3333-4333-a333-333333333333'
const TEACHER_ID = '44444444-4444-4444-a444-444444444444'

// ---- Per-test controllable spies ------------------------------------------
const mockGetUser         = vi.fn()
const mockAuthFromChain   = vi.fn()   // authenticated client .from()
const mockServiceFromChain = vi.fn()  // service-role client .from()

// ---- Module-level mocks (hoisted before imports) --------------------------

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: mockGetUser },
    from: mockAuthFromChain,
  }),
  createServiceClient: () => ({
    from: mockServiceFromChain,
  }),
}))

// ---- Import handler AFTER mocks -------------------------------------------
import { POST } from '@/app/api/lessons/save-text/route'

// ---- Helpers ---------------------------------------------------------------

function makeRequest(overrides?: { lesson_id?: string; text?: string }) {
  const body = {
    lesson_id: LESSON_ID,
    text: 'This is lesson content that is long enough to generate source chunks for the test run.',
    ...overrides,
  }
  return new NextRequest('http://localhost/api/lessons/save-text', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

/**
 * Wire up the authenticated client mock for the common pre-flight path:
 * - getUser → authenticated teacher
 * - lessons select (ownership) → success
 * - lessons update (pasted_text) → success
 * Then hand control to `afterTextSave` for the remaining calls.
 */
function setupAuthMock(afterTextSave: (table: string, op: string) => unknown) {
  mockGetUser.mockResolvedValue({ data: { user: { id: TEACHER_ID } } })

  let lessonsCallCount = 0
  mockAuthFromChain.mockImplementation((table: string) => {
    if (table === 'lessons') {
      lessonsCallCount++
      if (lessonsCallCount === 1) {
        // ownership select
        return {
          select: () => ({ eq: () => ({ single: () => Promise.resolve({
            data: { id: LESSON_ID, classes: { teacher_id: TEACHER_ID } },
            error: null,
          }) }) }),
        }
      }
      // pasted_text update
      return {
        update: () => ({ eq: () => Promise.resolve({ data: null, error: null }) }),
      }
    }
    // source_chunks delete / insert
    return afterTextSave(table, 'unknown')
  })
}

beforeEach(() => {
  vi.clearAllMocks()
})

// ============================================================================
// 1. delete failure → 500
// ============================================================================

describe('POST /api/lessons/save-text — source_chunks delete failure', () => {
  it('returns 500 with error_code when delete errors, not a false success', async () => {
    // Service-role: no existing chunks to NULL out
    mockServiceFromChain.mockImplementation(() => ({
      select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }),
      update: () => ({ in: () => Promise.resolve({ data: null, error: null }) }),
    }))

    setupAuthMock((table) => {
      if (table === 'source_chunks') {
        return {
          delete: () => ({ eq: () => Promise.resolve({ data: null, error: { code: '23503', hint: 'fk violation', message: 'err' } }) }),
          insert: vi.fn(),  // must NOT be called
        }
      }
      return { select: () => ({ eq: () => Promise.resolve({ data: null, error: null }) }) }
    })

    const res = await POST(makeRequest())
    expect(res.status).toBe(500)

    const json = await res.json()
    expect(json.error).toContain('Could not clear previous index entries')
    expect(json.error_code).toBe('23503')
    // No chunks key — this is an error response
    expect(json.chunks).toBeUndefined()
  })

  it('does not attempt chunk insert when delete fails', async () => {
    const insertSpy = vi.fn()

    mockServiceFromChain.mockImplementation(() => ({
      select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }),
    }))

    setupAuthMock((table) => {
      if (table === 'source_chunks') {
        return {
          delete: () => ({ eq: () => Promise.resolve({ data: null, error: { code: '23503', hint: '', message: 'err' } }) }),
          insert: insertSpy,
        }
      }
      return { select: () => ({ eq: () => Promise.resolve({ data: null, error: null }) }) }
    })

    await POST(makeRequest())
    expect(insertSpy).not.toHaveBeenCalled()
  })
})

// ============================================================================
// 2. insert failure → 500
// ============================================================================

describe('POST /api/lessons/save-text — source_chunks insert failure', () => {
  it('returns 500 with error_code when insert errors, not a false success', async () => {
    mockServiceFromChain.mockImplementation(() => ({
      select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }),
    }))

    setupAuthMock((table) => {
      if (table === 'source_chunks') {
        return {
          delete: () => ({ eq: () => Promise.resolve({ data: null, error: null }) }),
          insert: () => ({ select: () => Promise.resolve({
            data: null,
            error: { code: '23505', hint: 'dup', message: 'dup key' },
          }) }),
        }
      }
      return { select: () => ({ eq: () => Promise.resolve({ data: null, error: null }) }) }
    })

    const res = await POST(makeRequest())
    expect(res.status).toBe(500)

    const json = await res.json()
    expect(json.error).toContain('indexing failed')
    expect(json.error_code).toBe('23505')
    expect(json.chunks).toBeUndefined()
  })
})

// ============================================================================
// 3. Happy path → 200 with chunks
// ============================================================================

describe('POST /api/lessons/save-text — happy path', () => {
  it('returns 200 with a non-empty chunks array on full success', async () => {
    mockServiceFromChain.mockImplementation(() => ({
      select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }),
    }))

    setupAuthMock((table) => {
      if (table === 'source_chunks') {
        return {
          delete: () => ({ eq: () => Promise.resolve({ data: null, error: null }) }),
          insert: () => ({ select: () => Promise.resolve({
            data: [{ id: 'c1', content: 'chunk content', chunk_index: 0 }],
            error: null,
          }) }),
        }
      }
      return { select: () => ({ eq: () => Promise.resolve({ data: null, error: null }) }) }
    })

    const res = await POST(makeRequest())
    expect(res.status).toBe(200)

    const json = await res.json()
    expect(Array.isArray(json.chunks)).toBe(true)
    expect(json.chunks.length).toBeGreaterThan(0)
    expect(json.error).toBeUndefined()
  })
})

// ============================================================================
// 4. NULL-out step runs before delete when chunks exist
// ============================================================================

describe('POST /api/lessons/save-text — NULL-out before delete', () => {
  it('calls questions.update with source_chunk_id: null before deleting chunks', async () => {
    const callOrder: string[] = []
    const questionUpdateSpy = vi.fn().mockImplementation(() => {
      callOrder.push('questions_null_out')
      return { in: () => Promise.resolve({ data: null, error: null }) }
    })

    // Service-role returns two existing chunks
    mockServiceFromChain.mockImplementation((table: string) => {
      if (table === 'source_chunks') {
        return {
          select: () => ({ eq: () => Promise.resolve({
            data: [{ id: 'chunk-aaa' }, { id: 'chunk-bbb' }],
            error: null,
          }) }),
        }
      }
      if (table === 'questions') {
        return { update: questionUpdateSpy }
      }
      return { select: () => ({ eq: () => Promise.resolve({ data: null, error: null }) }) }
    })

    setupAuthMock((table) => {
      if (table === 'source_chunks') {
        return {
          delete: () => {
            callOrder.push('chunks_delete')
            return { eq: () => Promise.resolve({ data: null, error: null }) }
          },
          insert: () => ({ select: () => Promise.resolve({
            data: [{ id: 'c1', content: 'x', chunk_index: 0 }],
            error: null,
          }) }),
        }
      }
      return { select: () => ({ eq: () => Promise.resolve({ data: null, error: null }) }) }
    })

    const res = await POST(makeRequest())
    expect(res.status).toBe(200)

    // NULL-out must happen before delete
    expect(callOrder.indexOf('questions_null_out')).toBeLessThan(callOrder.indexOf('chunks_delete'))
    // update was called with the right payload
    expect(questionUpdateSpy).toHaveBeenCalledWith({ source_chunk_id: null })
  })

  it('skips the NULL-out query when no existing chunks are found', async () => {
    const questionUpdateSpy = vi.fn()

    // Service-role: empty chunk list
    mockServiceFromChain.mockImplementation((table: string) => {
      if (table === 'source_chunks') {
        return { select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) }
      }
      if (table === 'questions') {
        return { update: questionUpdateSpy }
      }
      return { select: () => ({ eq: () => Promise.resolve({ data: null, error: null }) }) }
    })

    setupAuthMock((table) => {
      if (table === 'source_chunks') {
        return {
          delete: () => ({ eq: () => Promise.resolve({ data: null, error: null }) }),
          insert: () => ({ select: () => Promise.resolve({
            data: [{ id: 'c1', content: 'x', chunk_index: 0 }],
            error: null,
          }) }),
        }
      }
      return { select: () => ({ eq: () => Promise.resolve({ data: null, error: null }) }) }
    })

    await POST(makeRequest())
    // No existing chunks → questions.update must NOT have been called
    expect(questionUpdateSpy).not.toHaveBeenCalled()
  })
})
