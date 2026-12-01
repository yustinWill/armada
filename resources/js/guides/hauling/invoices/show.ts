import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Satu tagihan pelanggan: rinciannya per rute dan daftar pembayarannya. Buka untuk mencetak, mencatat pembayaran, atau mengoreksi pembayaran yang salah.',
  who: 'Kepala Hauling dan Akuntan mencatat dan menghapus pembayaran; Admin dan Pemilik melihat.',
  tasks: [
    {
      title: 'Mencatat pembayaran',
      can: 'payments',
      steps: [
        'Klik **Catat pembayaran** (atau **Catat** di kartu Pembayaran).',
        'Isi **Tanggal**, pilih **Cara**: Transfer, Tunai, atau Potong utang kita.',
        'Periksa **Jumlah (Rp)**: terisi sebesar sisa, ubah bila hanya cicilan. **Catatan** boleh diisi, misalnya "cicilan ke-2".',
        'Klik **Simpan**.',
      ],
      result: 'Pembayaran muncul di kartu Pembayaran dan **Sisa** berkurang.',
    },
    {
      title: 'Menghapus pembayaran yang salah',
      can: 'payments',
      steps: [
        'Di kartu **Pembayaran**, klik ikon tempat sampah pada barisnya.',
        'Klik **Hapus pembayaran**.',
      ],
      result: 'Jumlah itu tertagih lagi. Penghapusan tercatat di Riwayat Perubahan.',
    },
    {
      title: 'Mencetak',
      steps: ['Klik **Cetak** untuk tagihan yang dikirim ke pelanggan.'],
    },
  ],
  terms: [
    ['Rincian per rute', 'Tiap baris = satu rute di tagihan ini. Jumlah = ton ditagih × jarak × Rp per ton-km, dijumlah dari semua ritasenya.'],
    ['Ton ditagih', 'Netto tambang atau netto tujuan, sesuai pilihan berat yang ditagih di tarif pelanggan.'],
    ['Rp/ton-km', 'Tarif pelanggan saat surat tugas terbit.'],
    ['Sisa', 'Tagihan − pembayaran. Hijau bila Rp 0.'],
    ['Cara: Potong utang kita', 'Lunas dengan utang kita ke pelanggan. Hanya dicatat sebagai cara bayar.'],
  ],
  notes: [
    'Tagihan tidak bisa diubah atau dihapus di sini. Ritase di dalamnya sudah tetap saat tagihan dibuat.',
    'Pembayaran tidak bisa melebihi sisa. Tanggal pembayaran pada atau sebelum tanggal penguncian ditolak, termasuk saat menghapus.',
    'Nama pelanggan dan rute bisa diklik untuk membuka halamannya.',
  ],
} satisfies Guide
