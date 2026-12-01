import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Tagihan Pelanggan = tagihan ke tiap pelanggan untuk ritase selesai satu periode, dan pembayarannya. Buka untuk membuat tagihan di akhir periode dan memantau piutang yang belum lunas.',
  who: 'Kepala Hauling dan Akuntan membuat tagihan dan mencatat pembayaran; Admin hanya melihat. Pemilik bisa melihat.',
  tasks: [
    {
      title: 'Membuat tagihan satu periode',
      can: 'period',
      steps: [
        'Klik **Buat tagihan periode**.',
        'Pilih **Periode**, lalu klik **Buat**.',
      ],
      result: 'Satu tagihan untuk tiap pelanggan yang punya ritase selesai di periode itu yang belum ditagih. Ritase yang sudah masuk tagihan tidak ditagih dua kali.',
    },
    {
      title: 'Mencatat pembayaran pelanggan',
      can: 'payments',
      steps: [
        'Klik nomor atau nama pelanggan untuk membuka tagihannya.',
        'Klik **Catat pembayaran**.',
        'Isi **Tanggal**, **Cara**, **Jumlah (Rp)** (sudah terisi sebesar sisa; boleh dikurangi untuk cicilan) dan **Catatan**.',
        'Klik **Simpan**.',
      ],
      result: 'Kolom **Sisa** berkurang. Lunas penuh = status **Lunas**.',
    },
    {
      title: 'Mencari tagihan',
      steps: [
        'Tab **Belum lunas** menampilkan yang masih ada sisa; **Semua** juga memuat yang lunas.',
        'Urutkan dengan klik judul kolom **Tanggal**, **Tagihan** atau **Jatuh tempo**.',
      ],
    },
  ],
  terms: [
    ['Tagihan', 'Jumlah pendapatan semua ritase di tagihan itu. Pendapatan tiap ritase sudah tetap sejak surat tugas terbit. Di bawahnya tertulis "dibayar" bila sudah ada cicilan.'],
    ['Sisa', 'Tagihan − semua pembayaran. Merah selama masih ada sisa.'],
    ['Jatuh tempo', '30 hari sesudah tanggal akhir periode. Merah bila sudah lewat dan masih ada sisa.'],
    ['Piutang (di bawah judul)', 'Jumlah sisa semua tagihan hari ini. Angka merah = bagian yang sudah lewat jatuh tempo.'],
    ['Status', 'Belum dibayar, Sebagian, Lewat jatuh tempo, atau Lunas. Arti tiap lencana ada di ikon ⓘ kolom Status.'],
  ],
  notes: [
    'Pembayaran tidak bisa melebihi sisa tagihan.',
    'Cara **Potong utang kita** hanya mencatat bahwa tagihan dilunasi dengan utang kita ke pelanggan itu; tidak ada yang berubah di halaman lain.',
    'Pembayaran bisa dihapus bila salah catat (lihat halaman rincian tagihan).',
    'Tanggal pembayaran sampai tanggal penguncian ditolak; begitu juga tagihan di periode yang sudah dikunci.',
  ],
} satisfies Guide
