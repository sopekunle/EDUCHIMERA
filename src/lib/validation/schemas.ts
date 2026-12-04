import { z } from 'zod'

export const SCHOOL_LEVELS = ['JSS1', 'JSS2', 'JSS3', 'SS1', 'SS2', 'SS3'] as const
export const QUESTION_TYPES = ['mcq', 'tf'] as const
export const DIFFICULTY_LEVELS = ['easy', 'medium', 'hard'] as const

// ---- Auth ----
export const signUpSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  full_name: z.string().min(1, 'Name is required'),
  // role is intentionally absent — the DB trigger always assigns 'student';
  // teacher accounts are created by trusted seed/admin only
})

// ---- Class ----
export const createClassSchema = z.object({
  name: z.string().min(1).max(100),
  level: z.enum(SCHOOL_LEVELS),
  subject: z.string().min(1).max(100),
})

// ---- Lesson ----
export const createLessonSchema = z.object({
  class_id: z.string().uuid(),
  title: z.string().min(1).max(200),
  subject: z.string().min(1).max(100),
  level: z.enum(SCHOOL_LEVELS),
  description: z.string().max(1000).default(''),
  objectives: z.array(z.string()).max(10).default([]),
})

export const updateLessonSchema = createLessonSchema.partial().extend({
  pasted_text: z.string().optional(),
  video_url: z.string().url().optional().nullable(),
  video_type: z.enum(['youtube', 'mp4_upload', 'https_link']).optional().nullable(),
  status: z.enum(['draft', 'published']).optional(),
})

// ---- File upload ----
export const uploadRequestSchema = z.object({
  lesson_id: z.string().uuid(),
  file_name: z.string().min(1).max(255),
  file_type: z.enum(['text/plain', 'application/pdf']),
  file_size: z.number().int().positive().max(10 * 1024 * 1024, 'File must be under 10 MB'),
})

export const videoUploadRequestSchema = z.object({
  lesson_id: z.string().uuid(),
  file_name: z.string().min(1).max(255),
  file_size: z.number().int().positive().max(50 * 1024 * 1024, 'Video must be under 50 MB'),
})

// ---- AI output ----
export const generatedQuestionSchema = z.object({
  type: z.enum(QUESTION_TYPES),
  question_text: z.string().min(10),
  options: z.array(z.string()).min(2).max(4),
  correct_answer: z.string().min(1),
  explanation: z.string().min(10),
  concept: z.string().min(1).max(100),
  difficulty: z.enum(DIFFICULTY_LEVELS),
  supporting_quote: z.string().min(10),
})

export const aiGenerationOutputSchema = z.object({
  summary: z.string().min(50),
  key_concepts: z.array(z.string()).min(1).max(10),
  questions: z.array(generatedQuestionSchema).min(1).max(50),
})

export type AIGenerationOutput = z.infer<typeof aiGenerationOutputSchema>
export type GeneratedQuestion = z.infer<typeof generatedQuestionSchema>

// ---- Assessment settings ----
export const assessmentSettingsSchema = z.object({
  duration_mins: z.number().int().positive().nullable().default(null),
  pass_pct: z.number().min(0).max(100).default(50),
  release_policy: z.enum(['immediate', 'after_due', 'manual']).default('immediate'),
  question_count: z.number().int().min(1).max(50).default(5),
})

// ---- Quiz submission ----
export const quizSubmitSchema = z.object({
  attempt_id: z.string().uuid(),
  answers: z.array(z.object({
    question_id: z.string().uuid(),
    selected_answer: z.string(),
  })),
})
