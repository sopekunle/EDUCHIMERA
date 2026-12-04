/**
 * Anthropic Messages API transport.
 * Used for: Anthropic Claude and custom Anthropic Messages-compatible endpoints.
 *
 * Protocol: POST /v1/messages with x-api-key and anthropic-version headers.
 * Response: content[0].text (not choices[0].message.content).
 *
 * Server-only. Never import from client components.
 */

const TIMEOUT_MS = 60_000
const MAX_RESPONSE_BYTES = 512 * 1024
const ANTHROPIC_VERSION = '2023-06-01'

export interface AnthropicCallOptions {
  baseUrl: string
  apiKey: string
  model: string
  prompt: string
}

export interface ProviderResponse {
  text: string
  elapsed: number
  finish_reason: string | null
  total_tokens: number | null
}

export async function callAnthropicMessages(opts: AnthropicCallOptions): Promise<ProviderResponse> {
  const { baseUrl, apiKey, model, prompt } = opts
  const url = `${baseUrl.replace(/\/$/, '')}/messages`
  const startedAt = Date.now()

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': ANTHROPIC_VERSION,
    },
    body: JSON.stringify({
      model,
      max_tokens: 4096,
      messages: [{ role: 'user', content: prompt }],
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    redirect: 'error',
  })

  if (!response.ok) {
    const statusText = response.statusText || String(response.status)
    throw new Error(`Provider error ${response.status} ${statusText}`)
  }

  const contentLength = Number(response.headers.get('content-length') ?? 0)
  if (contentLength > MAX_RESPONSE_BYTES) {
    throw new Error('Provider response too large')
  }

  const json = await response.json()
  // Anthropic: { content: [ { type: 'text', text: '...' } ], stop_reason, usage }
  const block = Array.isArray(json?.content)
    ? json.content.find((b: { type: string }) => b.type === 'text')
    : null
  const text = block?.text
  if (typeof text !== 'string' || !text) {
    throw new Error('Provider returned empty content')
  }

  const finish_reason: string | null = json?.stop_reason ?? null
  const total_tokens: number | null =
    json?.usage ? (json.usage.input_tokens ?? 0) + (json.usage.output_tokens ?? 0) : null

  if (finish_reason === 'max_tokens') {
    throw new Error(
      `Provider truncated the response (stop_reason=max_tokens). ` +
      `Try requesting fewer questions per batch. ` +
      `tokens_used=${total_tokens ?? 'unknown'}`
    )
  }

  return { text, elapsed: Date.now() - startedAt, finish_reason, total_tokens }
}
