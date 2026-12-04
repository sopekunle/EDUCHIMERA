export type UserRole = 'teacher' | 'student'

export type SchoolLevel =
  | 'JSS1' | 'JSS2' | 'JSS3'
  | 'SS1' | 'SS2' | 'SS3'

export type LessonStatus = 'draft' | 'published'

export type VideoType = 'youtube' | 'mp4_upload' | 'https_link'

export type QuestionType = 'mcq' | 'tf'

export type AttemptStatus = 'in_progress' | 'submitted' | 'expired'

export type ResultReleasePolicy = 'immediate' | 'after_due' | 'manual'

// ---- DB row shapes (mirrors Supabase schema) ----

export interface Profile {
  id: string
  role: UserRole
  full_name: string
  created_at: string
}

export interface Class {
  id: string
  teacher_id: string
  name: string
  level: SchoolLevel
  subject: string
  created_at: string
}

export interface Enrollment {
  class_id: string
  student_id: string
  enrolled_at: string
}

export interface Lesson {
  id: string
  class_id: string
  title: string
  subject: string
  level: SchoolLevel
  description: string
  objectives: string[]
  status: LessonStatus
  video_url: string | null
  video_type: VideoType | null
  pasted_text: string | null
  active_file_id: string | null
  created_at: string
  updated_at: string
}

export interface LessonFile {
  id: string
  lesson_id: string
  storage_path?: string   // not fetched for the UI file list; required for storage operations
  file_name: string
  file_type: 'text/plain' | 'application/pdf'
  extracted_text: string | null
  created_at: string
}

export interface SourceChunk {
  id: string
  lesson_id: string
  content: string
  chunk_index: number
  char_start: number
  char_end: number
}

export interface Assessment {
  id: string
  lesson_id: string
  settings: AssessmentSettings
  created_at: string
}

export interface AssessmentSettings {
  duration_mins: number | null
  pass_pct: number
  release_policy: ResultReleasePolicy
  question_count: number
}

export interface Question {
  id: string
  assessment_id: string
  type: QuestionType
  question_text: string
  options: string[] // ['A. ...', 'B. ...', 'C. ...', 'D. ...'] for MCQ; ['True', 'False'] for TF
  concept: string
  difficulty: 'easy' | 'medium' | 'hard'
  source_chunk_id: string
  supporting_quote: string
  quote_verified: boolean
  order_index: number
}

// Answer key — never sent to student clients
export interface AnswerKey {
  id: string
  question_id: string
  correct_answer: string
  explanation: string
}

export interface Attempt {
  id: string
  assessment_id: string
  student_id: string
  started_at: string
  submitted_at: string | null
  score_pct: number | null
  status: AttemptStatus
}

export interface AttemptAnswer {
  id: string
  attempt_id: string
  question_id: string
  selected_answer: string | null
  is_correct: boolean | null
}

// ---- Concept mastery (computed, not stored) ----
export interface ConceptMastery {
  concept: string
  correct: number
  total: number
  mastery_pct: number
  sufficient_data: boolean // false when total < 2
  weak_student_ids?: string[] // optional: class-level view only
}
