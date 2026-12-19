import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Satu surat tugas = satu rit. Admin pit menerbitkannya saat truk berangkat (uang jalan dibayar), admin pelabuhan mencatat tiba dengan netto tujuan dan solar yang diisi di sana.',
  who: 'Admin dan Kepala Hauling; Pemilik dan Akuntan bisa melihat',
  tasks: [
    {
      title: 'Truk berangkat',
      can: 'entry',
      steps: [
        'Klik **Buat surat tugas**.',
        'Isi **Tanggal**, **Truk**, **Sopir**, **Rute** dan **Pelanggan**. **No. DO** dan **Netto tambang** boleh menyusul.',
        'Periksa kotak di bawah formulir: upah sopir, uang jalan yang dibayar sekarang, tarif pelanggan dan standar solar rute itu. Tulisan merah **Belum ada tarif!** berarti tarif pelanggan belum diisi di Pelanggan.',
        'Lampirkan foto tiket timbang atau DO bila ada, lalu **Buat**. Pakai **Buat & buat lagi** untuk beberapa truk sekaligus: tanggal, rute dan pelanggan tetap terisi.',
      ],
      result: 'Surat tugas muncul di tab **Menunggu tiba**. Uang jalan sebesar yang tertulis dibayar ke sopir.',
    },
    {
      title: 'Truk tiba di pelabuhan',
      can: 'entry',
      steps: [
        'Di tab **Menunggu tiba**, klik **Catat tiba** pada surat tugasnya.',
        'Isi **Netto tujuan (kg)** dari tiket timbang pelabuhan, dan **Netto tambang** bila belum diisi saat berangkat.',
        'Bila truk mengisi solar di pelabuhan, isi **Solar diisi di pelabuhan (L)**; **Nilai nota solar (Rp)** terisi dari harga pelabuhan, samakan dengan notanya.',
        'Periksa **Susut** di bawah formulir (merah = melewati batas kontrak), lampirkan foto tiket, lalu **Simpan tiba**.',
      ],
      result: 'Rit pindah ke tab **Selesai** dengan susut dan pendapatannya. Solar yang dicatat ikut dihitung di Klaim Solar.',
    },
    {
      title: 'Membetulkan atau membatalkan',
      steps: [
        'Surat tugas yang belum tiba bisa diubah lewat ikon pensil.',
        'Kepala bisa **Batalkan** surat tugas yang belum tiba; uang jalannya harus dikembalikan sopir.',
        'Klik nomor surat tugas untuk membuka rinciannya, lampiran dan riwayatnya; ikon printer mencetaknya.',
      ],
    },
  ],
  terms: [
    ['Menunggu tiba', 'Truk sudah berangkat tetapi tiba belum dicatat. Yang lebih dari 24 jam muncul di **Perlu tindakan** di Dasbor.'],
    ['Netto · susut', 'Berat bersih di pelabuhan, dan selisihnya terhadap netto tambang dalam persen. Merah dengan tanda seru = melewati batas susut di kontrak pelanggan.'],
    ['Uang jalan', 'Bagian upah sopir yang dibayar saat berangkat; sisanya dibayar di Slip Sopir.'],
    ['Pendapatan', 'Ton yang ditagih × jarak rute × tarif per ton-km pelanggan yang berlaku pada tanggal surat tugas. Ton yang ditagih memakai netto tambang atau netto tujuan, sesuai dasar timbang di kontrak pelanggan.'],
  ],
  notes: [
    'Angka di setiap tab menghitung rentang tanggal yang sedang dipilih. Pindah tab kembali ke **Semua waktu**.',
    'Upah, uang jalan dan tarif diambil dari master saat surat tugas terbit; mengubah master sesudahnya tidak mengubah surat tugas yang sudah ada.',
    'Surat tugas di periode yang sudah dikunci tidak bisa diubah lagi.',
    'Pilih periode atau rentang di kanan atas tabel untuk melihat rit periode lain.',
  ],
} satisfies Guide
