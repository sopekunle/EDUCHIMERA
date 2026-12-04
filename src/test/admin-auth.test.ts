/**
 * Admin role and auth boundary tests.
 *
 * These are pure-logic tests covering:
 *   - signUpSchema still strips / ignores role (no self-promotion via metadata)
 *   - requireAdmin logic (role check, unauthenticated, wrong role)
 *   - admin role value is distinct from teacher/student
 *
 * DB-layer protection (RLS, trigger hard-codes 'student') is documented in
 * signup-role.test.ts and cannot be unit-tested without a live DB.
 */
import { describe, it, expect } from 'vitest'
import { signUpSchema } from '@/lib/validation/schemas'
import { checkAdminRole } from '@/lib/auth/require-admin'

describe('signup cannot self-promote to admin', () => {
  const base = { email: 'a@b.com', password: 'Password1!', full_name: 'User' }

  it('admin role stripped from sign-up payload', () => {
    const result = signUpSchema.safeParse({ ...base, role: 'admin' })
    expect(result.success).toBe(true)
    if (result.success) expect('role' in result.data).toBe(false)
  })

  it('teacher role stripped from sign-up payload', () => {
    const result = signUpSchema.safeParse({ ...base, role: 'teacher' })
    expect(result.success).toBe(true)
    if (result.success) expect('role' in result.data).toBe(false)
  })
})

describe('checkAdminRole — pure role check', () => {
  it('returns ok for admin role', () => {
    expect(checkAdminRole('admin')).toEqual({ ok: true })
  })

  it('returns 403 for teacher role', () => {
    expect(checkAdminRole('teacher')).toEqual({ ok: false, status: 403, error: 'Forbidden' })
  })

  it('returns 403 for student role', () => {
    expect(checkAdminRole('student')).toEqual({ ok: false, status: 403, error: 'Forbidden' })
  })

  it('returns 401 for null (unauthenticated)', () => {
    expect(checkAdminRole(null)).toEqual({ ok: false, status: 401, error: 'Unauthorized' })
  })

  it('returns 401 for undefined (no session)', () => {
    expect(checkAdminRole(undefined)).toEqual({ ok: false, status: 401, error: 'Unauthorized' })
  })
})
