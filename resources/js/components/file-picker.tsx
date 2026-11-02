import { Loader2, Paperclip, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'

const MAX_SIDE = 1600
const MAX_BYTES = 10 * 1024 * 1024

/**
 * A phone photo (3–5 MB) shrunk to 1600 px JPEG (~300–500 KB) before upload (user, 2026-11-03): still readable for a
 * ticket or receipt, quicker on a weak signal at the pit, far less disk. A file the browser can't decode is sent as is.
 */
async function shrink(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file
  try {
    const img = await createImageBitmap(file)
    const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height))
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) })
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', 0.82))
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }) : file
  } catch {
    return file
  }
}

/** Optional photos/PDFs for a form: on a phone the picker offers the camera. Files stay in the form until it is sent. */
export function FilePicker({ files, onChange, label = 'Tambah foto / PDF' }: { files: File[]; onChange: (files: File[]) => void; label?: string }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [tooBig, setTooBig] = useState<string[]>([])
  const add = async (picked: File[]) => {
    setBusy(true)
    const ready = await Promise.all(picked.map(shrink))
    setTooBig(ready.filter(f => f.size > MAX_BYTES).map(f => f.name))
    onChange([...files, ...ready.filter(f => f.size <= MAX_BYTES)])
    setBusy(false)
  }
  return (
    <div className="grid gap-2">
      <input ref={input} type="file" multiple accept="image/*,application/pdf" className="hidden"
        onChange={e => { add(Array.from(e.target.files ?? [])); e.target.value = '' }} />
      <Button type="button" variant="outline" size="sm" className="justify-self-start" disabled={busy} onClick={() => input.current?.click()}>{busy ? <Loader2 className="animate-spin" /> : <Paperclip />} {label}</Button>
      {tooBig.length > 0 && <p className="text-sm text-destructive">Lebih dari 10 MB, tidak dilampirkan: {tooBig.join(', ')}.</p>}
      {files.length > 0 && (
        <ul className="grid gap-1 text-sm">
          {files.map((f, i) => (
            <li key={i} className="flex items-center justify-between gap-2 rounded-md border px-2 py-1">
              <span className="truncate">{f.name} <span className="text-xs text-muted-foreground">{(f.size / 1024 / 1024).toFixed(1)} MB</span></span>
              <Button type="button" size="icon-sm" variant="ghost" aria-label={`Hapus ${f.name}`} onClick={() => onChange(files.filter((_, j) => j !== i))}><X /></Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
