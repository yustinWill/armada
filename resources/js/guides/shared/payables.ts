import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Pembelian kredit Bengkel atau Kantin yang belum lunas ke pemasok: umur hutang per pemasok dan faktur satu per satu. Buka untuk mencatat pembayaran ke pemasok.',
  who: 'Kepala perusahaan, Akuntan dan Pemilik.',
  tasks: [
    {
      title: 'Mencatat pembayaran ke pemasok',
      can: 'payments',
      steps: [
        'Di tab **Belum lunas**, klik **Catat bayar** pada fakturnya.',
        'Isi **Tanggal**, **Jumlah (Rp)** (terisi sisa; boleh dicicil) dan **Catatan**, mis. transfer BCA.',
        'Klik **Simpan pembayaran**.',
      ],
      result: 'Sisa berkurang. Bila nol, faktur pindah ke tab **Lunas**.',
    },
    {
      title: 'Menghapus pembayaran yang salah',
      can: 'payments',
      steps: [
        'Klik **Catat bayar** (atau **Pembayaran** pada faktur lunas).',
        'Klik ikon tempat sampah pada cicilan yang salah, lalu **Hapus pembayaran**.',
      ],
      result: 'Jumlah itu terutang lagi. Tercatat di Riwayat Perubahan.',
    },
    {
      title: 'Melihat hutang yang perlu dibayar dulu',
      steps: [
        'Baca **Umur hutang per pemasok**; angka merah = lewat jatuh tempo lebih dari 30 hari.',
        'Cari nomor, faktur atau pemasok di kotak cari. Klik baris pemasok untuk melipat atau membuka fakturnya.',
      ],
    },
  ],
  terms: [
    ['Sisa hutang hari ini', 'Jumlah sisa semua pembelian kredit yang belum lunas.'],
    ['Belum jatuh tempo … > 90 hari', 'Sisa hutang menurut berapa hari lewat jatuh tempo per hari ini.'],
    ['Umur', 'Hijau Lunas; abu-abu menghitung hari menuju jatuh tempo; merah lewat jatuh tempo dan masih ada sisa.'],
    ['n× cicilan', 'Jumlah pembayaran yang sudah dicatat untuk faktur itu.'],
  ],
  notes: [
    'Pembelian kredit dicatat di Pembelian dengan **Jatuh tempo**; hutangnya muncul di sini dengan sendirinya.',
    'Pembelian yang sudah dibayar sebagian tidak bisa diubah menjadi Tunai atau totalnya di bawah yang sudah dibayar.',
    'Pembayaran bertanggal sampai tanggal penguncian tidak bisa dicatat atau dihapus.',
  ],
} satisfies Guide
