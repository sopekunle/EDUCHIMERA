/**
 * Read-only duplicate preview — EduChimera demo seed data
 * =========================================================
 * Scope: records linked to the demo teacher, demo student, and demo lesson only.
 * Makes NO writes. Prints a relationship report and cleanup SQL to review.
 *
 * Usage:
 *   node scripts/preview-seed-duplicates.mjs
 *
 * Reads NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY from .env.local
 * Credentials used: demo teacher + demo student (anon key only — no service-role).
 */

import { readFileSync } from 'fs'
import { createClient } from '@supabase/supabase-js'

// ── Load env ─────────────────────────────────────────────────────────────────
const env = {}
for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m) env[m[1].trim()] = m[2].trim()
}
const url     = env['NEXT_PUBLIC_SUPABASE_URL']
const anonKey = env['NEXT_PUBLIC_SUPABASE_ANON_KEY']
if (!url || !anonKey) { console.error('Missing Supabase env vars in .env.local'); process.exit(1) }

const sb = createClient(url, anonKey)

// ── Teacher session ───────────────────────────────────────────────────────────
const { data: teacherAuth, error: teacherErr } =
  await sb.auth.signInWithPassword({ email: 'teacher@educhimera.demo', password: 'Demo1234!' })
if (teacherErr) { console.error('Teacher sign-in failed:', teacherErr.message); process.exit(1) }
const teacherId = teacherAuth.user.id

// Classes owned by this teacher with the demo name
const { data: classes } = await sb.from('classes')
  .select('id, name, level, subject, created_at')
  .eq('teacher_id', teacherId)
  .eq('name', 'SS1 Biology — Set A')
  .order('created_at')

// Collect all demo class IDs to scope downstream queries
const classIds = (classes ?? []).map(c => c.id)

// All is_demo lessons that belong to one of this teacher's demo classes
const { data: lessons } = classIds.length
  ? await sb.from('lessons')
      .select('id, title, status, is_demo, class_id, created_at')
      .eq('is_demo', true)
      .in('class_id', classIds)
      .order('created_at')
  : { data: [] }

// Collect all demo lesson IDs to scope assessments
const lessonIds = (lessons ?? []).map(l => l.id)

// Assessments for the demo lessons only (not all assessments the teacher can see)
const { data: assessments } = lessonIds.length
  ? await sb.from('assessments')
      .select('id, lesson_id, settings, created_at')
      .in('lesson_id', lessonIds)
      .order('created_at')
  : { data: [] }

await sb.auth.signOut()

// ── Student session ───────────────────────────────────────────────────────────
const { data: studentAuth, error: studentErr } =
  await sb.auth.signInWithPassword({ email: 'student@educhimera.demo', password: 'Demo1234!' })
if (studentErr) { console.error('Student sign-in failed:', studentErr.message); process.exit(1) }
const studentId = studentAuth.user.id

// Collect demo assessment IDs to scope attempts (avoids returning unrelated quiz attempts)
const asmtIds = (assessments ?? []).map(a => a.id)

const { data: attempts } = asmtIds.length
  ? await sb.from('attempts')
      .select('id, assessment_id, status, score_pct, submitted_at, started_at')
      .eq('student_id', studentId)
      .in('assessment_id', asmtIds)   // scoped to demo assessments only
      .order('submitted_at')
  : { data: [] }

await sb.auth.signOut()

// ── Report ────────────────────────────────────────────────────────────────────
const hr = '═'.repeat(56)
console.log(`\n${hr}`)
console.log('  EduChimera — Seed Duplicate Preview  (READ-ONLY)')
console.log(`${hr}`)
console.log(`\nTeacher ID : ${teacherId}`)
console.log(`Student ID : ${studentId}\n`)

// Helper: label each row as KEEP (oldest) or REMOVE
function tag(arr, i) { return i === 0 ? '[KEEP — oldest]' : '[REMOVE — duplicate]' }

// ── Classes ──────────────────────────────────────────────────────────────────
const classCount = classes?.length ?? 0
console.log(`── Classes owned by demo teacher, name "SS1 Biology — Set A"  (${classCount}) ──`)
for (const [i, c] of (classes ?? []).entries()) {
  console.log(`  ${tag(classes, i)}`)
  console.log(`    id         : ${c.id}`)
  console.log(`    created_at : ${c.created_at}`)
}
if (classCount > 1) console.log(`\n  ⚠ ${classCount - 1} duplicate class(es) found`)
console.log()

// ── Lessons ───────────────────────────────────────────────────────────────────
const lessonCount = lessons?.length ?? 0
console.log(`── is_demo lessons inside the demo class(es)  (${lessonCount}) ──`)
for (const [i, l] of (lessons ?? []).entries()) {
  const parentClass = classes?.find(c => c.id === l.class_id)
  console.log(`  ${tag(lessons, i)}`)
  console.log(`    id         : ${l.id}`)
  console.log(`    title      : ${l.title}`)
  console.log(`    status     : ${l.status}`)
  console.log(`    class_id   : ${l.class_id}${parentClass ? ' ✓ (linked to demo class)' : ' ✗ (class not in list above)'}`)
  console.log(`    created_at : ${l.created_at}`)
}
if (lessonCount > 1) console.log(`\n  ⚠ ${lessonCount - 1} duplicate lesson(s) found`)
console.log()

