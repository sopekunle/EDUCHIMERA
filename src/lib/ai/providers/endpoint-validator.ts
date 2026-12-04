/**
 * SSRF protection for custom provider endpoints.
 *
 * Requirements enforced:
 *   - Must be HTTPS
 *   - Hostname must not be localhost, 127.x, ::1, or other loopback
 *   - Must not be a private (RFC 1918), link-local (169.254.x), or
 *     multicast (224.x–239.x) IPv4 address
 *   - Must not be IPv6 private/loopback (::1, fc00::/7, fe80::/10)
 *   - Must be a syntactically valid URL with an explicit hostname
 *
 * We validate by hostname string pattern only (no DNS resolution at config
 * time). This covers most cases; a resolved IP check would require an extra
 * DNS lookup on every request and is deferred.
 *
 * Redirect policy: the fetch callers set redirect:'error' so a redirect to a
 * different host is refused at the network layer. No special handling needed here.
 */

export type EndpointValidationResult =
  | { valid: true; url: URL }
  | { valid: false; reason: string }

// IPv4 private/loopback/link-local/multicast ranges
const PRIVATE_IPV4 = [
  /^127\./,                    // loopback
  /^10\./,                     // RFC 1918
  /^172\.(1[6-9]|2\d|3[01])\./, // RFC 1918
  /^192\.168\./,               // RFC 1918
  /^169\.254\./,               // link-local
  /^(22[4-9]|23\d)\./,         // multicast 224–239
  /^0\./,                      // 0.x reserved
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, // CGNAT 100.64/10
]

// IPv6 blocked ranges (string pattern on lowercased hostname)
const BLOCKED_IPV6 = [
  /^::1$/,                      // loopback
  /^\[::1\]$/,
  /^fc/,                        // unique local fc00::/7
  /^fd/,                        // unique local
  /^fe8/,                       // link-local fe80::/10
  /^fe9/,
  /^fea/,
  /^feb/,
  /^\[fc/,
  /^\[fd/,
  /^\[fe8/,
]

function isBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '') // strip IPv6 brackets

  // Loopback names
  if (h === 'localhost' || h === 'localhost.localdomain') return true

  // Private IPv4
  for (const pattern of PRIVATE_IPV4) {
    if (pattern.test(h)) return true
  }

  // Blocked IPv6
  for (const pattern of BLOCKED_IPV6) {
    if (pattern.test(h)) return true
  }

  // Bare IP with no dots (e.g. single-label hostnames that resolve locally)
  // Allow multi-label public hostnames only
  if (/^\d+$/.test(h)) return true

  return false
}

export function validateEndpointUrl(raw: string): EndpointValidationResult {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return { valid: false, reason: 'Invalid URL' }
  }

  if (url.protocol !== 'https:') {
    return { valid: false, reason: 'URL must use HTTPS' }
  }

  if (!url.hostname) {
    return { valid: false, reason: 'URL must have a hostname' }
  }

  if (isBlockedHost(url.hostname)) {
    return {
      valid: false,
      reason: 'URL hostname is a loopback, private, link-local, or multicast address',
    }
  }

  return { valid: true, url }
}
