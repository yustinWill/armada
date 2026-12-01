import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Satu nota kasir: siapa pembelinya, cara bayarnya dan barang yang terjual.',
  who: 'Semua peran Kantin, Akuntan dan Pemilik. HPP dan laba kotor hanya tampil untuk Kepala, Admin, Akuntan dan Pemilik.',
  tasks: [
    {
      title: 'Membatalkan nota ini',
      can: 'approve',
      steps: [
        'Klik **Batalkan** di kanan atas, lalu **Ya, batalkan**.',
        'Catat ulang yang benar di Kasir bila perlu.',
      ],
      result: 'Kembali ke Penjualan; nota hilang dan stok barangnya kembali.',
    },
  ],
  terms: [
    ['Pembayaran', 'Tunai, atau Kredit dengan keadaannya: belum dibayar, lunas, atau dipotong gaji.'],
    ['Dicatat', 'Jam nota disimpan di kasir.'],
    ['HPP / unit', 'Harga pokok rata-rata bergerak barang itu pada tanggal nota. Merah bila di atas harga jual.'],
    ['Laba kotor', 'Total dikurangi HPP.'],
  ],
  notes: [
    'Nama pembeli membuka kontaknya; nama barang membuka kartu stoknya.',
    'Tombol **Batalkan** tidak ada bila kredit nota ini sudah dipotong gaji (slip, settlement, komisi atau gaji karyawan).',
  ],
} satisfies Guide
