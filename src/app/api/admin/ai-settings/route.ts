/**
 * Admin AI settings API.
 * GET    — list saved configurations (no credential plaintext, no ciphertext)
 * PUT    — save/update a configuration atomically with audit and optional
 *          activation via save_and_activate_ai_config() RPC; upsert, activation,
 *          and accurate audit all run in one transaction — a failed activation
 *          rolls back the entire operation including the audit row
 * DELETE — remove a configuration atomically with audit via
 *          delete_ai_config_with_audit() RPC
 *
 * Both mutation RPCs run config change + audit write in a single Postgres
 * transaction so neither can succeed without the other.
 *
 * All handlers require admin role. Same-origin mutation enforced by Origin check.
 * Custom (user-editable-URL) presets are disabled; only named fixed presets accepted.
 * Credential ciphertext is computed server-side before passing to the RPC;
 * plaintext keys never appear in SQL.
 */

import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAdmin } from '@/lib/auth/require-admin'
import { createServiceClient } from '@/lib/supabase/server'
import { encryptCredential, loadEncryptionKey, redactKey } from '@/lib/ai/credentials'
import { PROVIDER_PRESETS, FIXED_PRESET_IDS } from '@/lib/ai/providers/presets'
import { isSameOrigin } from '@/lib/auth/same-origin'

// Zod schema for the PUT body
const putSchema = z.object({
  id: z.string().uuid().optional(),           // omit to create
  provider: z.string().min(1).max(50),
  model: z.string().min(1).max(200),
  api_key: z.string().optional(),             // empty/absent = preserve existing
  is_active: z.boolean().default(false),
})

export async function GET() {
  const auth = await requireAdmin()
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })

  const service = createServiceClient()
  const { data: configs, error } = await service
    .from('ai_provider_configs')
    .select('id, provider, protocol, base_url, model, encrypted_key, is_active, updated_at')
    .order('updated_at', { ascending: false })

  if (error) return NextResponse.json({ error: 'Failed to load configurations' }, { status: 500 })

  const safe = (configs ?? []).map((c) => ({
    id: c.id,
    provider: c.provider,
    protocol: c.protocol,
    base_url: c.base_url,
    model: c.model,
    key_saved: redactKey(c.encrypted_key),
    is_active: c.is_active,
    updated_at: c.updated_at,
  }))

  return NextResponse.json({ configs: safe })
}

export async function PUT(request: NextRequest) {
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

  const parsed = putSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })
  }

  const { id, provider, model, api_key, is_active } = parsed.data

  // Only named fixed presets accepted — custom editable-URL presets are disabled
  if (!FIXED_PRESET_IDS.has(provider)) {
    return NextResponse.json(
      { error: `Unknown or disabled provider: ${provider}` },
      { status: 400 }
    )
  }

  const preset = PROVIDER_PRESETS.find((p) => p.id === provider)!
  const base_url = preset.defaultBaseUrl
  const protocol = preset.protocol

  const service = createServiceClient()

  // Encrypt credential server-side before passing to RPC — plaintext never in SQL
  let encryptedKey: string | null = null
  let keyNonce: string | null = null
  let keyTag: string | null = null

  if (api_key && api_key.trim()) {
    let masterKey: string
    try {
      masterKey = loadEncryptionKey()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Encryption key error'
      return NextResponse.json({ error: msg }, { status: 500 })
    }
    const { ciphertext, nonce, tag } = encryptCredential(api_key.trim(), masterKey)
    encryptedKey = ciphertext
    keyNonce = nonce
    keyTag = tag
  }

  // Atomic upsert + optional activation + audit in one transaction.
  // The RPC records the actual activation outcome in the audit row, not
  // the requested value — so a failed activation never leaves a misleading audit.
  const { data: saveResult, error: saveErr } = await service.rpc(
    'save_and_activate_ai_config',
    {
      p_id:            id ?? null,
      p_provider:      provider,
      p_protocol:      protocol,
      p_base_url:      base_url,
      p_model:         model,
      p_encrypted_key: encryptedKey,
      p_key_nonce:     keyNonce,
      p_key_tag:       keyTag,
      p_admin_id:      auth.userId,
      p_activate:      is_active,
    }
  )

  if (saveErr) {
    if (saveErr.message?.includes('config_not_found')) {
      return NextResponse.json({ error: 'Configuration not found' }, { status: 404 })
    }
    if (saveErr.message?.includes('no_credential')) {
      return NextResponse.json(
        { error: 'Cannot activate: no API key saved for this configuration. Save a key first.' },
        { status: 400 }
      )
    }
    return NextResponse.json({ error: 'Failed to save configuration' }, { status: 500 })
  }

  const configId = (saveResult as { config_id: string }).config_id

  // Return the saved row (no credential data)
  const { data: saved } = await service
    .from('ai_provider_configs')
    .select('id, provider, protocol, base_url, model, encrypted_key, is_active, updated_at')
    .eq('id', configId)
    .single()

  return NextResponse.json({
    config: saved ? {
      ...saved,
      key_saved: redactKey(saved.encrypted_key),
      encrypted_key: undefined,
    } : null,
  })
}

export async function DELETE(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const auth = await requireAdmin()
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })

  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) {
    return NextResponse.json({ error: 'Missing or invalid id' }, { status: 400 })
  }

  const service = createServiceClient()

  // Atomic delete + audit in one transaction
  const { data: result, error: deleteErr } = await service.rpc(
    'delete_ai_config_with_audit',
    { p_id: id, p_admin_id: auth.userId }
  )

  if (deleteErr) {
    return NextResponse.json({ error: 'Failed to delete configuration' }, { status: 500 })
  }

  if (result === 'not_found') {
    return NextResponse.json({ error: 'Configuration not found' }, { status: 404 })
  }

  if (result === 'is_active') {
    return NextResponse.json(
      { error: 'Cannot delete the active configuration. Activate a different config first.' },
      { status: 409 }
    )
  }

  return NextResponse.json({ ok: true })
}
