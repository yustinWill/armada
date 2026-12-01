import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Mesin kasir kantin: catat setiap penjualan di sini, tunai atau kredit. Bisa dipakai di komputer dengan keyboard atau di HP dengan ketukan.',
  who: 'Kasir, Admin dan Kepala Kantin.',
  tasks: [
    {
      title: 'Penjualan tunai',
      can: 'kasir',
      steps: [
        'Ketik kode atau nama barang di kotak cari, lalu **Enter**; atau ketuk kotak barangnya. Ketik **3*teh** untuk 3 sekaligus.',
        'Ubah jumlah dengan **−** / **+** atau ketik angkanya; jumlah 0 atau ikon tempat sampah menghapus baris.',
        'Biarkan **Pembeli** kosong (Umum) dan pilih **Tunai**.',
        'Periksa **Total**, terima uangnya, lalu **Simpan Tunai** (F9).',
      ],
      result: 'Nota baru muncul di tabel penjualan tanggal itu di bawah, dan keranjang kosong lagi.',
    },
    {
      title: 'Penjualan kredit',
      can: 'kasir',
      steps: [
        'Masukkan barang seperti biasa.',
        'Pilih **Pembeli** (F4). Di bawahnya tampil kredit yang belum dibayar orang itu.',
        'Pilih **Kredit** (F7), lalu **Simpan Kredit** (F9).',
      ],
      result: 'Nota tercatat **Kredit · belum dibayar** dan orang itu muncul di Siapa Berutang.',
    },
    {
      title: 'Pembeli belum ada di daftar',
      can: 'kasir',
      steps: [
        'Klik ikon **Pembeli baru** di samping kotak Pembeli.',
        'Isi **Kode**, **Nama** dan **Peran** (Karyawan, Sopir atau Mekanik), lalu **Tambah**.',
      ],
      result: 'Orang itu masuk Kontak dan langsung terpilih sebagai pembeli.',
    },
    {
      title: 'Mencatat penjualan hari sebelumnya',
      can: 'kasir',
      steps: [
        'Ganti tanggal di kanan atas (paling lambat hari ini).',
        'Catat seperti biasa; tabel di bawah ikut menampilkan nota tanggal itu.',
      ],
    },
    {
      title: 'Membatalkan nota yang salah',
      can: 'approve',
      steps: [
        'Di tabel penjualan di bawah, klik ikon **Batalkan** pada notanya, lalu **Ya, batalkan**.',
        'Catat ulang dengan benar bila perlu. Nota tidak bisa diubah.',
      ],
      result: 'Nota hilang dan stok barangnya kembali.',
    },
  ],
  terms: [
    ['Tombol keyboard', '**F2** cari barang · **F4** pembeli · **F6** tunai · **F7** kredit · **F9** atau **Ctrl+Enter** simpan · **↑ ↓** pilih hasil cari · **Esc** kosongkan pencarian.'],
    ['stok', 'Stok tercatat barang. Merah = 0 atau minus. Barang tetap bisa dijual; peringatan kuning **stok tercatat** muncul bila jumlahnya melebihi stok, dan stoknya menjadi minus.'],
    ['harga beli > jual', 'Peringatan kuning: harga beli barang ini lebih tinggi dari harga jualnya. Beri tahu Kepala agar harganya diperbaiki di Barang & Stok.'],
    ['Bayar', 'Tunai = dibayar di kasir. Kredit = dicatat atas nama pembeli sampai dilunasi atau dipotong gaji.'],
  ],
  notes: [
    'Di HP, total dan tombol **Bayar** tetap terlihat di bawah layar selama keranjang belum tampak; ketuk **Bayar** untuk turun ke keranjang.',
    'Harga yang dipakai adalah harga jual barang saat disimpan.',
    'Kredit hanya untuk pembeli bernama. Kasir tidak memutuskan potong gaji: yang membuat slip sopir, komisi mekanik, settlement mitra atau gaji karyawan memilih apakah kredit seseorang dipotong.',
    'Nota bertanggal sampai tanggal penguncian tidak bisa dibuat atau dibatalkan.',
  ],
} satisfies Guide
