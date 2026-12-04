import { redirect } from 'next/navigation'
import { requireAdmin } from '@/lib/auth/require-admin'
import { createServiceClient } from '@/lib/supabase/server'
import { redactKey } from '@/lib/ai/credentials'
import { PROVIDER_PRESETS } from '@/lib/ai/providers/presets'
import { AISettingsForm } from './AISettingsForm'

export default async function AdminAIPage() {
  // Explicit admin check before any service-role DB read.
  // The layout also checks, but this page must not rely solely on the parent.
  const auth = await requireAdmin()
  if (!auth.ok) {
    redirect(auth.status === 401 ? '/sign-in' : '/teacher/dashboard')
  }

  const service = createServiceClient()
  const { data: configs } = await service
    .from('ai_provider_configs')
    .select('id, provider, protocol, base_url, model, encrypted_key, is_active, updated_at')
    .order('updated_at', { ascending: false })

  const safeConfigs = (configs ?? []).map((c) => ({
    id: c.id,
    provider: c.provider,
    protocol: c.protocol,
    base_url: c.base_url,
    model: c.model,
    key_saved: redactKey(c.encrypted_key),
    is_active: c.is_active,
    updated_at: c.updated_at,
  }))

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-100 mb-1">AI Provider Settings</h1>
        <p className="text-slate-400 text-sm">
          Configure which AI provider generates lesson questions.
          The active provider receives teacher lesson source text — choose a trusted vendor.
        </p>
      </div>

      <div className="bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs rounded-xl px-4 py-2.5 mb-6">
        ⚠️ <strong>Test connection makes a real API call</strong> and may incur charges from the selected vendor.
        Do not test with synthetic or invalid keys that could reveal information.
      </div>

      <AISettingsForm configs={safeConfigs} presets={PROVIDER_PRESETS} />
    </div>
  )
}
