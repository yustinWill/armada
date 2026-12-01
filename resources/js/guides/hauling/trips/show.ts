import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Satu surat tugas: berangkat dan tiba dengan timbangan dan lampirannya, uangnya, dan klaim, slip atau tagihan yang memuatnya.',
  who: 'Admin dan Kepala Hauling; Pemilik dan Akuntan bisa melihat',
  tasks: [
    {
      title: 'Mencatat tiba',
      can: 'entry',
      steps: [
        'Klik **Catat tiba** di kanan atas (hanya selama surat tugas menunggu tiba).',
        'Isi **Netto tujuan (kg)**, solar pelabuhan bila ada, lampirkan foto tiket, lalu **Simpan tiba**.',
      ],
      result: 'Status menjadi Selesai; susut, ton ditagih dan pendapatan terisi.',
    },
    {
      title: 'Mengoreksi tiba yang salah',
      can: 'approve',
      steps: [
        'Di kartu **Tiba**, klik **Koreksi**.',
        'Betulkan angkanya, lalu **Simpan tiba**.',
      ],
      result: 'Pendapatan dan susut dihitung ulang. **Koreksi** hanya ada selama surat tugas belum masuk klaim solar, slip sopir atau tagihan.',
    },
    {
      title: 'Mencetak atau merapikan lampiran',
      steps: [
        'Klik **Cetak** untuk mencetak surat tugas.',
        'Klik gambar lampiran untuk membukanya. Kepala bisa menghapus lampiran yang salah lewat ikon tempat sampah di pojoknya.',
      ],
    },
  ],
  terms: [
    ['Ton ditagih', 'Netto tambang atau netto tujuan, sesuai dasar timbang di kontrak pelanggan.'],
    ['Pendapatan', 'Ton ditagih × jarak rute × tarif per ton-km.'],
    ['Upah sopir', 'Uang jalan dibayar saat berangkat; sisanya dibayar di slip sopir.'],
    ['Susut', '(Netto tambang − netto tujuan) ÷ netto tambang. Merah = melewati toleransi kontrak pelanggan.'],
    ['Dokumen terkait', 'Klaim solar, slip sopir dan tagihan pelanggan yang memuat rit ini.'],
  ],
  notes: [
    'Surat tugas dari Lark (riwayat sebelum go-live) hanya bisa dilihat; satu timbangan dipakai untuk tambang dan tujuan.',
    'Pembatalan dilakukan dari daftar Surat Tugas & Ritase, selama belum tiba.',
  ],
} satisfies Guide
