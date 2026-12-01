import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Satu pit atau pelabuhan dengan semua rute yang berawal atau berakhir di sana, dan seberapa sering dipakai. Buka untuk melihat ke mana muatan dari pit dibawa atau dari mana muatan ke pelabuhan datang.',
  who: 'Semua yang bisa membuka Hauling.',
  tasks: [
    {
      title: 'Membaca peta rute',
      steps: [
        'Lihat garis tiap rute: makin tebal, makin sering dijalani 30 hari terakhir. Garis putus-putus = tidak ada ritase.',
        'Di tabel bawah, klik kode rute untuk membukanya, atau nama lokasi lawan untuk pindah ke sana.',
      ],
    },
  ],
  terms: [
    ['30 hari', 'Ritase selesai dan ton dalam 30 hari terakhir.'],
    ['Semua waktu', 'Semua ritase selesai sejak awal.'],
    ['Pendapatan', 'Jumlah pendapatan ritase selesai di rute itu, semua waktu.'],
  ],
  notes: ['Belum ada rute? Tambahkan di Rute & Upah.'],
} satisfies Guide
