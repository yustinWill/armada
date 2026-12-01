import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Catatan siapa menambah, mengubah atau menghapus data apa, di semua perusahaan. Buka saat ada angka yang berubah dan perlu tahu sebabnya.',
  who: 'Pemilik dan Akuntan',
  tasks: [
    {
      title: 'Mencari perubahan',
      steps: [
        'Ketik nomor dokumen, nama atau pengguna di kotak pencarian.',
        'Saring dengan **Semua aksi** (Tambah, Ubah, Hapus) dan **Semua perusahaan**.',
        'Klik judul **Waktu** untuk membalik urutan.',
      ],
      result: 'Perubahan terbaru ada di atas; kolom **Perubahan** menunjukkan nilai sebelum → sesudah.',
    },
  ],
  terms: [
    ['Perubahan', 'Pada **Ubah**: nilai lama dicoret, lalu nilai baru. Pada **Tambah** dan **Hapus**: isi datanya. Lebih dari enam isian dilipat di **+N lagi**.'],
    ['Data', 'Nomor atau nama catatannya, dan jenisnya di bawahnya (mis. Penjualan kantin, Periode).'],
  ],
  notes: [
    'Hanya bisa dibaca; catatan tidak bisa diubah atau dihapus.',
    'Hanya perubahan oleh pengguna yang sedang masuk. Impor, seeder dan tugas terjadwal tidak tercatat.',
    'Kata sandi tidak pernah tercatat. Baris turunan seperti mutasi stok tidak dicatat sendiri; lihat dokumen induknya.',
  ],
} satisfies Guide
