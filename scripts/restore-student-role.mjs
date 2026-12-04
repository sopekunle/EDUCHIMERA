/**
 * Emergency restore: sets student@educhimera.demo role back to 'student'
 * using the service-role key (bypasses RLS).
 * Run once if the RLS check accidentally promoted the student to teacher.
 */
import { readFileSync } from 'fs'
import { createClient } from '@supabase/supabase-js'

const env = {}
for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m) env[m[1].trim()] = m[2].trim()
}

const url = env['NEXT_PUBLIC_SUPABASE_URL']
const serviceKey = env['SUPABASE_SERVICE_ROLE_KEY']
if (!url || !serviceKey) { console.error('Missing URL or SUPABASE_SERVICE_ROLE_KEY'); process.exit(1) }

const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })

const { data, error } = await admin
  .from('profiles')
  .update({ role: 'student' })
  .eq('id', '4012877c-82e8-4ff9-89ef-87202e097510')
  .select('id, role')

if (error) { console.error('Restore failed:', error.message); process.exit(1) }
console.log('Restored:', data)
process.exit(0)
