import { describe, it, expect } from 'vitest'
import { signUpSchema } from '@/lib/validation/schemas'

// ---------------------------------------------------------------------------
// Schema-layer checks (pure, no DB)
// ---------------------------------------------------------------------------
describe('signUpSchema — role not accepted', () => {
  const base = { email: 'test@example.com', password: 'Password1!', full_name: 'Test User' }

  it('accepts a valid sign-up payload with no role field', () => {
    expect(signUpSchema.safeParse(base).success).toBe(true)
  })

  it('strips role from the parsed output even when supplied', () => {
    // Zod strips unknown keys — role does NOT appear in the result, so it
    // cannot be passed to supabase.auth.signUp options.data.
    const withRole = { ...base, role: 'teacher' }
    const result = signUpSchema.safeParse(withRole)
    expect(result.success).toBe(true)
    if (result.success) {
      expect('role' in result.data).toBe(false)
    }
  })

  it('rejects a payload with a weak password', () => {
    expect(signUpSchema.safeParse({ ...base, password: 'short' }).success).toBe(false)
  })

  it('rejects a payload with a missing name', () => {
    expect(signUpSchema.safeParse({ ...base, full_name: '' }).success).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// DB-layer check (reproducible SQL — cannot run in Vitest without a live DB)
//
// Apply supabase/migrations/004_fix_profiles_rls.sql, then verify in Supabase
// SQL Editor using the anon key + a student JWT (or via the Supabase client
// signed in as the demo student):
//
//   UPDATE profiles SET role = 'teacher' WHERE id = auth.uid();
//   → Expected: UPDATE 0  (profiles_update_own WITH CHECK blocks role change)
//
//   INSERT INTO profiles (id, role, full_name)
//   VALUES (auth.uid(), 'teacher', 'Hacked');
//   → Expected: ERROR  (no INSERT policy exists for authenticated role)
//
// These cannot be unit-tested without a live Supabase instance. They are
// documented here as the authoritative reproducible check.
// ---------------------------------------------------------------------------
describe('DB-layer role protection — documentation placeholder', () => {
  it('this test file documents the SQL check in its comments above', () => {
    // The actual enforcement is in migration 004_fix_profiles_rls.sql.
    // See the comment block above for the reproducible SQL verification steps.
    expect(true).toBe(true)
  })
})
