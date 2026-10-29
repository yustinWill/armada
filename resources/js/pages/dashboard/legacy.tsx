import { ExternalLink } from 'lucide-react'
import AppLayout from '@/layouts/app-layout'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

/** Workshop and kantin dashboards until their pages move to the new UI. */
export default function Legacy({ legacyUrl }: { legacyUrl: string }) {
  return (
    <AppLayout title="Dasbor">
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>Sedang dipindahkan ke tampilan baru</CardTitle>
          <CardDescription>Halaman perusahaan ini masih memakai tampilan lama untuk sementara. Semua menu di atas tetap bisa dipakai.</CardDescription>
        </CardHeader>
        <CardContent><Button render={<a href={legacyUrl} />}>Buka tampilan lama <ExternalLink /></Button></CardContent>
      </Card>
    </AppLayout>
  )
}
