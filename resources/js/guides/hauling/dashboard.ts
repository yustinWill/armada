import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Halaman pertama Hauling. Atas: apa yang terjadi sekarang dan apa yang harus diurus hari ini. Bawah: hasil periode yang dipilih.',
  who: 'Kepala dan Admin Hauling, Pemilik, Akuntan',
  tasks: [
    {
      title: 'Mengurus yang perlu tindakan',
      steps: [
        'Lihat kartu **Perlu tindakan**: tiap jenis menampilkan tiga yang terburuk.',
        'Klik satu baris untuk membuka klaim, surat tugas, tagihan atau truknya, lalu selesaikan di sana.',
        'Klik **+… lainnya** atau **Buka semua** untuk daftar lengkapnya.',
      ],
      result: 'Yang sudah diurus hilang dari kartu saat halaman dimuat ulang. Jenis yang kosong menampilkan tanda centang hijau.',
    },
    {
      title: 'Melihat hasil periode',
      steps: [
        'Pilih periode, bulan atau rentang di pemilih kanan bagian **Periode**; panah ‹ › pindah satu langkah.',
        'Baca empat angka teratas; panah hijau atau merah membandingkannya dengan periode atau rentang sebelumnya.',
        'Klik sebuah batang atau tanggal di grafik untuk membuka surat tugas, truk, rute atau klaim di balik angkanya. **Detail** membuka halaman lengkapnya.',
      ],
    },
  ],
  terms: [
    ['Saat ini', 'Keadaan sekarang, tidak tergantung periode yang dipilih.'],
    ['Surat tugas berjalan', 'Surat tugas yang sudah berangkat tetapi tiba belum dicatat.'],
    ['Klaim solar menunggu', 'Klaim yang belum disetujui atau dipotong Kepala, dengan nilainya.'],
    ['Piutang pelanggan', 'Sisa tagihan pelanggan yang belum dibayar, hari ini.'],
    ['Jalan · Di bengkel · Siap', 'Jalan = ada surat tugas yang belum tiba. Di bengkel = ada work order Bengkel yang belum keluar. Siap = tidak keduanya.'],
    ['Nganggur ≥3 hari', 'Truk siap yang jalan terakhirnya 3 hari lalu atau lebih.'],
    ['Belum ditutup ≥2 hari', 'Surat tugas yang tanggalnya 2 hari lalu atau lebih dan tiba belum dicatat.'],
    ['Klaim solar di atas toleransi', 'Klaim menunggu yang liternya melewati standar rute + toleransi. Persen = selisih terhadap standar; "lebih" = nilai kelebihannya.'],
    ['Surat tugas belum tiba >24 jam', 'Diterbitkan lebih dari 24 jam lalu dan tiba belum dicatat.'],
    ['Tagihan lewat jatuh tempo', 'Tagihan yang masih bersisa dan jatuh temponya sudah lewat. Tagihan yang jatuh tempo hari ini belum dihitung telat.'],
    ['Ritase', 'Rit yang selesai (sudah tiba) di periode, dengan tonase yang ditagih dan jumlah truk yang jalan.'],
    ['Laba truk', 'Pendapatan dikurangi upah sopir, solar, bengkel, biaya lain dan leasing semua truk.'],
    ['Solar vs standar', 'Liter yang diklaim dibanding standar rute semua rit. Merah = di atas toleransi.'],
    ['Truk jalan per hari', 'Angka di tanggal = berapa truk berbeda yang jalan hari itu; titik oranye = ada truk di bengkel.'],
  ],
  notes: [
    'Laba (per truk, ubin Laba truk, grafik laba dan ke mana uang pergi) hanya terlihat oleh Kepala, Admin, Akuntan dan Pemilik; Kasir melihat ritase, pendapatan dan solar saja.',
    'Periode awal adalah bulan dari periode yang sedang berjalan.',
    'Hari ini tidak ikut grafik rit dan tonase karena ritnya belum lengkap.',
    'Laba tiap truk dan rinciannya ada di **Kinerja Truk**, tab **Laba periode**.',
  ],
} satisfies Guide
