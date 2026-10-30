import { Link } from '@inertiajs/react'
import { ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import AppLayout from '@/layouts/app-layout'

/** A page the user's role may not open (403), or one that can't be shown now (409). */
export default function Error({ status, message }: { status: number; message: string }) {
  return (
    <AppLayout title={status === 403 ? 'Tidak ada akses' : 'Tidak bisa dibuka'}>
      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><ShieldAlert className="size-5 text-amber-600" /> {message}</CardTitle>
          <CardDescription>Minta pemilik atau kepala perusahaan mengubah peran Anda bila halaman ini perlu Anda buka.</CardDescription>
        </CardHeader>
        <CardContent><Button render={<Link href={route('home')} />}>Kembali ke dasbor</Button></CardContent>
      </Card>
    </AppLayout>
  )
}
