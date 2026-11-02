import { Paperclip, X } from 'lucide-react'
import { useRef } from 'react'
import { Button } from '@/components/ui/button'

/** Optional photos/PDFs for a form: on a phone the picker offers the camera. Files stay in the form until it is sent. */
export function FilePicker({ files, onChange, label = 'Tambah foto / PDF' }: { files: File[]; onChange: (files: File[]) => void; label?: string }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="grid gap-2">
      <input ref={input} type="file" multiple accept="image/*,application/pdf" className="hidden"
        onChange={e => { onChange([...files, ...Array.from(e.target.files ?? [])]); e.target.value = '' }} />
      <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => input.current?.click()}><Paperclip /> {label}</Button>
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
