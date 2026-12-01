import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Biaya rutin Bengkel atau Kantin di luar barang dan gaji: listrik, air, sewa, bahan habis pakai, perawatan, transport. Laba Rugi menguranginya sebagai beban.',
  who: 'Kepala perusahaan, Akuntan dan Pemilik mencatat. Admin melihat.',
  tasks: [
    {
      title: 'Mencatat biaya',
      can: 'payments',
      steps: [
        'Klik **Catat biaya**.',
        'Isi **Tanggal**, **Jenis**, **Jumlah (Rp)** dan **Keterangan** (mis. PLN Oktober), lalu **Simpan**.',
      ],
      result: 'Biaya bernomor BO-… muncul di daftar dan masuk Laba Rugi periode tanggalnya.',
    },
    {
      title: 'Membetulkan atau menghapus',
      can: 'payments',
      steps: [
        'Klik ikon pensil untuk mengubah, atau ikon tempat sampah lalu **Hapus**.',
      ],
    },
    {
      title: 'Melihat biaya satu periode',
      steps: [
        'Pilih periode, bulan atau rentang di pemilih kiri atas tabel; pilih jenis di sebelahnya.',
        '**Total tersaring** di bawah judul menjumlah semua biaya yang cocok.',
      ],
    },
  ],
  terms: [
    ['Jenis', 'Listrik, Air, Sewa, Bahan habis pakai, Perawatan & perbaikan, Transport & BBM, Lainnya. Laba Rugi Pemilik menampilkan satu baris beban per jenis.'],
  ],
  notes: [
    'Hanya Bengkel dan Kantin. Biaya Hauling dicatat per truk di Biaya Lain.',
    'Di Kantin, biaya ini mengurangi laba bersih di Dasbor dan Laba Rugi Kantin.',
    'Biaya bertanggal sampai tanggal penguncian tidak bisa diubah atau dihapus.',
  ],
} satisfies Guide
