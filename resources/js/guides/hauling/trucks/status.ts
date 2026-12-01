import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Semua truk di satu halaman: sedang apa sekarang, labanya di periode terpilih, hari jalannya, dan labanya sejak data ada.',
  who: 'Semua peran di Hauling serta Pemilik dan Akuntan. Tab laba dan hari hanya untuk Kepala, Admin, Akuntan dan Pemilik.',
  tasks: [
    {
      title: 'Mencari truk yang perlu dilihat',
      steps: [
        'Di tab **Status sekarang**, klik chip status, mis. **Di bengkel** atau **Nganggur ≥3 hari**, untuk menyaring. Klik lagi untuk melepas.',
        'Ketik kode, plat atau mitra di kotak cari.',
        'Klik judul kolom untuk mengurutkan, lalu klik truknya untuk membuka halamannya.',
      ],
    },
    {
      title: 'Membandingkan laba truk',
      can: 'reports',
      steps: [
        'Buka tab **Laba periode** dan pilih periode atau bulan di kanan atas.',
        'Saring dengan **Milik sendiri** / **Mitra** atau **Hanya yang rugi**; klik judul kolom untuk mengurutkan.',
        'Klik › di depan truk untuk rincian biaya, rute dan ritasenya. Klik angka **Laba** untuk hitungannya.',
        'Untuk satu periode, **Excel (CSV)** mengunduh tabelnya.',
      ],
    },
    {
      title: 'Melihat hari jalan dan riwayat',
      can: 'reports',
      steps: [
        '**Hari per truk**: tiap truk × tiap hari periode terpilih. Klik truk untuk halamannya.',
        '**Seumur hidup**: laba tiap truk per periode sejak data ada; pemilih periode disembunyikan.',
      ],
    },
  ],
  terms: [
    ['Jalan', 'Ada surat tugas yang belum tiba.'],
    ['Di bengkel', 'Ada work order Bengkel yang belum keluar.'],
    ['Siap', 'Tidak jalan dan tidak di bengkel.'],
    ['Nonaktif', '**Aktif** tidak dicentang di Master → Truk.'],
    ['Nganggur ≥3 hari', 'Siap, tetapi jalan terakhirnya 3 hari lalu atau lebih.'],
    ['Belum ditutup ≥2 hari', 'Surat tugasnya bertanggal 2 hari lalu atau lebih dan tiba belum dicatat: catat tibanya atau batalkan.'],
    ['Laba', 'Pendapatan − upah sopir − klaim solar − bengkel − biaya lain − leasing. Merah = rugi.'],
    ['Leasing', 'Separuh leasing bulanan per periode, jalan atau tidak.'],
    ['Okupansi', 'Hari dengan rit selesai ÷ semua hari di periode.'],
    ['Solar vs std', 'Liter diklaim dibanding standar rute. Merah = di atas toleransi.'],
    ['di bengkel (badge)', 'Truk sedang di bengkel: biaya perbaikannya belum masuk laba sampai work order selesai dan ditagih.'],
    ['Tren', 'Laba periode selesai terakhir dibanding periode sebelumnya.'],
  ],
  notes: [
    'Kolom laba dan tab Laba periode / Seumur hidup hanya terlihat oleh Kepala, Admin, Akuntan dan Pemilik.',
    'Status sekarang selalu keadaan hari ini; periode hanya mengubah kolom rit, laba dan solar.',
    'Truk mitra: labanya milik mitra lewat settlement.',
  ],
} satisfies Guide
