import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Pelanggan Hauling: tiap pelanggan dengan tarif yang berlaku hari ini, ritase 30 hari terakhir, dan piutangnya. Buka untuk memasang tarif baru atau melihat siapa yang belum membayar.',
  who: 'Kepala Hauling mengatur tarif; Admin, Akuntan dan Pemilik melihat.',
  tasks: [
    {
      title: 'Memasang tarif baru',
      can: 'masters',
      steps: [
        'Klik **Tambah tarif**.',
        'Pilih **Pelanggan**, isi **Berlaku mulai**, **Tarif (Rp per ton-km)**, **Berat yang ditagih** dan **Toleransi susut (%)**.',
        'Klik **Simpan**.',
      ],
      result: 'Surat tugas bertanggal sejak hari itu memakai tarif baru. Tarif lama tetap berlaku untuk tanggal sebelumnya.',
    },
    {
      title: 'Melihat riwayat satu pelanggan',
      steps: ['Klik nama pelanggan: riwayat tarif, tagihan, ritase, dan siapa yang mengubah apa.'],
    },
  ],
  terms: [
    ['Tarif berlaku', 'Tarif per ton-km yang berlaku hari ini, dan sejak kapan. "belum ada" = surat tugas pelanggan ini belum bisa dibuat.'],
    ['Berat ditagih', 'Berat yang dipakai menghitung tagihan: timbangan tujuan, timbangan tambang, atau yang terendah dari keduanya.'],
    ['Toleransi susut', 'Batas susut (selisih netto tambang dan tujuan) yang wajar menurut kontrak. Lewat dari ini, ritasenya ditandai merah di Surat Tugas.'],
    ['30 hari', 'Ritase selesai dan ton ditagih dalam 30 hari terakhir.'],
    ['Piutang', 'Jumlah sisa semua tagihan pelanggan hari ini. Merah di bawahnya = bagian yang lewat jatuh tempo.'],
  ],
  notes: [
    'Yang tampil hanya pelanggan yang sudah punya tarif atau ritase. Pelanggan baru ditambahkan di Kontak, lalu diberi tarif di sini.',
    'Tarif tiap surat tugas disalin saat surat tugas terbit. Mengubah atau menambah tarif tidak mengubah surat tugas dan tagihan yang sudah ada.',
  ],
} satisfies Guide
