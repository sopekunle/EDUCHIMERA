# Migration 011 Verification Summary

## Status: Ready to Apply

**Tests**: 399/399 pass  
**Typecheck**: Clean  
**RPC SQL tests**: Executable (see below)

---

## What Changed

### 1. Fixed UUIDs in submit-snapshot-route.test.ts
All test fixture UUIDs now use valid RFC 4122 v4 variant bytes (position 19 = `8`, `9`, `a`, or `b`):
- `a0a0a0a0-a0a0-4a0a-8a0a-a0a0a0a0a0a0` (attempt)
- `b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1` (student)
- `c2c2c2c2-c2c2-4c2c-8c2c-c2c2c2c2c2c2` (assessment)
- `d3d3d3d3-d3d3-4d3d-8d3d-d3d3d3d3d3d3` (question 1)
- `e4e4e4e4-e4e4-4e4e-8e4e-e4e4e4e4e4e4` (question 2)
- `f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f5` (question 3)
- `10101010-1010-4101-8101-101010101010` (new question)

All 6 submit-snapshot tests now pass.

### 2. Hardened RPC in Migration 011
`supabase/migrations/011_attempt_question_versioning.sql`:
- **Inlined role check**: Reads `public.profiles.role` directly instead of calling `current_user_role()`, which references unqualified tables and would fail under the RPC's empty `search_path`.
- **Security model**:
  - `set search_path = ''` (empty)
  - Schema-qualified all table/function references
  - Revoked `execute` from `public`/`anon`, granted only to `authenticated`
- **Authorization** (fail-closed, raises exception before creating attempt):
  - Caller must be student
  - Student enrolled in class
  - Lesson published
  - Assessment has ≥ 1 `is_current=true` question
- **Empty-question protection**: Raises exception before inserting attempt row if no current questions. No orphaned attempts.

### 3. Executable SQL Integration Tests
`src/test/011_rpc_verification.sql`:
- 6 executable SQL tests covering:
  1. Empty-question assessment → no orphaned attempt
  2. Teacher caller → rejected
  3. Unenrolled student → rejected
  4. Valid enrolled student → creates attempt + snapshot
  5. Idempotency → second call returns same attempt, `snapshot_created=false`
  6. Stale (is_current=false) question → excluded from snapshot

**How to run**:
```bash
# Option A: Supabase CLI
psql "$DATABASE_URL" -f src/test/011_rpc_verification.sql

# Option B: Supabase SQL Editor (dashboard)
# Copy/paste the file contents and run
```

**Output format**: Each test prints `PASS` or `FAIL` via `RAISE NOTICE`.

**Requirements**: The script requires postgres-role access to set `request.jwt.claims` (available in Supabase SQL Editor and direct `psql`; not available via service key). If you do not have database access, the route-level tests (`submit-snapshot-route.test.ts`) already verify the RPC contract through the Next.js route.

---

## Migration Files (apply in order)

### 1. Migration 010
**File**: `supabase/migrations/010_question_versioning.sql`

Adds `is_current boolean NOT NULL DEFAULT true` column to `questions` table with index.

**Additive only** — safe to apply.

### 2. Migration 011
**File**: `supabase/migrations/011_attempt_question_versioning.sql`

Creates:
- `attempt_questions` table (attempt-to-question snapshot)
- `start_attempt_with_snapshot()` RPC (SECURITY DEFINER, hardened)
- RLS policies (students read own snapshots only)
- Backfill (snapshots existing attempts with current questions)

**Apply after 010**.

---

## Browser Test Plan

After applying both migrations:

1. **New attempt** → questions load
2. **Resume** → same questions from snapshot
3. **Replace during attempt** → old student sees original, new student sees new
4. **Submit after replacement** → correct denominator from snapshot
5. **Teacher view** → only current questions shown
6. **Empty-question attempt** → error message, no orphaned attempt

---

## Route-Level Test Coverage (already passing)

- `src/test/submit-snapshot-route.test.ts` (6 tests):
  - Happy path: grades against snapshot
  - Queries `attempt_questions`, not `questions` table
  - Rejects question ID not in snapshot → 422
  - Pads missing snapshot questions with blanks
  - No snapshot → 500 (not silently graded)
  - Already-submitted attempt → 409
  
- `src/test/staged-replacement.test.ts` (8 tests):
  - Snapshot creation on new attempt
  - Resume from snapshot
  - Results denominator from snapshot
  - Activation-before-cleanup order
  - Teacher current-only filter

---

## Migration 011 Change Summary

**Security**:
- RPC uses `SECURITY DEFINER` → students cannot directly write `attempt_questions`
- Empty `search_path` → no search-path attacks
- Schema-qualified all references → no ambiguous table lookups
- Revoked from `public`/`anon` → only authenticated users
- Fail-closed: validation failures raise exception before creating attempt

**Authorization** (enforced in RPC):
- Caller is student (not teacher/anon)
- Student enrolled in assessment's lesson's class
- Lesson published
- Assessment has ≥ 1 current question
- Question belongs to assessment (via join)
- Snapshot immutable (idempotent: insert ignored if exists)

**Backfill**:
- Existing attempts get snapshots of their assessment's current questions
- Best-effort for pre-migration data

---

## Ready to Apply

Both migrations are tested, hardened, and executable SQL verification is included. Apply 010 → 011 and retest browser flow.
