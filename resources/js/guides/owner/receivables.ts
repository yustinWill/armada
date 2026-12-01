import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Semua tagihan yang belum lunas di Hauling, Bengkel dan Kantin dalam satu daftar, dengan umurnya. Buka untuk tahu siapa yang harus ditagih dulu.',
  who: 'Pemilik dan Akuntan',
  tasks: [
    {
      title: 'Mencari siapa yang harus ditagih',
      steps: [
        'Lihat tabel ringkasan di atas: tiap perusahaan per umur tagihan. Angka merah berarti sudah lewat jatuh tempo.',
        'Ketik nama pelanggan, nomor dokumen atau **HL**/**WS**/**KT** di kotak **Cari**.',
        'Klik baris pelanggan untuk melipat atau membuka dokumennya.',
      ],
      result: 'Pelanggan dengan sisa terbesar ada di atas; tiap dokumen menampilkan nilai, dibayar, sisa dan umurnya.',
    },
  ],
  terms: [
    ['Sisa', 'Nilai dokumen dikurangi pembayaran yang sudah dicatat.'],
    ['Umur', '**lewat N hari** = sudah melewati jatuh tempo; **N hari lagi** = belum jatuh tempo. Dikelompokkan: belum jatuh tempo, 1–30, 31–60, 61–90 dan lebih dari 90 hari.'],
    ['Hauling', 'Faktur pelanggan yang masih ada sisanya.'],
    ['Bengkel', 'Work order yang belum lunas. Yang ditagih ke truk sendiri ditandai **antarperusahaan**.'],
    ['Kantin', 'Penjualan kredit kantin yang belum dilunasi. Kantin tidak punya termin, jadi jatuh temponya di hari jual.'],
  ],
  notes: [
    'Halaman ini hanya untuk dibaca. Pembayaran dicatat di halaman piutang tiap perusahaan, dan bisa dibatalkan di sana.',
    'Tidak tergantung periode; umur dihitung per hari ini.',
  ],
} satisfies Guide
