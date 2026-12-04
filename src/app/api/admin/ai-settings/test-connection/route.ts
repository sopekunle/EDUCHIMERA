/**
 * Admin test-connection endpoint.
 * Sends a minimal synthetic prompt to the specified configuration.
 * Returns only: success, provider, model, elapsed_ms, and a sanitized error
 * category — never credentials, prompt content, or raw upstream response.
 *
 * Order of operations (audit-first design):
 *   1. Auth + origin check
 *   2. Load config from DB
 *   3. Write an 'intent' audit record — if this fails, abort WITHOUT calling
 *      the provider. This ensures every billable call is preceded by an audit
 *      entry and prevents charges that cannot be traced.
 *   4. Decrypt credential (in memory only, never logged or persisted)
 *   5. Make the provider call
 *   6. Write the 'test' outcome audit record (sanitized — no prompt, credential,
 *      or raw response body). If this write fails, still return the provider
 *      result to the admin; the intent record already exists.
 *
 * This is a REAL API call. The admin dashboard shows a warning that it may
 * incur charges before allowing the call.
 */

import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAdmin } from '@/lib/auth/require-admin'
import { createServiceClient } from '@/lib/supabase/server'
import { decryptCredential, loadEncryptionKey } from '@/lib/ai/credentials'
import { callOpenAICompatible } from '@/lib/ai/providers/openai-transport'
import { callAnthropicMessages } from '@/lib/ai/providers/anthropic-transport'
import { isSameOrigin } from '@/lib/auth/same-origin'

const bodySchema = z.object({
  config_id: z.string().uuid(),
})

// Minimal synthetic test prompt — no lesson data, no user input
const TEST_PROMPT =
  'Reply with this exact JSON only: {"test":"ok","source":"educhimera-connection-test"}'

function sanitizeError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err)
  if (msg.includes('401') || msg.includes('Unauthorized')) return 'Authentication failed (check API key)'
  if (msg.includes('403') || msg.includes('Forbidden')) return 'Authorization failed'
  if (msg.includes('429')) return 'Rate limit exceeded'
  if (msg.includes('timeout') || msg.includes('AbortError')) return 'Request timed out'
  if (msg.includes('empty content')) return 'Provider returned no content'
  if (msg.includes('too large')) return 'Provider response too large'
  if (msg.includes('redirect')) return 'Provider redirected to a different host (blocked)'
  // Generic — never forward the raw message which may contain credential fragments
  return 'Provider error (check model name and endpoint)'
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const auth = await requireAdmin()
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })
  }

  const service = createServiceClient()
  const { data: config, error: dbErr } = await service
    .from('ai_provider_configs')
    .select('id, provider, protocol, base_url, model, encrypted_key, key_nonce, key_tag')
    .eq('id', parsed.data.config_id)
    .single()

  if (dbErr || !config) {
    return NextResponse.json({ error: 'Configuration not found' }, { status: 404 })
  }

  if (!config.encrypted_key) {
    return NextResponse.json({ error: 'No API key saved for this configuration' }, { status: 400 })
  }

  // Write intent audit BEFORE decrypting or calling the provider.
  // If this fails, abort — the billable call must have an audit trail.
  const { error: intentAuditErr } = await service.from('ai_config_audit').insert({
    admin_id: auth.userId,
    config_id: config.id,
    action: 'test_intent',
    details: { provider: config.provider, model: config.model },
  })
  if (intentAuditErr) {
    return NextResponse.json(
      { error: 'Failed to write audit record; provider call aborted' },
      { status: 500 }
    )
  }

  // Decrypt credential in memory only — never log, never persist
  let apiKey: string
  try {
    const masterKey = loadEncryptionKey()
    apiKey = decryptCredential(config.encrypted_key, config.key_nonce, config.key_tag, masterKey)
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Decryption error'
    return NextResponse.json({ error: msg }, { status: 500 })
  }

  const startedAt = Date.now()

  try {
    if (config.protocol === 'anthropic-messages') {
      await callAnthropicMessages({
        baseUrl: config.base_url,
        apiKey,
        model: config.model,
        prompt: TEST_PROMPT,
      })
    } else {
      await callOpenAICompatible({
        baseUrl: config.base_url,
        apiKey,
        model: config.model,
        prompt: TEST_PROMPT,
        jsonMode: false, // not all providers support json_object in test mode
      })
    }

    // Outcome audit — best-effort after the call succeeds; never includes
    // the prompt text, credential value, or raw response body
    await service.from('ai_config_audit').insert({
      admin_id: auth.userId,
      config_id: config.id,
      action: 'test',
      details: { success: true, elapsed_ms: Date.now() - startedAt },
    })

    return NextResponse.json({
      success: true,
      provider: config.provider,
      model: config.model,
      elapsed_ms: Date.now() - startedAt,
    })
  } catch (err) {
    // Outcome audit — best-effort; never forward the raw error body
    await service.from('ai_config_audit').insert({
      admin_id: auth.userId,
      config_id: config.id,
      action: 'test',
      details: { success: false },
    })

    return NextResponse.json({
      success: false,
      provider: config.provider,
      model: config.model,
      error: sanitizeError(err),
    })
  }
}
