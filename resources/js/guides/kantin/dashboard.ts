import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Keadaan kantin sekarang (siapa berutang, stok yang habis) dan hasil satu periode atau bulan: penjualan, laba, biaya, barang terlaris. Di bawahnya nota per giliran jaga untuk serah terima kas.',
  who: 'Kepala dan Admin Kantin, Akuntan dan Pemilik.',
  tasks: [
    {
      title: 'Melihat hasil periode',
      steps: [
        'Pilih periode atau bulan di pemilih **Periode** (‹ › untuk mundur atau maju sebulan).',
        'Baca kotak **Penjualan**, **Laba kotor**, **Biaya operasional** dan **Laba bersih**; panah hijau/merah membandingkan dengan rentang sepanjang itu tepat sebelumnya.',
        'Klik sebuah kotak untuk membuka asal angkanya (Laba Rugi, atau Biaya Operasional).',
      ],
    },
    {
      title: 'Menelusuri satu hari',
      can: 'reports',
      steps: [
        'Di grafik **Penjualan per hari**, klik batang hari itu.',
        'Laba Rugi periode hari itu terbuka, rinci per hari.',
      ],
    },
    {
      title: 'Serah terima kas satu giliran',
      steps: [
        'Di **Transaksi per giliran**, pilih tanggal, lalu jam mulai dan jam selesai giliran.',
        'Cocokkan uang di laci dengan jumlah **Tunai**; **Kredit** tidak menghasilkan uang hari itu.',
        '**Sehari penuh** mengembalikan jam ke 00.00–23.59. Klik nomor nota untuk membuka rinciannya.',
      ],
    },
    {
      title: 'Memperbaiki harga beli di atas harga jual',
      can: 'entry',
      steps: [
        'Bila muncul pita kuning di atas, klik **Lihat & perbaiki**.',
        'Ikuti saran tiap barang: atur satuan beli (isi per dus/pak) bila harga beli ternyata harga per dus, atau naikkan harga jual.',
      ],
      result: 'Barang hilang dari daftar setelah harga beli tidak lagi di atas harga jual.',
    },
  ],
  terms: [
    ['Saat ini', 'Tidak ikut pemilih periode: kredit yang belum dibayar dan stok per hari ini.'],
    ['Siapa berutang', 'Lima orang dengan kredit kantin terbesar yang belum dibayar. **Semua** membuka Siapa Berutang.'],
    ['Stok habis / rendah', 'Barang yang stoknya di bawah atau sama dengan stok minimum: oranye habis atau rendah, merah minus.'],
    ['Penjualan', 'Nota kasir ditambah rekap harian dari sheet lama, di rentang yang dipilih.'],
    ['Laba kotor', 'Penjualan dikurangi HPP rata-rata bergerak barang yang terjual.'],
    ['Laba bersih', 'Laba kotor dikurangi gaji karyawan Kantin dan Biaya Operasional. Hanya untuk satu periode atau satu bulan penuh; selain itu tampil –.'],
    ['Terlaris · Tunai dan kredit', 'Dihitung dari nota kasir saja; rekap harian sheet tidak memuat barang dan cara bayar. Persennya menunjukkan berapa bagian penjualan yang tercakup.'],
    ['Jam (WIB)', 'Jam nota menurut zona perangkat yang dipakai; tanggal dan periode tetap menurut hari WITA.'],
  ],
  notes: [
    'Saat dibuka, Periode menampilkan bulan penjualan terakhir.',
    'Grafik harian tidak memuat hari ini, karena penjualannya belum lengkap.',
  ],
} satisfies Guide
