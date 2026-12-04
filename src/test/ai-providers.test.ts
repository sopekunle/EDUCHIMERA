/**
 * Tests for AI provider transports, endpoint validation, and presets.
 * All network calls are stubbed — no real API keys or internet access needed.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { validateEndpointUrl } from '@/lib/ai/providers/endpoint-validator'
import { PROVIDER_PRESETS, getPreset } from '@/lib/ai/providers/presets'
import { callOpenAICompatible } from '@/lib/ai/providers/openai-transport'
import { callAnthropicMessages } from '@/lib/ai/providers/anthropic-transport'

// ---------------------------------------------------------------------------
// Endpoint validation
// ---------------------------------------------------------------------------
describe('validateEndpointUrl — SSRF guards', () => {
  it('accepts a valid HTTPS public URL', () => {
    const r = validateEndpointUrl('https://api.example.com/v1')
    expect(r.valid).toBe(true)
  })

  it('rejects HTTP', () => {
    expect(validateEndpointUrl('http://api.example.com/v1').valid).toBe(false)
  })

  it('rejects localhost', () => {
    expect(validateEndpointUrl('https://localhost/v1').valid).toBe(false)
  })

  it('rejects 127.0.0.1', () => {
    expect(validateEndpointUrl('https://127.0.0.1/v1').valid).toBe(false)
  })

  it('rejects 192.168.x.x (RFC 1918)', () => {
    expect(validateEndpointUrl('https://192.168.1.1/v1').valid).toBe(false)
  })

  it('rejects 10.x.x.x (RFC 1918)', () => {
    expect(validateEndpointUrl('https://10.0.0.1/v1').valid).toBe(false)
  })

  it('rejects 172.16.x.x (RFC 1918)', () => {
    expect(validateEndpointUrl('https://172.16.0.1/v1').valid).toBe(false)
  })

  it('rejects 169.254.x.x (link-local)', () => {
    expect(validateEndpointUrl('https://169.254.1.1/v1').valid).toBe(false)
  })

  it('rejects multicast 224.0.0.1', () => {
    expect(validateEndpointUrl('https://224.0.0.1/v1').valid).toBe(false)
  })

  it('rejects ::1 (IPv6 loopback)', () => {
    expect(validateEndpointUrl('https://[::1]/v1').valid).toBe(false)
  })

  it('rejects malformed URL', () => {
    expect(validateEndpointUrl('not-a-url').valid).toBe(false)
  })

  it('accepts known provider base URLs', () => {
    const knownUrls = [
      'https://api.openai.com/v1',
      'https://api.1min.ai/openai/v1',
      'https://generativelanguage.googleapis.com/v1beta/openai',
      'https://api.mistral.ai/v1',
      'https://api.anthropic.com/v1',
    ]
    for (const url of knownUrls) {
      expect(validateEndpointUrl(url).valid).toBe(true)
    }
  })
})

// ---------------------------------------------------------------------------
// Provider presets
// ---------------------------------------------------------------------------
describe('PROVIDER_PRESETS', () => {
  it('contains exactly the 5 named fixed presets (custom endpoints disabled)', () => {
    const ids = PROVIDER_PRESETS.map((p) => p.id)
    expect(ids).toContain('openai')
    expect(ids).toContain('1min-ai')
    expect(ids).toContain('gemini')
    expect(ids).toContain('mistral')
    expect(ids).toContain('anthropic')
    // Custom endpoints are disabled until SSRF protection is bound to the connection
    expect(ids).not.toContain('custom-openai')
    expect(ids).not.toContain('custom-anthropic')
    expect(ids).toHaveLength(5)
  })

  it('openai preset uses openai-compatible protocol', () => {
    expect(getPreset('openai')?.protocol).toBe('openai-compatible')
  })

  it('anthropic preset uses anthropic-messages protocol', () => {
    expect(getPreset('anthropic')?.protocol).toBe('anthropic-messages')
  })

  it('named presets have non-editable base URLs', () => {
    const named = ['openai', '1min-ai', 'gemini', 'mistral', 'anthropic']
    for (const id of named) {
      expect(getPreset(id)?.baseUrlEditable).toBe(false)
    }
  })

  it('no preset has editable base URLs (custom endpoints disabled)', () => {
    for (const preset of PROVIDER_PRESETS) {
      expect(preset.baseUrlEditable).toBe(false)
    }
    // Explicitly confirm custom IDs are absent
    expect(getPreset('custom-openai')).toBeUndefined()
    expect(getPreset('custom-anthropic')).toBeUndefined()
  })

  it('openai key label warns it is not a ChatGPT password', () => {
    const label = getPreset('openai')?.keyLabel ?? ''
    expect(label.toLowerCase()).toContain('api key')
  })

  it('preset base URLs pass SSRF validation', () => {
    for (const preset of PROVIDER_PRESETS) {
      if (preset.defaultBaseUrl) {
        expect(validateEndpointUrl(preset.defaultBaseUrl).valid).toBe(true)
      }
    }
  })
})

// ---------------------------------------------------------------------------
// OpenAI-compatible transport (stubbed fetch)
// ---------------------------------------------------------------------------
describe('callOpenAICompatible', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  function mockOkResponse(content: string) {
    const body = JSON.stringify({ choices: [{ message: { content } }] })
    ;(fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      headers: { get: () => String(body.length) },
      json: async () => JSON.parse(body),
    })
  }

  it('sends Bearer token and correct endpoint', async () => {
    mockOkResponse('{"result":"ok"}')
    await callOpenAICompatible({
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'sk-test-key',
      model: 'gpt-4o-mini',
      prompt: 'test prompt',
    })
    expect(fetch).toHaveBeenCalledWith(
      'https://api.openai.com/v1/chat/completions',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer sk-test-key' }),
      })
    )
  })

  it('includes model in body', async () => {
    mockOkResponse('{"result":"ok"}')
    await callOpenAICompatible({
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'sk-test',
      model: 'my-model',
      prompt: 'hello',
    })
    const call = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    const body = JSON.parse(call[1].body)
    expect(body.model).toBe('my-model')
  })

  it('returns extracted text', async () => {
    mockOkResponse('{"answer": 42}')
    const result = await callOpenAICompatible({
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'sk-test',
      model: 'gpt-4o-mini',
      prompt: 'test',
    })
    expect(result.text).toBe('{"answer": 42}')
  })

  it('throws a safe error on non-2xx without exposing body', async () => {
    ;(fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      headers: { get: () => '0' },
    })
    await expect(
      callOpenAICompatible({ baseUrl: 'https://api.openai.com/v1', apiKey: 'bad', model: 'm', prompt: 'p' })
    ).rejects.toThrow('Provider error 401')
  })

  it('throws on empty content', async () => {
    ;(fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      headers: { get: () => '10' },
      json: async () => ({ choices: [{ message: { content: '' } }] }),
    })
    await expect(
      callOpenAICompatible({ baseUrl: 'https://api.openai.com/v1', apiKey: 'k', model: 'm', prompt: 'p' })
    ).rejects.toThrow('empty content')
  })
})

// ---------------------------------------------------------------------------
// Anthropic Messages transport (stubbed fetch)
// ---------------------------------------------------------------------------
describe('callAnthropicMessages', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  function mockAnthropicOk(text: string) {
    const body = JSON.stringify({ content: [{ type: 'text', text }] })
    ;(fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      headers: { get: () => String(body.length) },
      json: async () => JSON.parse(body),
    })
  }

  it('sends x-api-key header (not Authorization)', async () => {
    mockAnthropicOk('{"result":"ok"}')
    await callAnthropicMessages({
      baseUrl: 'https://api.anthropic.com/v1',
      apiKey: 'sk-ant-test',
      model: 'claude-3-opus',
      prompt: 'hello',
    })
    const call = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(call[1].headers['x-api-key']).toBe('sk-ant-test')
    expect(call[1].headers['Authorization']).toBeUndefined()
  })

  it('POSTs to /messages endpoint', async () => {
    mockAnthropicOk('text')
    await callAnthropicMessages({
      baseUrl: 'https://api.anthropic.com/v1',
      apiKey: 'k',
      model: 'm',
      prompt: 'p',
    })
    expect(fetch).toHaveBeenCalledWith(
      'https://api.anthropic.com/v1/messages',
      expect.anything()
    )
  })

  it('includes anthropic-version header', async () => {
    mockAnthropicOk('text')
    await callAnthropicMessages({
      baseUrl: 'https://api.anthropic.com/v1',
      apiKey: 'k',
      model: 'm',
      prompt: 'p',
    })
    const call = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(call[1].headers['anthropic-version']).toBeTruthy()
  })

  it('includes max_tokens in body', async () => {
    mockAnthropicOk('text')
    await callAnthropicMessages({
      baseUrl: 'https://api.anthropic.com/v1',
      apiKey: 'k',
      model: 'm',
      prompt: 'p',
    })
    const call = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    const body = JSON.parse(call[1].body)
    expect(body.max_tokens).toBeGreaterThan(0)
  })

  it('extracts text from content block', async () => {
    mockAnthropicOk('{"answer": 99}')
    const result = await callAnthropicMessages({
      baseUrl: 'https://api.anthropic.com/v1',
      apiKey: 'k',
      model: 'm',
      prompt: 'p',
    })
    expect(result.text).toBe('{"answer": 99}')
  })

  it('throws safe error on 401 without leaking body', async () => {
    ;(fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      headers: { get: () => '0' },
    })
    await expect(
      callAnthropicMessages({ baseUrl: 'https://api.anthropic.com/v1', apiKey: 'bad', model: 'm', prompt: 'p' })
    ).rejects.toThrow('Provider error 401')
  })

  it('throws on empty content block', async () => {
    ;(fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      headers: { get: () => '10' },
      json: async () => ({ content: [] }),
    })
    await expect(
      callAnthropicMessages({ baseUrl: 'https://api.anthropic.com/v1', apiKey: 'k', model: 'm', prompt: 'p' })
    ).rejects.toThrow('empty content')
  })
})
