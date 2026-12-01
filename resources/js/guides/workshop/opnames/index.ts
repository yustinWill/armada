import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Daftar hitung fisik stok (stok opname) di Bengkel atau Kantin. Buka untuk melihat opname lama atau memulai yang baru.',
  who: 'Kepala (dan Pemilik) membuat opname baru. Admin, Kasir, Akuntan dan Pemilik melihat. Berlaku sama di Bengkel dan Kantin.',
  tasks: [
    {
      title: 'Memulai opname',
      can: 'approve',
      steps: [
        'Klik **Opname baru** di kanan atas.',
        'Isi hitungan di halaman berikutnya (lihat panduannya di sana).',
      ],
    },
    {
      title: 'Melihat opname lama',
      steps: [
        'Cari nomor atau nama penghitung di kotak cari.',
        'Klik nomor opname untuk melihat barang apa saja yang dihitung dan selisihnya.',
      ],
    },
  ],
  terms: [
    ['Barang dihitung', 'Jumlah barang yang hitung fisiknya diisi pada opname itu.'],
    ['Nilai penyesuaian', 'Jumlah selisih × HPP rata-rata pada tanggal hitung. Merah = stok berkurang (barang hilang atau rusak).'],
  ],
  notes: [
    'Opname tidak bisa diubah atau dihapus setelah diposting. Salah hitung? Buat opname baru untuk barang itu.',
    'Opname pada tanggal di periode terkunci ditolak.',
    'Stok dan nilai yang tampil hanya milik perusahaan yang sedang dibuka.',
  ],
} satisfies Guide
