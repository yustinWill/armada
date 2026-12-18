import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Rincian satu work order: barang, jasa, margin dan pembayaran. Buka untuk memeriksa pekerjaan, mengubahnya atau menyelesaikannya.',
  who: 'Semua peran di Bengkel, Akuntan dan Pemilik melihat. Kepala dan Admin bisa mengubah dan menyelesaikan.',
  tasks: [
    {
      title: 'Menyelesaikan kendaraan',
      can: 'entry',
      steps: [
        'Klik **Selesai** di kanan atas (hanya ada selama kendaraan belum keluar).',
        'Klik **Ya, selesai**.',
      ],
      result: 'Status menjadi Selesai; stok keluar dan faktur diposting.',
    },
    {
      title: 'Mengubah isi work order',
      can: 'entry',
      steps: [
        'Klik **Ubah**, lalu betulkan barang, jasa, mekanik atau pembayaran.',
        'Klik **Simpan**. Kembali ke halaman ini dengan angka yang dihitung ulang.',
      ],
    },
    {
      title: 'Membuka data terkait',
      steps: [
        'Klik plat, sopir, penagih, mekanik atau nama barang untuk membuka halamannya.',
        'Kendaraan Hauling membuka halaman truknya di Hauling bila peran Anda boleh membukanya.',
      ],
    },
  ],
  terms: [
    ['Margin', 'Jumlah penjualan barang dikurangi qty × HPP. Kosong bila HPP belum ada.'],
    ['HPP', 'Harga beli rata-rata saat barang keluar. **Belum diposting** = kendaraan belum keluar. **HPP Rp 0** = harga beli belum diisi.'],
    ['Bagian per mekanik', 'Fee jasa × 60%, dibagi rata antar mekanik pada jasa itu.'],
    ['Sudah dibayar · Cicilan diterima', 'Hanya untuk Kredit: pembayaran yang sudah dicatat di Piutang.'],
    ['Kotak biru', 'Truk Hauling kita: faktur ditagihkan ke Hauling yang menjalankannya sebagai biaya truk (truk mitra: ditanggung mitra lewat laba truk di settlement).'],
  ],
  notes: [
    'Pembayaran dicatat dan dihapus di halaman Piutang, bukan di sini.',
    'Tombol **Ubah** tidak ada untuk saldo awal dari Lark.',
    'Pada periode terkunci work order tidak bisa diubah.',
  ],
} satisfies Guide
