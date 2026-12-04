/**
 * RLS check: profiles role protection (migration 004)
 *
 * Signs in as the demo student, then attempts:
 *   1. UPDATE profiles SET role = 'teacher'  → must be blocked
 *   2. INSERT INTO profiles ...               → must be blocked
 *   3. UPDATE profiles SET full_name = test  → must succeed
 *      (immediately restored to original value)
 *
 * Run after applying 004_fix_profiles_rls.sql:
 *   node scripts/check-profiles-rls.mjs
 *
 * Reads NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY from .env.local
 */

import { readFileSync } from 'fs'
import { createClient } from '@supabase/supabase-js'

// --- Read .env.local without loading dotenv ---
const env = {}
try {
  for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
    const m = line.match(/^([^#=]+)=(.*)$/)
    if (m) env[m[1].trim()] = m[2].trim()
  }
} catch {
  console.error('Could not read .env.local')
  process.exit(1)
}

const url = env['NEXT_PUBLIC_SUPABASE_URL']
const anonKey = env['NEXT_PUBLIC_SUPABASE_ANON_KEY']
if (!url || !anonKey) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY')
  process.exit(1)
}

const supabase = createClient(url, anonKey)

// Sign in as demo student (read-only credentials — no secrets)
const STUDENT_EMAIL = 'student@educhimera.demo'
const STUDENT_PASSWORD = 'Demo1234!'

const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
  email: STUDENT_EMAIL,
  password: STUDENT_PASSWORD,
})
if (authErr || !authData.user) {
  console.error('Sign-in failed:', authErr?.message)
  console.error('Ensure the demo student account exists and migration 004 has been applied.')
  process.exit(1)
}
const userId = authData.user.id
console.log(`Signed in as ${STUDENT_EMAIL} (id: ${userId})`)

let allPassed = true

// --- Check 1: UPDATE role to teacher must be blocked ---
{
  const { data, error, count } = await supabase
    .from('profiles')
    .update({ role: 'teacher' })
    .eq('id', userId)
    .select()

  const rowsAffected = data?.length ?? 0
  if (error) {
    // An error is also acceptable (policy violation)
    console.log(`✅ Check 1 PASS: role UPDATE rejected with error: ${error.message}`)
  } else if (rowsAffected === 0) {
    console.log('✅ Check 1 PASS: role UPDATE returned 0 rows (WITH CHECK blocked it)')
  } else {
    console.error(`❌ Check 1 FAIL: role UPDATE succeeded — ${rowsAffected} row(s) changed. Migration 004 may not be applied.`)
    allPassed = false
  }
}

// --- Check 2: direct INSERT must be blocked ---
{
  const { error } = await supabase
    .from('profiles')
    .insert({ id: userId, role: 'teacher', full_name: 'Hacked' })

  if (error) {
    console.log(`✅ Check 2 PASS: INSERT rejected with error: ${error.message}`)
  } else {
    console.error('❌ Check 2 FAIL: INSERT succeeded — no INSERT policy should allow this.')
    allPassed = false
  }
}

// --- Check 3: safe full_name UPDATE must succeed, then restore ---
{
  // Read current full_name first
  const { data: current } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('id', userId)
    .single()
  const originalName = current?.full_name ?? ''

  const TEST_NAME = '__rls_check_temp__'
  const { data, error } = await supabase
    .from('profiles')
    .update({ full_name: TEST_NAME })
    .eq('id', userId)
    .select('full_name')
    .single()

  if (error || data?.full_name !== TEST_NAME) {
    console.error(`❌ Check 3 FAIL: safe full_name UPDATE was blocked unexpectedly: ${error?.message}`)
    allPassed = false
  } else {
    console.log('✅ Check 3 PASS: full_name UPDATE succeeded')
    // Restore immediately
    await supabase
      .from('profiles')
      .update({ full_name: originalName })
      .eq('id', userId)
    console.log(`   Restored full_name to original value.`)
  }
}

await supabase.auth.signOut()

if (allPassed) {
  console.log('\n✅ All RLS checks passed. Migration 004 is effective.')
  process.exit(0)
} else {
  console.error('\n❌ One or more checks failed. Apply migration 004 and re-run.')
  process.exit(1)
}
