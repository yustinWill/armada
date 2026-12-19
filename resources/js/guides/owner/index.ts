import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Gambaran ketiga perusahaan dalam satu layar: apa yang belum dibayar hari ini, dan bagaimana kinerja satu periode atau satu bulan. Buka untuk melihat apakah usaha sehat dan ke mana harus melihat lebih dalam.',
  who: 'Pemilik dan Akuntan (semua perusahaan; hanya bisa dilihat)',
  tasks: [
    {
      title: 'Melihat piutang hari ini',
      steps: [
        'Lihat bagian **Saat ini** di atas. Isinya tidak ikut periode yang dipilih.',
        'Centang perusahaan yang ingin dihitung untuk melihat total, umur dan pelanggan penunggak terbesarnya.',
        'Klik nama perusahaan untuk membuka halaman piutangnya, atau nama pelanggan untuk membuka daftar **Piutang** yang sudah dicari ke pelanggan itu.',
        'Di bawah total, label merah menunjukkan yang lewat jatuh tempo. Label kuning menunjukkan potong yang belum terpotong dari slip, settlement atau komisi; klik untuk membuka **Potongan**.',
      ],
    },
    {
      title: 'Melihat satu periode atau satu bulan',
      steps: [
        'Bagian **Periode** terbuka pada bulan berjalan. Buka pilihan di kanan atas untuk **Per periode** (setengah bulan) atau bulan lain.',
        'Pilih periodenya. Semua kartu di bawahnya berubah mengikutinya.',
        'Klik sebuah batang, baris atau judul kartu untuk membuka halaman yang menjelaskan angka itu (Laba Rugi, Kinerja Truk, Surat Tugas atau Pelanggan).',
      ],
      result: 'Tiap klik membuka halaman lain untuk periode yang sama; tidak ada klik yang hanya menyaring ulang Ringkasan.',
    },
    {
      title: 'Membandingkan dengan periode lain',
      steps: [
        'Di kartu **Dibanding periode lain**, pilih periode yang dilihat dan satu sampai empat pembandingnya.',
        'Baca grafik (pendapatan, biaya, laba per periode) lalu tabel perubahan tiap perusahaan.',
      ],
      result: 'Kartu ini hanya muncul bila ada dua periode atau lebih.',
    },
  ],
  terms: [
    ['Saat ini', 'Angka hari ini (piutang). Tidak berubah saat periode diganti.'],
    ['Periode', 'Bagian yang mengikuti pilihan **Per periode** atau **Per bulan**. Per bulan menggabungkan dua periode setengah bulan.'],
    ['Pendapatan, biaya dan laba', 'Pendapatan per perusahaan. Laba Hauling = laba truk; laba Bengkel dan Kantin = penjualan dikurangi HPP. Gaji, Biaya Operasional dan bagian mitra baru terlihat di Laba Rugi, jadi laba di sini bisa lebih besar dari laba bersih.'],
    ['Truk rugi', 'Lencana merah di kartu pertama: truk yang labanya di bawah nol pada periode ini. Klik untuk membukanya di Kinerja Truk.'],
    ['Truk jalan per hari', 'Satu petak per hari: jumlah truk berbeda yang jalan. Titik oranye berarti ada truk di bengkel hari itu.'],
    ['Merah', 'Tunggakan yang sudah lewat jatuh tempo, atau biaya yang naik. Hijau dan biru bukan peringatan.'],
  ],
  notes: [
    'Halaman ini hanya untuk dibaca; tidak ada yang bisa diubah dari sini.',
    'Periode yang masih berjalan diisi sampai kemarin, jadi lebih kecil dari periode yang sudah penuh saat dibandingkan.',
    'Penjelasan tiap kartu ada di ikon ⓘ pada judulnya.',
  ],
} satisfies Guide
