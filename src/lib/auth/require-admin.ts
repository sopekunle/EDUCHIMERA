/**
 * Server-side admin authorization helpers.
 * Import only in API routes and server components — never in client bundles.
 */

import { createClient, createServiceClient } from '@/lib/supabase/server'

export type AdminCheckResult =
  | { ok: true }
  | { ok: false; status: 401 | 403; error: string }

/**
 * Pure role check — does not touch the database.
 * Used directly in tests and as the final gate in requireAdmin().
 */
export function checkAdminRole(role: string | null | undefined): AdminCheckResult {
  if (role == null) return { ok: false, status: 401, error: 'Unauthorized' }
  if (role !== 'admin') return { ok: false, status: 403, error: 'Forbidden' }
  return { ok: true }
}

/**
 * Full server-side admin check for use in API routes and server components.
 * Verifies the session exists AND the authenticated user's profile role is 'admin'.
 * Uses the service-role client for the profile read to bypass RLS reliably.
 *
 * Returns { ok: true, userId } on success, or { ok: false, status, error } on failure.
 */
export async function requireAdmin(): Promise<
  { ok: true; userId: string } | { ok: false; status: 401 | 403; error: string }
> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return { ok: false, status: 401, error: 'Unauthorized' }

  const service = createServiceClient()
  const { data: profile } = await service
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  const check = checkAdminRole(profile?.role)
  if (!check.ok) return check

  return { ok: true, userId: user.id }
}
