/**
 * Verifies a supporting quote exists in the source text.
 * Normalizes both sides: lowercase + collapsed whitespace.
 */
export function verifyQuote(sourceText: string, quote: string): boolean {
  if (!quote || quote.trim().length < 10) return false
  const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim()
  return normalize(sourceText).includes(normalize(quote))
}

/**
 * Splits source text into overlapping chunks for storage.
 * Returns chunks with their character offsets.
 */
export function chunkText(
  text: string,
  chunkSize = 500,
  overlap = 50
): Array<{ content: string; chunk_index: number; char_start: number; char_end: number }> {
  const chunks: Array<{ content: string; chunk_index: number; char_start: number; char_end: number }> = []

  // Split on paragraph boundaries first
  const paragraphs = text.split(/\n\n+/).filter((p) => p.trim().length > 20)

  let charOffset = 0
  let chunkIndex = 0

  for (const para of paragraphs) {
    const start = text.indexOf(para, charOffset)
    const end = start + para.length

    if (para.length <= chunkSize) {
      chunks.push({ content: para.trim(), chunk_index: chunkIndex++, char_start: start, char_end: end })
    } else {
      // Large paragraph: split by sentence
      let pos = 0
      while (pos < para.length) {
        const slice = para.slice(pos, pos + chunkSize)
        chunks.push({
          content: slice.trim(),
          chunk_index: chunkIndex++,
          char_start: start + pos,
          char_end: start + pos + slice.length,
        })
        pos += chunkSize - overlap
      }
    }

    charOffset = end
  }

  return chunks
}
