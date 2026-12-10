/** Admin content is plain text: a blank line starts a new paragraph, a single newline is a line break. */
export const contentParagraphs = (body: string) =>
  body
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => block.split('\n'))

/** `/pages/{slug}` → slug; anything else → null. */
export function contentSlug(page: string) {
  const match = /^\/pages\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(page)
  return match ? match[1] : null
}
