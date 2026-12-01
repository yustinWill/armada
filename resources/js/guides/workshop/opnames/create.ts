import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Mencatat hasil hitung fisik barang dan menyesuaikan stok sistem. Buka setelah barang selesai dihitung di rak.',
  who: 'Kepala (dan Pemilik), di Bengkel dan Kantin.',
  tasks: [
    {
      title: 'Membuat opname',
      can: 'approve',
      steps: [
        'Isi **Tanggal hitung** dan, bila perlu, **Dihitung oleh**.',
        'Isi **Hitung fisik** untuk tiap barang yang dihitung. Cari barang di kotak cari bila daftarnya panjang.',
        'Kosongkan barang yang tidak dihitung hari ini.',
        'Klik **Posting**. Daftar selisih muncul untuk diperiksa; klik **Ya, posting**.',
      ],
      result: 'Stok barang yang berselisih disesuaikan. Halaman rincian opname terbuka.',
    },
    {
      title: 'Memeriksa selisih sebelum posting',
      steps: [
        'Kolom **Selisih** langsung terisi saat Anda mengetik: hijau **cocok**, merah kurang, kuning lebih.',
        'Hitung ulang barang yang selisihnya mencurigakan sebelum **Posting**.',
        'Klik **Batal** pada konfirmasi untuk kembali memperbaiki.',
      ],
    },
  ],
  terms: [
    ['Stok sistem', 'Stok barang menurut sistem hari ini. Saat diposting, selisih dihitung terhadap stok pada tanggal hitung.'],
    ['Hitung fisik', 'Jumlah yang benar-benar ada di rak. Kosong = barang tidak ikut opname.'],
    ['Selisih', 'Hitung fisik dikurangi stok sistem.'],
  ],
  notes: [
    'Minimal satu barang harus diisi. Tanggal hitung tidak boleh lewat dari hari ini.',
    'Selisih diposting sebagai penyesuaian stok dengan HPP rata-rata pada tanggal hitung. Barang yang HPP-nya nol menghasilkan nilai nol.',
    'Opname tidak bisa diubah setelah diposting; bila salah, buat opname baru untuk barang itu.',
    'Hanya barang, bukan jasa, yang bisa dihitung.',
  ],
} satisfies Guide
