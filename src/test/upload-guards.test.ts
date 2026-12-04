import { describe, it, expect } from 'vitest'
import { isPathUnderLesson, mimeTypeFromPath, MAX_DOC_BYTES } from '@/lib/lessons/upload-guards'

describe('isPathUnderLesson', () => {
  const id = 'abc-123'

  it('accepts a valid path under the lesson prefix', () => {
    expect(isPathUnderLesson(`lessons/${id}/1234567890_notes.pdf`, id)).toBe(true)
  })

  it('accepts a valid TXT path', () => {
    expect(isPathUnderLesson(`lessons/${id}/1234567890_notes.txt`, id)).toBe(true)
  })

  it('rejects a path under a different lesson ID', () => {
    expect(isPathUnderLesson('lessons/other-id/file.pdf', id)).toBe(false)
  })

  it('rejects a path that starts with the lesson prefix but escapes it via ..', () => {
    expect(isPathUnderLesson(`lessons/${id}/../other-id/file.pdf`, id)).toBe(false)
  })

  it('rejects an arbitrary storage path', () => {
    expect(isPathUnderLesson('private/file.pdf', id)).toBe(false)
  })

  it('rejects an empty path', () => {
    expect(isPathUnderLesson('', id)).toBe(false)
  })

  it('rejects a path that only partially matches the prefix', () => {
    // "lessons/abc-123x/..." should not match "lessons/abc-123/"
    expect(isPathUnderLesson(`lessons/${id}x/file.pdf`, id)).toBe(false)
  })
})

describe('mimeTypeFromPath', () => {
  it('returns text/plain for .txt', () => {
    expect(mimeTypeFromPath('lessons/x/file.txt')).toBe('text/plain')
  })

  it('returns application/pdf for .pdf', () => {
    expect(mimeTypeFromPath('lessons/x/file.pdf')).toBe('application/pdf')
  })

  it('is case-insensitive', () => {
    expect(mimeTypeFromPath('lessons/x/FILE.PDF')).toBe('application/pdf')
    expect(mimeTypeFromPath('lessons/x/notes.TXT')).toBe('text/plain')
  })

  it('returns null for an unsupported extension', () => {
    expect(mimeTypeFromPath('lessons/x/video.mp4')).toBeNull()
    expect(mimeTypeFromPath('lessons/x/notes.docx')).toBeNull()
    expect(mimeTypeFromPath('lessons/x/image.png')).toBeNull()
  })

  it('returns null for a path with no extension', () => {
    expect(mimeTypeFromPath('lessons/x/file')).toBeNull()
  })
})

describe('MAX_DOC_BYTES', () => {
  it('is exactly 10 MB', () => {
    expect(MAX_DOC_BYTES).toBe(10 * 1024 * 1024)
  })
})
