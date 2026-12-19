import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Tagihan Bengkel yang belum dibayar: umur piutang per pelanggan dan faktur kredit satu per satu. Buka untuk mencatat pembayaran atau menagih yang terlambat.',
  who: 'Kepala Bengkel, Akuntan dan Pemilik mencatat pembayaran. Peran lain melihat.',
  tasks: [
    {
      title: 'Mencatat pembayaran',
      can: 'payments',
      steps: [
        'Di tab **Belum lunas**, klik **Catat bayar** pada fakturnya.',
        'Isi **Tanggal**, **Jumlah (Rp)** (terisi sisa tagihan; boleh dicicil) dan **Catatan**.',
        'Klik **Simpan pembayaran**.',
      ],
      result: 'Sisa berkurang. Bila sisa nol, faktur pindah ke tab **Lunas** dengan umur **Lunas**.',
    },
    {
      title: 'Membatalkan pembayaran yang salah',
      can: 'payments',
      steps: [
        'Klik **Catat bayar** (atau **Pembayaran** pada faktur lunas).',
        'Klik ikon tempat sampah pada cicilan yang salah, lalu **Hapus pembayaran**.',
      ],
      result: 'Jumlah itu terutang lagi. Tercatat di Riwayat Perubahan.',
    },
    {
      title: 'Melihat siapa yang menunggak',
      steps: [
        'Baca tabel **Umur piutang per pelanggan**; angka merah = lewat 31 hari atau lebih.',
        'Cari WO, plat atau pelanggan di kotak cari. Klik baris pelanggan untuk melipat atau membuka fakturnya.',
      ],
    },
  ],
  terms: [
    ['Belum jatuh tempo … > 90 hari', 'Sisa tagihan menurut berapa hari lewat jatuh tempo per hari ini. Kolom bergeser ke kanan makin lama terlambat.'],
    ['Potong', 'Pekerjaan yang dibayar potong dan belum ditutup di slip, settlement, komisi atau gaji orangnya. Ini bukan tagihan: ditutup saat pembayaran periode dibuat.'],
    ['Umur', 'Hijau Lunas; abu-abu menghitung hari menuju jatuh tempo; merah lewat jatuh tempo dan masih ada sisa.'],
    ['Antar-perusahaan', 'Tagihan ke Hauling kita yang menjalankan truknya, atas pekerjaan truk itu.'],
    ['n× cicilan', 'Jumlah pembayaran yang sudah dicatat untuk faktur itu.'],
  ],
  notes: [
    'Jatuh tempo kredit adalah 30 hari setelah tanggal keluar, kecuali diisi lain di work order.',
    'Jumlah pembayaran tidak bisa melebihi sisa tagihan.',
    'Saldo awal dari Lark ikut dihitung di sini.',
  ],
} satisfies Guide
