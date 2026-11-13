/**
 * A list page opened from another page to start something there (Truk → Tindakan): `?baru=1&truck=<id>` opens its
 * "new" dialog with that truck filled in, `?ubah=<id>` its edit dialog. Read once, in a useState initialiser; the
 * parameters are taken off the URL so a reload doesn't open the dialog again.
 */
export function takeIntent(): { create: boolean; truck: number | null; edit: number | null } {
  const url = new URL(window.location.href)
  const intent = { create: url.searchParams.get('baru') === '1', truck: Number(url.searchParams.get('truck')) || null, edit: Number(url.searchParams.get('ubah')) || null }
  if (intent.create || intent.edit) {
    ;['baru', 'truck', 'ubah'].forEach(k => url.searchParams.delete(k))
    window.history.replaceState(window.history.state, '', url)
  }
  return intent
}
