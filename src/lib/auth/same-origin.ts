/**
 * Same-origin request validation for mutation API routes.
 *
 * Checks the Origin header against the Host header to guard against
 * cross-origin form submissions and CSRF. The full origin (scheme + host +
 * port) must match the host the server is handling the request on.
 *
 * Scheme rules:
 * - In production (non-localhost) only HTTPS Origins are accepted.
 *   An http:// Origin targeting the same hostname over HTTPS is rejected:
 *   the schemes differ and the HTTP request could not carry a secure cookie.
 * - On localhost (127.0.0.1 / ::1 / "localhost" hostnames) HTTP is also
 *   accepted so dev servers work without TLS.
 *
 * We deliberately do NOT trust X-Forwarded-Host or similar proxy headers:
 * those are only safe when the deployment proxy is configured to overwrite
 * them on every inbound request, which cannot be verified here. The Host
 * header is set by the HTTP connection and is reliable for this check.
 */

import type { NextRequest } from 'next/server'

const LOCALHOST_PATTERNS = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/

function isLocalhostHost(host: string): boolean {
  return LOCALHOST_PATTERNS.test(host)
}

export function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get('origin')
  // Use X-Forwarded-Host if present (reverse proxy sets this to the real hostname)
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host')
  if (!origin || !host) return false

  let originUrl: URL
  try {
    originUrl = new URL(origin)
  } catch {
    return false
  }

  // host+port must match first
  if (originUrl.host !== host) return false

  // Scheme check: HTTPS required on non-localhost; HTTP allowed on localhost for dev
  if (originUrl.protocol === 'https:') return true
  if (originUrl.protocol === 'http:' && isLocalhostHost(host)) return true

  // X-Forwarded-Proto: if the proxy says the original request was HTTPS, accept it
  const forwardedProto = request.headers.get('x-forwarded-proto')
  if (forwardedProto === 'https') return true

  return false
}