// ── Assessments ───────────────────────────────────────────────────────────────
const asmtCount = assessments?.length ?? 0
console.log(`── Assessments for the demo lesson(s)  (${asmtCount}) ──`)
for (const [i, a] of (assessments ?? []).entries()) {
  const parentLesson = lessons?.find(l => l.id === a.lesson_id)
  console.log(`  ${tag(assessments, i)}`)
  console.log(`    id         : ${a.id}`)
  console.log(`    lesson_id  : ${a.lesson_id}${parentLesson ? ` ✓ "${parentLesson.title}"` : ' ✗ (lesson not in list above)'}`)
  console.log(`    created_at : ${a.created_at}`)
}
if (asmtCount > 1) console.log(`\n  ⚠ ${asmtCount - 1} duplicate assessment(s) found`)
console.log()

// ── Attempts ──────────────────────────────────────────────────────────────────
const attemptCount = attempts?.length ?? 0
console.log(`── Seeded attempts for demo student on demo assessment(s)  (${attemptCount}) ──`)
for (const [i, a] of (attempts ?? []).entries()) {
  const parentAsmt = assessments?.find(x => x.id === a.assessment_id)
  console.log(`  ${tag(attempts, i)}`)
  console.log(`    id            : ${a.id}`)
  console.log(`    assessment_id : ${a.assessment_id}${parentAsmt ? ' ✓ (demo assessment)' : ' ✗ (not in list above)'}`)
  console.log(`    score_pct     : ${a.score_pct}%`)
  console.log(`    status        : ${a.status}`)
  console.log(`    submitted_at  : ${a.submitted_at}`)
}
if (attemptCount > 1) console.log(`\n  ⚠ ${attemptCount - 1} duplicate attempt(s) found`)
console.log()

// ── Recommendation + cleanup SQL ─────────────────────────────────────────────
const hasDuplicates = classCount > 1 || lessonCount > 1 || asmtCount > 1 || attemptCount > 1
console.log(`── Recommendation ──`)

if (!hasDuplicates) {
  console.log('  No duplicates found. Seed data looks clean.\n')
  process.exit(0)
}

console.log('  Retain the OLDEST row of each type (marked [KEEP] above).')
console.log('  Remove all rows marked [REMOVE]. CASCADE relationships:')
console.log()
console.log('    classes  →  lessons, enrollments')
console.log('    lessons  →  source_chunks, lesson_files, assessments')
console.log('    assessments  →  questions, answer_keys, attempts')
console.log('    attempts  →  attempt_answers')
console.log()
console.log('  ── Cleanup SQL (REVIEW BEFORE RUNNING — this script does NOT execute it) ──')
console.log()
console.log('  Paste the relevant blocks below in Supabase SQL Editor.')
console.log('  Run the SELECT first to confirm IDs, then the DELETE.\n')

// Duplicate classes (deleting a class cascades to its lessons, enrollments, etc.)
if (classCount > 1) {
  const keepId   = classes[0].id
  const removeIds = classes.slice(1).map(c => `'${c.id}'`).join(', ')
  console.log(`  -- ① Duplicate classes  (keep: ${keepId})`)
  console.log(`  --   Each DELETE cascades to: lessons → source_chunks, assessments → questions, answer_keys, attempts → attempt_answers; enrollments`)
  console.log(`  SELECT id, name, created_at FROM classes WHERE id IN (${removeIds});`)
  console.log(`  -- DELETE FROM classes WHERE id IN (${removeIds});\n`)
}

// Duplicate lessons — only if they belong to the KEPT class (otherwise covered by class cascade above)
const keptClassId = classCount >= 1 ? classes[0].id : null
const extraLessons = (lessons ?? []).slice(1).filter(l => l.class_id === keptClassId)
if (extraLessons.length > 0) {
  const keepLessonId  = lessons[0].id
  const removeIds     = extraLessons.map(l => `'${l.id}'`).join(', ')
  console.log(`  -- ② Duplicate lessons inside the KEPT class  (keep: ${keepLessonId})`)
  console.log(`  --   Each DELETE cascades to: source_chunks, lesson_files, assessments → questions, answer_keys, attempts → attempt_answers`)
  console.log(`  SELECT id, title, created_at FROM lessons WHERE id IN (${removeIds});`)
  console.log(`  -- DELETE FROM lessons WHERE id IN (${removeIds});\n`)
}

// Duplicate attempts — only within the KEPT assessment
const keptAsmtId     = asmtCount >= 1 ? assessments[0].id : null
const extraAttempts  = (attempts ?? []).slice(1).filter(a => a.assessment_id === keptAsmtId)
if (extraAttempts.length > 0) {
  const keepAttemptId = attempts[0].id
  const removeIds     = extraAttempts.map(a => `'${a.id}'`).join(', ')
  console.log(`  -- ③ Duplicate attempts for demo student inside the KEPT assessment  (keep: ${keepAttemptId})`)
  console.log(`  --   Each DELETE cascades to: attempt_answers`)
  console.log(`  SELECT id, score_pct, submitted_at FROM attempts WHERE id IN (${removeIds});`)
  console.log(`  -- DELETE FROM attempts WHERE id IN (${removeIds});\n`)
}

console.log('  This script does NOT execute any deletions.')
console.log('  Confirm the IDs above match what you expect, then run the DELETE statements.\n')
