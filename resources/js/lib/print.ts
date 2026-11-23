/**
 * Print a document under the name a saved PDF should get (user, 2026-11-23): "<document> <number> <party>",
 * the document as the menu calls it, e.g. "Slip Sopir SS-2610-0004 Eko Hidayat". The browser takes the file name
 * from the page title, so the title is swapped for the dialog and put back after. A contact's "[code] " is dropped.
 */
export function printAs(document: string, number: string, party?: string | null) {
  const name = [document, number, party?.replace(/^\[[^\]]+\]\s*/, '')].filter(Boolean).join(' ')
  const before = window.document.title
  window.document.title = name
  window.addEventListener('afterprint', () => { window.document.title = before }, { once: true })
  window.print()
}
