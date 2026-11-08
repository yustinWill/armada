import { Head } from '@inertiajs/react'
import { useForm } from '@/lib/use-form'
import { Fuel, Loader2, Truck, Utensils, Wrench } from 'lucide-react'
import { BrandMark } from '@/components/brand-mark'
import { Field } from '@/components/field'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export default function Login() {
  const form = useForm({ email: '', password: '', remember: false })
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    form.post(route('login'), { onFinish: () => form.reset('password') })
  }

  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <Head title="Masuk" />
      <div className="relative hidden flex-col justify-between overflow-hidden bg-zinc-950 p-10 text-white lg:flex">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(37,99,235,.35),transparent_45%),radial-gradient(circle_at_80%_90%,rgba(37,99,235,.2),transparent_40%)]" />
        <div className="relative flex items-center gap-2 text-lg font-extrabold tracking-tight">
          <span className="grid size-9 place-items-center rounded-lg bg-blue-600"><BrandMark className="size-6" /></span>
          armada
        </div>
        <div className="relative grid max-w-md gap-6">
          <p className="text-3xl leading-tight font-semibold tracking-tight">Hauling, bengkel, dan kantin dalam satu tempat.</p>
          <ul className="grid gap-3 text-sm text-zinc-300">
            <li className="flex items-center gap-3"><Truck className="size-4 text-blue-400" /> Surat tugas, ritase, dan laba per truk</li>
            <li className="flex items-center gap-3"><Fuel className="size-4 text-blue-400" /> Klaim solar dibanding standar rute</li>
            <li className="flex items-center gap-3"><Wrench className="size-4 text-blue-400" /> Work order, stok suku cadang, komisi mekanik</li>
            <li className="flex items-center gap-3"><Utensils className="size-4 text-blue-400" /> Kasir kantin dan potong gaji</li>
          </ul>
        </div>
        <p className="relative text-xs text-zinc-500">© {new Date().getFullYear()} armada</p>
      </div>

      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="grid w-full max-w-sm gap-5">
          <div className="flex items-center gap-2 font-extrabold tracking-tight lg:hidden">
            <span className="grid size-7 place-items-center rounded-md bg-primary text-primary-foreground"><BrandMark className="size-5" /></span> armada
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Masuk</h1>
            <p className="text-sm text-muted-foreground">Gunakan email dan kata sandi akun Anda.</p>
          </div>
          <Field label="Email" error={form.errors.email}>
            <Input type="email" autoComplete="username" autoFocus value={form.data.email} onChange={e => form.setData('email', e.target.value)}
              aria-invalid={!!form.errors.email || undefined} />
          </Field>
          <Field label="Kata sandi" error={form.errors.password}>
            <Input type="password" autoComplete="current-password" value={form.data.password} onChange={e => form.setData('password', e.target.value)} />
          </Field>
          <Label className="font-normal">
            <Checkbox checked={form.data.remember} onCheckedChange={v => form.setData('remember', !!v)} /> Ingat saya
          </Label>
          <Button type="submit" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Masuk</Button>
        </form>
      </div>
    </div>
  )
}
