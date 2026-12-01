import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Semua nota dari Kasir. Buka untuk mencari nota, melihat kredit yang belum dibayar, atau membatalkan nota yang salah.',
  who: 'Semua peran Kantin, Akuntan dan Pemilik. Hanya Kepala yang bisa membatalkan.',
  tasks: [
    {
      title: 'Mencari nota',
      steps: [
        'Pilih tab: **Semua**, **Tunai**, **Kredit**, **Belum dibayar** atau **Dipotong gaji**.',
        'Batasi tanggal dengan dua kotak tanggal (dari … s/d …), atau cari nomor nota atau nama pembeli.',
        'Klik nomor nota untuk melihat barangnya.',
      ],
      result: '**Total terpilih** di bawah judul menjumlah semua nota yang cocok, bukan hanya halaman ini.',
    },
    {
      title: 'Membatalkan nota yang salah',
      can: 'approve',
      steps: [
        'Klik ikon **Batalkan** pada baris nota, lalu **Ya, batalkan**.',
        'Catat ulang yang benar di **Buka Kasir**.',
      ],
      result: 'Nota hilang dan stok barangnya kembali. Tercatat di Riwayat Perubahan.',
    },
  ],
  terms: [
    ['Tunai', 'Dibayar di kasir.'],
    ['Kredit · belum dibayar', 'Dicatat atas nama pembeli; muncul di Siapa Berutang.'],
    ['Kredit · lunas', 'Dilunasi tunai di Siapa Berutang.'],
    ['Kredit · dipotong gaji', 'Dipotong di slip sopir, settlement mitra, komisi mekanik atau gaji karyawan.'],
  ],
  notes: [
    'Nota tidak bisa diubah: batalkan, lalu catat ulang.',
    'Nota yang kreditnya sudah dipotong gaji tidak bisa dibatalkan.',
    'Nota bertanggal sampai tanggal penguncian tidak bisa dibatalkan.',
  ],
} satisfies Guide
