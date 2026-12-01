import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Komisi tiap mekanik untuk satu periode. Buka saat periode selesai untuk memeriksa, memposting, lalu menandai komisi sudah dibayar.',
  who: 'Kepala Bengkel, Akuntan dan Pemilik memposting dan menandai dibayar. Peran lain hanya melihat.',
  tasks: [
    {
      title: 'Memposting komisi periode',
      can: 'period',
      steps: [
        'Pilih periode di kiri atas tabel.',
        'Periksa tiap baris: jasa, hari kerja, komisi, potongan dan bersih.',
        'Klik **Posting komisi periode**.',
        'Bila mekanik punya utang kantin, centang yang dipotong sekarang, lalu klik **Posting**.',
      ],
      result: 'Komisi dibekukan sebagai hutang ke mekanik (status **Belum dibayar**) dan potongan terbuka mereka ditutup.',
    },
    {
      title: 'Menandai sudah dibayar',
      can: 'period',
      steps: [
        'Pada baris yang statusnya **Belum dibayar**, klik **Tandai dibayar**.',
        'Baca pertanyaannya, lalu klik **Ya, dibayar**.',
      ],
      result: 'Status menjadi **Dibayar**. Salah tekan? Klik **Batal dibayar** lalu **Ya, batalkan**.',
    },
  ],
  terms: [
    ['Jasa', 'Jumlah baris jasa yang dikerjakan mekanik itu pada periode, termasuk rekap sheet sebelum sistem.'],
    ['Hari kerja · Okupansi', 'Jumlah hari berbeda ia mengerjakan jasa; okupansi = hari kerja dibagi jumlah hari periode.'],
    ['Komisi 60%', '60% × fee jasa yang ia kerjakan (dibagi rata antar mekanik pada satu jasa), ditambah rekap sheet. "rekap sheet" di bawah angkanya adalah bagian dari sheet lama yang sudah ikut dijumlah.'],
    ['Potongan', 'Potongan terbuka atas mekanik itu (mis. pekerjaan bengkel dibayar potong) sampai akhir periode, dari perusahaan mana pun.'],
    ['Utang kantin', 'Kredit kantin yang belum lunas. Hanya dipotong bila dicentang saat posting.'],
    ['Bersih', 'Komisi dikurangi potongan (dan utang kantin yang dicentang). Setelah diposting angkanya tetap.'],
    ['Belum diposting / Belum dibayar / Dibayar', 'Belum diposting: masih dihitung ulang. Belum dibayar: sudah diposting, belum dibayar. Dibayar: sudah ditandai dibayar.'],
  ],
  notes: [
    'Posting hanya untuk mekanik yang komisinya lebih dari nol dan belum diposting; sisanya tidak berubah.',
    'Menandai dibayar hanya mencatat harinya. Tidak ada transaksi lain yang berubah, dan bisa dibatalkan.',
    'Posting tidak bisa dibatalkan dari halaman ini. Periksa angkanya dulu.',
    'Tombol **Posting komisi periode** mati bila tidak ada yang perlu diposting.',
  ],
} satisfies Guide
