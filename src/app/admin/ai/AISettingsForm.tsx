'use client'

import { useState } from 'react'
import { Loader2, CheckCircle2, XCircle, Trash2, Zap, Plus } from 'lucide-react'
import type { ProviderPreset } from '@/lib/ai/providers/presets'

interface SavedConfig {
  id: string
  provider: string
  protocol: string
  base_url: string
  model: string
  key_saved: 'Key saved' | null
  is_active: boolean
  updated_at: string
}

interface Props {
  configs: SavedConfig[]
  presets: ProviderPreset[]
}

type FormState = {
  provider: string
  protocol: string
  base_url: string
  model: string
  api_key: string  // empty = preserve existing
  is_active: boolean
}

export function AISettingsForm({ configs: initial, presets }: Props) {
  const [configs, setConfigs] = useState<SavedConfig[]>(initial)
  const [form, setForm] = useState<FormState | null>(null)
  const [editId, setEditId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [testResult, setTestResult] = useState<{ id: string; ok: boolean; msg: string } | null>(null)

  function openNew() {
    const first = presets[0]
    setForm({
      provider: first.id,
      protocol: first.protocol,
      base_url: first.defaultBaseUrl,
      model: '',
      api_key: '',
      is_active: configs.length === 0,
    })
    setEditId(null)
    setError(null)
    setSuccess(null)
  }

  function openEdit(c: SavedConfig) {
    setForm({
      provider: c.provider,
      protocol: c.protocol,
      base_url: c.base_url,
      model: c.model,
      api_key: '',  // never prefill; empty = preserve
      is_active: c.is_active,
    })
    setEditId(c.id)
    setError(null)
    setSuccess(null)
  }

  function handlePresetChange(presetId: string) {
    const preset = presets.find((p) => p.id === presetId)
    if (!preset || !form) return
    setForm({
      ...form,
      provider: preset.id,
      protocol: preset.protocol,
      base_url: preset.baseUrlEditable ? form.base_url : preset.defaultBaseUrl,
    })
  }

  async function handleSave() {
    if (!form) return
    setSaving(true); setError(null); setSuccess(null)

    const res = await fetch('/api/admin/ai-settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: editId ?? undefined, ...form }),
    })
    const json = await res.json()
    if (!res.ok) { setError(json.error ?? 'Save failed'); setSaving(false); return }

    setSuccess('Configuration saved.')
    setSaving(false)
    setForm(null)
    setEditId(null)

    // Reload list
    const listRes = await fetch('/api/admin/ai-settings')
    const listJson = await listRes.json()
    if (listRes.ok) setConfigs(listJson.configs ?? [])
  }

  async function handleDelete(id: string) {
    if (!confirm('Delete this configuration? This cannot be undone.')) return
    setError(null); setSuccess(null)

    const res = await fetch(`/api/admin/ai-settings?id=${id}`, { method: 'DELETE' })
    const json = await res.json()
    if (!res.ok) { setError(json.error ?? 'Delete failed'); return }

    setSuccess('Configuration deleted.')
    setConfigs((prev) => prev.filter((c) => c.id !== id))
  }

  async function handleTest(id: string) {
    setTesting(id); setTestResult(null); setError(null)

    const res = await fetch('/api/admin/ai-settings/test-connection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config_id: id }),
    })
    const json = await res.json()
    setTesting(null)
    if (!res.ok && !json.success) {
      setTestResult({ id, ok: false, msg: json.error ?? 'Test failed' })
    } else if (json.success) {
      setTestResult({ id, ok: true, msg: `Connected (${json.elapsed_ms}ms)` })
    } else {
      setTestResult({ id, ok: false, msg: json.error ?? 'Test failed' })
    }
  }

  const activePreset = form ? presets.find((p) => p.id === form.provider) : null

  return (
    <div className="space-y-4">
      {error && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-sm rounded-xl px-4 py-3 flex items-center gap-2">
          <XCircle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}
      {success && (
        <div className="bg-teal-500/10 border border-teal-500/30 text-teal-300 text-sm rounded-xl px-4 py-3 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {success}
        </div>
      )}

      {/* Existing configs */}
      {configs.map((c) => (
        <div key={c.id} className={`card border ${c.is_active ? 'border-teal-500/40' : 'border-slate-700'}`}>
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="font-semibold text-slate-100 text-sm">{c.provider}</span>
                {c.is_active && <span className="badge-teal text-xs">Active</span>}
                <span className="badge bg-slate-700/50 text-slate-400 border border-slate-600 text-xs">{c.protocol}</span>
              </div>
              <div className="text-xs text-slate-500">{c.base_url} · {c.model}</div>
              <div className="text-xs text-slate-600 mt-0.5">
                Key: {c.key_saved ?? 'Not set'}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => handleTest(c.id)}
                disabled={testing === c.id || !c.key_saved}
                title={!c.key_saved ? 'Save an API key first' : 'Test connection (may incur charges)'}
                className="btn-secondary text-xs flex items-center gap-1"
              >
                {testing === c.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Zap className="w-3 h-3" />}
                Test
              </button>
              <button onClick={() => openEdit(c)} className="btn-secondary text-xs">Edit</button>
              <button onClick={() => handleDelete(c.id)} className="text-slate-500 hover:text-red-400 p-1">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
          {testResult?.id === c.id && (
            <div className={`mt-3 text-xs rounded-lg px-3 py-2 ${testResult.ok ? 'bg-teal-500/10 text-teal-300' : 'bg-red-500/10 text-red-300'}`}>
              {testResult.ok ? '✓ ' : '✗ '}{testResult.msg}
            </div>
          )}
        </div>
      ))}

      {/* Add/edit form */}
      {form ? (
        <div className="card border border-indigo-500/30">
          <h3 className="font-semibold text-slate-100 text-sm mb-4">
            {editId ? 'Edit configuration' : 'Add configuration'}
          </h3>
          <div className="space-y-3">
            <div>
              <label className="text-xs text-slate-500 block mb-1">Provider</label>
              <select
                className="input text-sm w-full"
                value={form.provider}
                onChange={(e) => handlePresetChange(e.target.value)}
              >
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
            </div>

            {activePreset?.baseUrlEditable && (
              <div>
                <label className="text-xs text-slate-500 block mb-1">Base URL (HTTPS required)</label>
                <input
                  className="input text-sm w-full font-mono"
                  placeholder="https://your-endpoint.example.com/v1"
                  value={form.base_url}
                  onChange={(e) => setForm({ ...form, base_url: e.target.value })}
                />
              </div>
            )}

            <div>
              <label className="text-xs text-slate-500 block mb-1">Model ID</label>
              <input
                className="input text-sm w-full font-mono"
                placeholder="e.g. gpt-4o-mini, claude-3-haiku-20240307"
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
              />
            </div>

            <div>
              <label className="text-xs text-slate-500 block mb-1">
                {activePreset?.keyLabel ?? 'API key'}
                {editId && <span className="text-slate-600 ml-1">(leave blank to keep existing)</span>}
              </label>
              <input
                type="password"
                className="input text-sm w-full font-mono"
                placeholder={activePreset?.keyPlaceholder ?? 'Enter API key'}
                value={form.api_key}
                onChange={(e) => setForm({ ...form, api_key: e.target.value })}
                autoComplete="off"
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="is_active"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                className="rounded"
              />
              <label htmlFor="is_active" className="text-xs text-slate-400">
                Activate on save (makes this the active provider for question generation)
              </label>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={handleSave}
                disabled={saving}
                className="btn-primary text-sm flex items-center gap-2"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save
              </button>
              <button
                onClick={() => { setForm(null); setEditId(null); setError(null) }}
                className="btn-secondary text-sm"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : (
        <button onClick={openNew} className="btn-secondary text-sm flex items-center gap-2">
          <Plus className="w-4 h-4" /> Add provider
        </button>
      )}

      {configs.length === 0 && !form && (
        <div className="text-center py-8 text-slate-500 text-sm">
          No provider configured. Add one above to enable AI question generation.
          <br />
          <span className="text-xs text-slate-600 mt-1 block">
            Without a provider, teachers can still use manually created questions.
          </span>
        </div>
      )}
    </div>
  )
}
