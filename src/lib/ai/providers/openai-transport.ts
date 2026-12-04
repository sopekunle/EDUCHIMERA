/**
 * OpenAI-compatible Chat Completions transport.
 * Used for: OpenAI, 1min.ai, Google Gemini (OpenAI-compat mode), Mistral,
 * and custom OpenAI-compatible endpoints (after SSRF validation).
 *
 * Server-only. Never import from client components.
 */

const TIMEOUT_MS = 60_000
const MAX_RESPONSE_BYTES = 512 * 1024 // 512 KB safety cap on upstream response

export interface OpenAICallOptions {
  baseUrl: string
  apiKey: string
  model: string
  prompt: string
  /** Set false to disable response_format JSON mode (not all providers support it) */
  jsonMode?: boolean
}

export interface ProviderResponse {
  text: string
  /** Elapsed milliseconds */
  elapsed: number
  /** Provider's finish_reason — 'stop' means complete, 'length' means truncated */
  finish_reason: string | null
  /** Total tokens used (prompt + completion), for diagnostics only */
  total_tokens: number | null
}

export async function callOpenAICompatible(opts: OpenAICallOptions): Promise<ProviderResponse> {
  const { baseUrl, apiKey, model, prompt, jsonMode = true } = opts
  const url = `${baseUrl.replace(/\/$/, '')}/chat/completions`
  const startedAt = Date.now()

  const body: Record<string, unknown> = {
    model,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.3,
  }
  if (jsonMode) body.response_format = { type: 'json_object' }

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    // Refuse redirects to a different host
    redirect: 'error',
  })

  if (!response.ok) {
    // Never log the full body — it may contain prompt echoes or key hints
    const statusText = response.statusText || String(response.status)
    throw new Error(`Provider error ${response.status} ${statusText}`)
  }

  // Cap response size
  const contentLength = Number(response.headers.get('content-length') ?? 0)
  if (contentLength > MAX_RESPONSE_BYTES) {
    throw new Error('Provider response too large')
  }

  const json = await response.json()
  const choice = json?.choices?.[0]
  const content = choice?.message?.content
  if (typeof content !== 'string' || !content) {
    throw new Error('Provider returned empty content')
  }

  const finish_reason: string | null = choice?.finish_reason ?? null
  const total_tokens: number | null = json?.usage?.total_tokens ?? null

  // Detect truncation before returning — a truncated response will fail JSON
  // parsing in the caller, but surfacing this here gives a clearer error message.
  if (finish_reason === 'length') {
    throw new Error(
      `Provider truncated the response (finish_reason=length). ` +
      `Try requesting fewer questions per batch. ` +
      `tokens_used=${total_tokens ?? 'unknown'}`
    )
  }

  return { text: content, elapsed: Date.now() - startedAt, finish_reason, total_tokens }
}
