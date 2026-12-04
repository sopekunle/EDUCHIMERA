/**
 * Server-side guards for lesson document uploads.
 * Pure functions — no I/O, fully testable.
 */

export const ALLOWED_MIME_TYPES = ['text/plain', 'application/pdf'] as const
export type AllowedMimeType = typeof ALLOWED_MIME_TYPES[number]

export const MAX_DOC_BYTES = 10 * 1024 * 1024 // 10 MB

/**
 * Returns true when storage_path is strictly under the expected lesson prefix.
 * Prevents a teacher from referencing another lesson's file by crafting a path.
 *
 * Valid:   "lessons/abc-123/1234567890_notes.pdf"
 * Invalid: "lessons/other-id/file.pdf"
 * Invalid: "lessons/abc-123/../other-id/file.pdf"  (path traversal)
 */
export function isPathUnderLesson(storagePath: string, lessonId: string): boolean {
  const expected = `lessons/${lessonId}/`
  // Normalise away any encoded separators or traversal attempts before checking.
  // We do not resolve an OS path here — just ensure the string starts with the
  // exact prefix and contains no ".." segments.
  if (storagePath.includes('..')) return false
  return storagePath.startsWith(expected)
}

/**
 * Derives the allowed MIME type from a storage path's file extension.
 * Returns the MIME type string, or null when the extension is not supported.
 *
 * We re-derive from the path rather than trusting the client-sent file_type
 * value so a client cannot force a pdf-parse attempt on a non-PDF file.
 */
export function mimeTypeFromPath(storagePath: string): AllowedMimeType | null {
  const lower = storagePath.toLowerCase()
  if (lower.endsWith('.txt')) return 'text/plain'
  if (lower.endsWith('.pdf')) return 'application/pdf'
  return null
}
