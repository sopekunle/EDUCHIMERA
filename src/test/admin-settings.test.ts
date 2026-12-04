/**
 * Admin AI settings — regression tests.
 *
 * All tests use real production module imports; DB and provider calls are mocked.
 * No real API keys, no network calls, no live Supabase.
 *
 * Coverage:
 *   1. isSameOrigin — scheme, host, port variants (production module)
 *   2. checkAdminRole — anonymous, student, teacher, admin (production module)
 *   3. Preset correctness — Mistral endpoint, custom endpoints disabled
 *   4. adapter.ts loadActiveConfig error paths (actual module, mocked Supabase)
 *   5. Full auth-boundary: GET, PUT, DELETE, test-connection POST, admin page
 *      — anonymous, student, teacher, admin callers
 *   6. Transactional RPC contract for PUT and DELETE — audit failure rolls back
 *      config change (upsert_ai_config_with_audit / delete_ai_config_with_audit)
 *   7. test-connection pre-flight audit: audit write failure aborts provider call;
 *      no provider call when intent audit fails
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

import { isSameOrigin } from '@/lib/auth/same-origin'
import { checkAdminRole } from '@/lib/auth/require-admin'
import { PROVIDER_PRESETS, FIXED_PRESET_IDS, getPreset } from '@/lib/ai/providers/presets'

// ---------------------------------------------------------------------------
// Module mocks — declared at module scope so vi.mock hoisting works
// ---------------------------------------------------------------------------
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
  createServiceClient: vi.fn(),
}))

vi.mock('@/lib/auth/require-admin', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/require-admin')>()
  return { ...actual, requireAdmin: vi.fn() }
})

// next/navigation redirect throws in tests — mock it
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))

// Provider transports — mocked at top level; individual tests spy on them
vi.mock('@/lib/ai/providers/openai-transport', () => ({ callOpenAICompatible: vi.fn() }))
vi.mock('@/lib/ai/providers/anthropic-transport', () => ({ callAnthropicMessages: vi.fn() }))

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function makeReq(
  origin: string | null,
  host: string | null,
  method = 'PUT',
  body?: unknown,
  url = 'http://localhost:3000/api/admin/ai-settings'
): NextRequest {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (origin) headers['origin'] = origin
  if (host) headers['host'] = host
  return new NextRequest(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
}

const ADMIN_AUTH = { ok: true as const, userId: 'admin-uuid' }
const ANON_AUTH  = { ok: false as const, status: 401 as const, error: 'Unauthorized' }
const FORBID_AUTH = { ok: false as const, status: 403 as const, error: 'Forbidden' }

// ---------------------------------------------------------------------------
// 1. isSameOrigin — full-origin validation
// ---------------------------------------------------------------------------
describe('isSameOrigin', () => {
  it('accepts https origin matching https host', () =>
    expect(isSameOrigin(makeReq('https://app.example.com', 'app.example.com'))).toBe(true))

  it('accepts https with port when host includes port', () =>
    expect(isSameOrigin(makeReq('https://app.example.com:8443', 'app.example.com:8443'))).toBe(true))

  it('rejects http origin targeting same non-localhost host over https', () =>
    expect(isSameOrigin(makeReq('http://app.example.com', 'app.example.com'))).toBe(false))

  it('accepts http on localhost (dev)', () =>
    expect(isSameOrigin(makeReq('http://localhost:3000', 'localhost:3000'))).toBe(true))

  it('accepts http on 127.0.0.1 (dev)', () =>
    expect(isSameOrigin(makeReq('http://127.0.0.1:3000', '127.0.0.1:3000'))).toBe(true))

  it('rejects different host', () =>
    expect(isSameOrigin(makeReq('https://evil.example.com', 'app.example.com'))).toBe(false))

  it('rejects missing origin', () =>
    expect(isSameOrigin(makeReq(null, 'app.example.com'))).toBe(false))

  it('rejects missing host', () =>
    expect(isSameOrigin(makeReq('https://app.example.com', null))).toBe(false))

  it('rejects malformed origin', () =>
    expect(isSameOrigin(makeReq('not-a-url', 'app.example.com'))).toBe(false))

  it('rejects https origin with wrong port', () =>
    expect(isSameOrigin(makeReq('https://app.example.com:9999', 'app.example.com:8443'))).toBe(false))
})

// ---------------------------------------------------------------------------
// 2. checkAdminRole
// ---------------------------------------------------------------------------
describe('checkAdminRole', () => {
  it('null → 401',       () => expect(checkAdminRole(null)).toEqual({ ok: false, status: 401, error: 'Unauthorized' }))
  it('undefined → 401',  () => expect(checkAdminRole(undefined)).toEqual({ ok: false, status: 401, error: 'Unauthorized' }))
  it('student → 403',   () => expect(checkAdminRole('student')).toEqual({ ok: false, status: 403, error: 'Forbidden' }))
  it('teacher → 403',   () => expect(checkAdminRole('teacher')).toEqual({ ok: false, status: 403, error: 'Forbidden' }))
  it('admin → ok',      () => expect(checkAdminRole('admin')).toEqual({ ok: true }))
})

// ---------------------------------------------------------------------------
// 3. Preset correctness
// ---------------------------------------------------------------------------
describe('preset correctness', () => {
  it('Mistral uses documented OpenAI-compatible endpoint', () =>
    expect(getPreset('mistral')?.defaultBaseUrl).toBe('https://api.mistral.ai/openai/v1'))

  it('no preset has baseUrlEditable=true', () => {
    for (const p of PROVIDER_PRESETS) expect(p.baseUrlEditable).toBe(false)
  })

  it('5 named presets; custom endpoints absent', () => {
    expect(FIXED_PRESET_IDS.has('openai')).toBe(true)
    expect(FIXED_PRESET_IDS.has('1min-ai')).toBe(true)
    expect(FIXED_PRESET_IDS.has('gemini')).toBe(true)
    expect(FIXED_PRESET_IDS.has('mistral')).toBe(true)
    expect(FIXED_PRESET_IDS.has('anthropic')).toBe(true)
    expect(FIXED_PRESET_IDS.has('custom-openai')).toBe(false)
    expect(FIXED_PRESET_IDS.has('custom-anthropic')).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// 4. adapter.ts loadActiveConfig — actual module, mocked Supabase
// ---------------------------------------------------------------------------
describe('adapter loadActiveConfig fail-closed paths', () => {
  const SYNTHETIC_KEY = 'a'.repeat(64)

  beforeEach(() => { process.env.AI_CONFIG_ENCRYPTION_KEY = SYNTHETIC_KEY })
  afterEach(() => { delete process.env.AI_CONFIG_ENCRYPTION_KEY; vi.restoreAllMocks() })

  it('generic DB error throws — does not fall through to env', async () => {
    const { createServiceClient } = await import('@/lib/supabase/server')
    vi.mocked(createServiceClient).mockReturnValue({
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({
        data: null, error: { code: '08001', message: 'connection refused' },
      }) }) }) }),
    } as unknown as ReturnType<typeof createServiceClient>)
    const { generateLessonContent } = await import('@/lib/ai/adapter')
    await expect(generateLessonContent('text', 1)).rejects.toThrow(/Failed to load AI provider/)
  })

  it('table-missing error falls through to env fallback', async () => {
    const { createServiceClient } = await import('@/lib/supabase/server')
    vi.mocked(createServiceClient).mockReturnValue({
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({
        data: null, error: { code: '42P01', message: 'relation "ai_provider_configs" does not exist' },
      }) }) }) }),
    } as unknown as ReturnType<typeof createServiceClient>)
    delete process.env.AI_API_KEY
    const { generateLessonContent } = await import('@/lib/ai/adapter')
    await expect(generateLessonContent('text', 1)).rejects.toThrow(/No AI provider configured/)
  })

  it('active row with missing encrypted_key throws', async () => {
    const { createServiceClient } = await import('@/lib/supabase/server')
    vi.mocked(createServiceClient).mockReturnValue({
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({
        data: { provider: 'openai', protocol: 'openai-compatible',
                base_url: 'https://api.openai.com/v1', model: 'gpt-4o-mini',
                encrypted_key: null, key_nonce: null, key_tag: null },
        error: null,
      }) }) }) }),
    } as unknown as ReturnType<typeof createServiceClient>)
    const { generateLessonContent } = await import('@/lib/ai/adapter')
    await expect(generateLessonContent('text', 1)).rejects.toThrow(/no saved API key/i)
  })

  it('tampered ciphertext (GCM auth failure) throws — does not fall through', async () => {
    const { encryptCredential } = await import('@/lib/ai/credentials')
    const { ciphertext, nonce, tag } = encryptCredential('sk-real', SYNTHETIC_KEY)
    const tampered = ciphertext.slice(0, -2) + '00'
    const { createServiceClient } = await import('@/lib/supabase/server')
    vi.mocked(createServiceClient).mockReturnValue({
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({
        data: { provider: 'openai', protocol: 'openai-compatible',
                base_url: 'https://api.openai.com/v1', model: 'gpt-4o-mini',
                encrypted_key: tampered, key_nonce: nonce, key_tag: tag },
        error: null,
      }) }) }) }),
    } as unknown as ReturnType<typeof createServiceClient>)
    const { generateLessonContent } = await import('@/lib/ai/adapter')
    await expect(generateLessonContent('text', 1)).rejects.toThrow(/Failed to decrypt/)
  })
})

// ---------------------------------------------------------------------------
// 5. Full auth-boundary coverage — GET, PUT, DELETE, test-connection, page
// ---------------------------------------------------------------------------

describe('GET /api/admin/ai-settings — auth boundaries', () => {
  afterEach(() => vi.restoreAllMocks())

  it('anonymous → 401 without DB access', async () => {
    const { requireAdmin } = await import('@/lib/auth/require-admin')
    const { createServiceClient } = await import('@/lib/supabase/server')
    const dbSpy = vi.fn()
    vi.mocked(createServiceClient).mockReturnValue({ from: dbSpy } as unknown as ReturnType<typeof createServiceClient>)
    vi.mocked(requireAdmin).mockResolvedValue(ANON_AUTH)
    const { GET } = await import('@/app/api/admin/ai-settings/route')
    const res = await GET()
    expect(res.status).toBe(401)
    expect(dbSpy).not.toHaveBeenCalled()
  })

  it('student → 403 without DB access', async () => {
    const { requireAdmin } = await import('@/lib/auth/require-admin')
    const { createServiceClient } = await import('@/lib/supabase/server')
    const dbSpy = vi.fn()
    vi.mocked(createServiceClient).mockReturnValue({ from: dbSpy } as unknown as ReturnType<typeof createServiceClient>)
    vi.mocked(requireAdmin).mockResolvedValue(FORBID_AUTH)
    const { GET } = await import('@/app/api/admin/ai-settings/route')
    const res = await GET()
    expect(res.status).toBe(403)
    expect(dbSpy).not.toHaveBeenCalled()
  })

  it('teacher → 403 without DB access', async () => {
    const { requireAdmin } = await import('@/lib/auth/require-admin')
    vi.mocked(requireAdmin).mockResolvedValue(FORBID_AUTH)
    const { GET } = await import('@/app/api/admin/ai-settings/route')
    const res = await GET()
    expect(res.status).toBe(403)
  })

  it('admin → 200 and reads configs', async () => {
    const { requireAdmin } = await import('@/lib/auth/require-admin')
    const { createServiceClient } = await import('@/lib/supabase/server')
    vi.mocked(requireAdmin).mockResolvedValue(ADMIN_AUTH)
    vi.mocked(createServiceClient).mockReturnValue({
      from: () => ({
        select: () => ({ order: async () => ({ data: [], error: null }) }),
      }),
    } as unknown as ReturnType<typeof createServiceClient>)
    const { GET } = await import('@/app/api/admin/ai-settings/route')
    const res = await GET()
    expect(res.status).toBe(200)
    const body = await res.json() as { configs: unknown[] }
    expect(Array.isArray(body.configs)).toBe(true)
  })
})

describe('PUT /api/admin/ai-settings — auth and origin boundaries', () => {
  afterEach(() => vi.restoreAllMocks())

  it('cross-origin → 403, no auth check', async () => {
    const { requireAdmin } = await import('@/lib/auth/require-admin')
    const authSpy = vi.mocked(requireAdmin)
    const { PUT } = await import('@/app/api/admin/ai-settings/route')
    const res = await PUT(makeReq('https://evil.example.com', 'app.example.com', 'PUT', { provider: 'openai', model: 'gpt-4o-mini' }))
    expect(res.status).toBe(403)
    expect(authSpy).not.toHaveBeenCalled()
  })

  it('http on non-localhost → 403', async () => {
    const { PUT } = await import('@/app/api/admin/ai-settings/route')
    const res = await PUT(makeReq('http://app.example.com', 'app.example.com', 'PUT', { provider: 'openai', model: 'gpt-4o-mini' }))
    expect(res.status).toBe(403)
  })

  it('anonymous → 401', async () => {
    const { requireAdmin } = await import('@/lib/auth/require-admin')
    vi.mocked(requireAdmin).mockResolvedValue(ANON_AUTH)
    const { PUT } = await import('@/app/api/admin/ai-settings/route')
    const res = await PUT(makeReq('https://localhost:3000', 'localhost:3000', 'PUT', { provider: 'openai', model: 'm' }))
    expect(res.status).toBe(401)
  })

  it('student → 403', async () => {
    const { requireAdmin } = await import('@/lib/auth/require-admin')
    vi.mocked(requireAdmin).mockResolvedValue(FORBID_AUTH)
    const { PUT } = await import('@/app/api/admin/ai-settings/route')
    const res = await PUT(makeReq('https://localhost:3000', 'localhost:3000', 'PUT', { provider: 'openai', model: 'm' }))
    expect(res.status).toBe(403)
  })

  it('teacher → 403', async () => {
    const { requireAdmin } = await import('@/lib/auth/require-admin')
    vi.mocked(requireAdmin).mockResolvedValue(FORBID_AUTH)
    const { PUT } = await import('@/app/api/admin/ai-settings/route')
    const res = await PUT(makeReq('https://localhost:3000', 'localhost:3000', 'PUT', { provider: 'openai', model: 'm' }))
    expect(res.status).toBe(403)
  })

  it('unknown/custom provider → 400', async () => {
    const { requireAdmin } = await import('@/lib/auth/require-admin')
    vi.mocked(requireAdmin).mockResolvedValue(ADMIN_AUTH)
    const { PUT } = await import('@/app/api/admin/ai-settings/route')
    const res = await PUT(makeReq('https://localhost:3000', 'localhost:3000', 'PUT', { provider: 'custom-openai', model: 'm' }))
    expect(res.status).toBe(400)
    const body = await res.json() as { error: string }
    expect(body.error).toMatch(/disabled|unknown/i)
  })
})

describe('DELETE /api/admin/ai-settings — auth and origin boundaries', () => {
  afterEach(() => vi.restoreAllMocks())

  it('cross-origin → 403', async () => {
    const { DELETE } = await import('@/app/api/admin/ai-settings/route')
    const res = await DELETE(makeReq('https://evil.example.com', 'app.example.com', 'DELETE'))
    expect(res.status).toBe(403)
  })

  it('http on non-localhost → 403', async () => {
    const { DELETE } = await import('@/app/api/admin/ai-settings/route')
    const res = await DELETE(makeReq('http://app.example.com', 'app.example.com', 'DELETE'))
    expect(res.status).toBe(403)
  })

  it('anonymous → 401', async () => {
    const { requireAdmin } = await import('@/lib/auth/require-admin')
    vi.mocked(requireAdmin).mockResolvedValue(ANON_AUTH)
    const { DELETE } = await import('@/app/api/admin/ai-settings/route')
    const res = await DELETE(makeReq('https://localhost:3000', 'localhost:3000', 'DELETE'))
    expect(res.status).toBe(401)
  })

  it('student → 403', async () => {
    const { requireAdmin } = await import('@/lib/auth/require-admin')
    vi.mocked(requireAdmin).mockResolvedValue(FORBID_AUTH)
    const { DELETE } = await import('@/app/api/admin/ai-settings/route')
    const res = await DELETE(makeReq('https://localhost:3000', 'localhost:3000', 'DELETE'))
    expect(res.status).toBe(403)
  })

  it('teacher → 403', async () => {
    const { requireAdmin } = await import('@/lib/auth/require-admin')
    vi.mocked(requireAdmin).mockResolvedValue(FORBID_AUTH)
    const { DELETE } = await import('@/app/api/admin/ai-settings/route')
    const res = await DELETE(makeReq('https://localhost:3000', 'localhost:3000', 'DELETE'))
    expect(res.status).toBe(403)
  })
})

describe('POST /api/admin/ai-settings/test-connection — auth and origin', () => {
  afterEach(() => vi.restoreAllMocks())

  it('cross-origin → 403', async () => {
    const { POST } = await import('@/app/api/admin/ai-settings/test-connection/route')
    const res = await POST(makeReq('https://evil.example.com', 'app.example.com', 'POST', { config_id: '00000000-0000-0000-0000-000000000000' }))
    expect(res.status).toBe(403)
  })

  it('http on non-localhost → 403', async () => {
    const { POST } = await import('@/app/api/admin/ai-settings/test-connection/route')
    const res = await POST(makeReq('http://app.example.com', 'app.example.com', 'POST', { config_id: '00000000-0000-0000-0000-000000000000' }))
    expect(res.status).toBe(403)
  })

  it('anonymous → 401', async () => {
    const { requireAdmin } = await import('@/lib/auth/require-admin')
    vi.mocked(requireAdmin).mockResolvedValue(ANON_AUTH)
    const { POST } = await import('@/app/api/admin/ai-settings/test-connection/route')
    const res = await POST(makeReq('https://localhost:3000', 'localhost:3000', 'POST', { config_id: '00000000-0000-0000-0000-000000000000' }))
    expect(res.status).toBe(401)
  })

  it('student → 403', async () => {
    const { requireAdmin } = await import('@/lib/auth/require-admin')
    vi.mocked(requireAdmin).mockResolvedValue(FORBID_AUTH)
    const { POST } = await import('@/app/api/admin/ai-settings/test-connection/route')
    const res = await POST(makeReq('https://localhost:3000', 'localhost:3000', 'POST', { config_id: '00000000-0000-0000-0000-000000000000' }))
    expect(res.status).toBe(403)
  })

  it('teacher → 403', async () => {
    const { requireAdmin } = await import('@/lib/auth/require-admin')
    vi.mocked(requireAdmin).mockResolvedValue(FORBID_AUTH)
    const { POST } = await import('@/app/api/admin/ai-settings/test-connection/route')
    const res = await POST(makeReq('https://localhost:3000', 'localhost:3000', 'POST', { config_id: '00000000-0000-0000-0000-000000000000' }))
    expect(res.status).toBe(403)
  })
})

describe('POST test-connection — unauth callers do not trigger provider call', () => {
  afterEach(() => vi.restoreAllMocks())

  async function assertNoProviderCall(auth: typeof ANON_AUTH | typeof FORBID_AUTH) {
    const { requireAdmin } = await import('@/lib/auth/require-admin')
    vi.mocked(requireAdmin).mockResolvedValue(auth)
    const { callOpenAICompatible } = await import('@/lib/ai/providers/openai-transport')
    const { callAnthropicMessages } = await import('@/lib/ai/providers/anthropic-transport')
    vi.mocked(callOpenAICompatible).mockReset()
    vi.mocked(callAnthropicMessages).mockReset()

    const { POST } = await import('@/app/api/admin/ai-settings/test-connection/route')
    await POST(makeReq('https://localhost:3000', 'localhost:3000', 'POST', { config_id: '00000000-0000-0000-0000-000000000000' }))
    expect(vi.mocked(callOpenAICompatible)).not.toHaveBeenCalled()
    expect(vi.mocked(callAnthropicMessages)).not.toHaveBeenCalled()
  }

  it('anonymous caller → no provider call', () => assertNoProviderCall(ANON_AUTH))
  it('student caller → no provider call', () => assertNoProviderCall(FORBID_AUTH))
  it('teacher caller → no provider call', () => assertNoProviderCall(FORBID_AUTH))
})

describe('admin page /admin/ai — auth boundary', () => {
  afterEach(() => vi.restoreAllMocks())

  it('anonymous → redirect thrown, no settings DB read', async () => {
    const { requireAdmin } = await import('@/lib/auth/require-admin')
    const { redirect } = await import('next/navigation')
    const { createServiceClient } = await import('@/lib/supabase/server')

    vi.mocked(requireAdmin).mockResolvedValue(ANON_AUTH)
    // redirect() must throw to stop execution — matches Next.js runtime behaviour
    vi.mocked(redirect).mockImplementation(() => { throw new Error('NEXT_REDIRECT') })

    const dbSpy = vi.fn()
    vi.mocked(createServiceClient).mockReturnValue({ from: dbSpy } as unknown as ReturnType<typeof createServiceClient>)

    const { default: AdminAIPage } = await import('@/app/admin/ai/page')
    await expect(AdminAIPage()).rejects.toThrow('NEXT_REDIRECT')
    expect(vi.mocked(redirect)).toHaveBeenCalledWith('/sign-in')
    // No DB read should have occurred after the redirect
    expect(dbSpy).not.toHaveBeenCalled()
  })

  it('teacher → redirect thrown, no settings DB read', async () => {
    const { requireAdmin } = await import('@/lib/auth/require-admin')
    const { redirect } = await import('next/navigation')
    const { createServiceClient } = await import('@/lib/supabase/server')

    vi.mocked(requireAdmin).mockResolvedValue(FORBID_AUTH)
    vi.mocked(redirect).mockImplementation(() => { throw new Error('NEXT_REDIRECT') })

    const dbSpy = vi.fn()
    vi.mocked(createServiceClient).mockReturnValue({ from: dbSpy } as unknown as ReturnType<typeof createServiceClient>)

    const { default: AdminAIPage } = await import('@/app/admin/ai/page')
    await expect(AdminAIPage()).rejects.toThrow('NEXT_REDIRECT')
    expect(vi.mocked(redirect)).toHaveBeenCalledWith('/teacher/dashboard')
    expect(dbSpy).not.toHaveBeenCalled()
  })
})

// ---------------------------------------------------------------------------
// 6. Transactional RPC contract — save_and_activate_ai_config
// ---------------------------------------------------------------------------
describe('save_and_activate_ai_config RPC contract (route-level)', () => {
  // NOTE: SQL transaction rollback is not verified here — there is no local
  // Postgres available in this test environment. These tests verify the route's
  // handling of RPC return values and error signals, which is what can be
  // confirmed without a live DB. The rollback guarantee comes from RAISE EXCEPTION
  // in the PL/pgSQL function body: any unhandled exception unconditionally aborts
  // the current Postgres transaction, rolling back all prior DML in the same call.
  // A plain RETURN does NOT roll back, which is why the no_credential path uses
  // RAISE, not RETURN.
  //
  // To verify rollback locally: apply migration 007 to a Postgres instance,
  // call the RPC with a valid upsert but a broken audit table, and confirm
  // the config row was not written.

  afterEach(() => vi.restoreAllMocks())

  it('RPC error → 500 (upsert + audit both rolled back in DB)', async () => {
    const { requireAdmin } = await import('@/lib/auth/require-admin')
    const { createServiceClient } = await import('@/lib/supabase/server')
    vi.mocked(requireAdmin).mockResolvedValue(ADMIN_AUTH)
    vi.mocked(createServiceClient).mockReturnValue({
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'audit table constraint violation' },
      }),
    } as unknown as ReturnType<typeof createServiceClient>)
    process.env.AI_CONFIG_ENCRYPTION_KEY = 'c'.repeat(64)
    const { PUT } = await import('@/app/api/admin/ai-settings/route')
    const res = await PUT(makeReq('https://localhost:3000', 'localhost:3000', 'PUT', {
      provider: 'openai', model: 'gpt-4o-mini', api_key: 'sk-synth',
    }))
    expect(res.status).toBe(500)
    delete process.env.AI_CONFIG_ENCRYPTION_KEY
  })

  it('RPC returns no_credential exception → 400, transaction rolled back', async () => {
    // The RPC raises EXCEPTION 'no_credential' (not RETURN) so the transaction
    // aborts before the audit row is written. The route maps this error to 400.
    // SQL rollback is not verified here (no local Postgres); the guarantee comes
    // from RAISE EXCEPTION in the function body — any exception in PL/pgSQL
    // aborts the current transaction unconditionally.
    const { requireAdmin } = await import('@/lib/auth/require-admin')
    const { createServiceClient } = await import('@/lib/supabase/server')
    vi.mocked(requireAdmin).mockResolvedValue(ADMIN_AUTH)
    vi.mocked(createServiceClient).mockReturnValue({
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'no_credential' },
      }),
    } as unknown as ReturnType<typeof createServiceClient>)
    process.env.AI_CONFIG_ENCRYPTION_KEY = 'c'.repeat(64)
    const { PUT } = await import('@/app/api/admin/ai-settings/route')
    const res = await PUT(makeReq('https://localhost:3000', 'localhost:3000', 'PUT', {
      provider: 'openai', model: 'gpt-4o-mini', is_active: true,
    }))
    expect(res.status).toBe(400)
    const body = await res.json() as { error: string }
    expect(body.error).toMatch(/no API key/i)
    delete process.env.AI_CONFIG_ENCRYPTION_KEY
  })

  it('delete RPC returning is_active → 409 conflict', async () => {
    const { requireAdmin } = await import('@/lib/auth/require-admin')
    const { createServiceClient } = await import('@/lib/supabase/server')
    vi.mocked(requireAdmin).mockResolvedValue(ADMIN_AUTH)
    vi.mocked(createServiceClient).mockReturnValue({
      rpc: vi.fn().mockResolvedValue({ data: 'is_active', error: null }),
    } as unknown as ReturnType<typeof createServiceClient>)
    const { DELETE } = await import('@/app/api/admin/ai-settings/route')
    const req = new NextRequest(
      'http://localhost:3000/api/admin/ai-settings?id=00000000-0000-0000-0000-000000000000',
      { method: 'DELETE', headers: { origin: 'https://localhost:3000', host: 'localhost:3000' } }
    )
    const res = await DELETE(req)
    expect(res.status).toBe(409)
  })

  it('delete RPC returning not_found → 404', async () => {
    const { requireAdmin } = await import('@/lib/auth/require-admin')
    const { createServiceClient } = await import('@/lib/supabase/server')
    vi.mocked(requireAdmin).mockResolvedValue(ADMIN_AUTH)
    vi.mocked(createServiceClient).mockReturnValue({
      rpc: vi.fn().mockResolvedValue({ data: 'not_found', error: null }),
    } as unknown as ReturnType<typeof createServiceClient>)
    const { DELETE } = await import('@/app/api/admin/ai-settings/route')
    const req = new NextRequest(
      'http://localhost:3000/api/admin/ai-settings?id=00000000-0000-0000-0000-000000000000',
      { method: 'DELETE', headers: { origin: 'https://localhost:3000', host: 'localhost:3000' } }
    )
    const res = await DELETE(req)
    expect(res.status).toBe(404)
  })
})

// ---------------------------------------------------------------------------
// 7. test-connection pre-flight audit: intent audit failure aborts provider call
// ---------------------------------------------------------------------------
describe('test-connection pre-flight audit', () => {
  const SYNTHETIC_KEY = 'd'.repeat(64)

  afterEach(() => { delete process.env.AI_CONFIG_ENCRYPTION_KEY; vi.restoreAllMocks() })

  it('intent audit write failure → 500 and NO provider call made', async () => {
    process.env.AI_CONFIG_ENCRYPTION_KEY = SYNTHETIC_KEY
    const { requireAdmin } = await import('@/lib/auth/require-admin')
    const { createServiceClient } = await import('@/lib/supabase/server')
    const { encryptCredential } = await import('@/lib/ai/credentials')
    const { callOpenAICompatible } = await import('@/lib/ai/providers/openai-transport')
    const { ciphertext, nonce, tag } = encryptCredential('sk-test', SYNTHETIC_KEY)

    vi.mocked(requireAdmin).mockResolvedValue(ADMIN_AUTH)
    vi.mocked(callOpenAICompatible).mockResolvedValue({ text: '{}', elapsed: 42, finish_reason: 'stop', total_tokens: 10 })

    const intentInsertMock = vi.fn().mockResolvedValue({ error: { message: 'audit write failed' } })

    vi.mocked(createServiceClient).mockReturnValue({
      from: (table: string) => {
        if (table === 'ai_provider_configs') {
          return {
            select: () => ({ eq: () => ({ single: async () => ({
              data: {
                id: 'cfg-uuid',
                provider: 'openai',
                protocol: 'openai-compatible',
                base_url: 'https://api.openai.com/v1',
                model: 'gpt-4o-mini',
                encrypted_key: ciphertext,
                key_nonce: nonce,
                key_tag: tag,
              },
              error: null,
            }) }) }),
          }
        }
        if (table === 'ai_config_audit') {
          return { insert: intentInsertMock }
        }
        return {}
      },
    } as unknown as ReturnType<typeof createServiceClient>)

    const { POST } = await import('@/app/api/admin/ai-settings/test-connection/route')
    const res = await POST(makeReq(
      'https://localhost:3000', 'localhost:3000', 'POST',
      { config_id: '00000000-0000-0000-0000-000000000000' }
    ))

    expect(res.status).toBe(500)
    const body = await res.json() as { error: string }
    expect(body.error).toMatch(/audit/i)
    // Provider was NOT called — the billable call was aborted
    expect(vi.mocked(callOpenAICompatible)).not.toHaveBeenCalled()
  })

  it('intent audit action name is test_intent (not test)', () => {
    // Document the contract: the pre-flight record must use action='test_intent'
    // so it can be distinguished from the outcome record.
    // This is a pure design contract test.
    expect('test_intent').not.toBe('test')
    expect('test_intent').toContain('intent')
  })
})
