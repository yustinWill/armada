import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Dua laporan satu periode: Produktivitas Sopir (siapa membawa berapa) dan Produktivitas Rute (rute mana paling ramai dan menghasilkan). Buka sesudah periode berjalan untuk membandingkan sopir atau rute, atau untuk mengunduh ke Excel.',
  who: 'Kepala Hauling, Admin, Akuntan dan Pemilik.',
  tasks: [
    {
      title: 'Membaca satu laporan',
      steps: [
        'Pilih laporan di menu **Laporan**: **Sopir** atau **Rute**.',
        'Pilih periode di kanan atas. Laporan selalu untuk satu periode.',
        'Lihat kartu angka di atas, lalu tabelnya. Klik judul kolom untuk mengurutkan, klik lagi untuk membalik.',
        'Ketik di kolom **Cari…** untuk menyaring sopir atau rute.',
      ],
    },
    {
      title: 'Mengunduh ke Excel',
      steps: ['Pilih periodenya, lalu klik **Excel (CSV)**.'],
      result: 'Berkas CSV berisi semua baris periode itu (tanpa saringan cari), dengan titik koma dan koma desimal untuk Excel berbahasa Indonesia.',
    },
  ],
  terms: [
    ['Isi laporan', 'Hanya ritase **selesai** yang tanggal surat tugasnya di periode itu.'],
    ['Ritase / Ton', 'Jumlah ritase dan berat ditagih dalam ton.'],
    ['Ton/ritase', 'Ton dibagi ritase: rata-rata muatan.'],
    ['Hari kerja (Sopir)', 'Jumlah hari berbeda sopir itu punya ritase selesai.'],
    ['Okupansi (Sopir)', 'Hari kerja dibagi jumlah hari dalam periode.'],
    ['Truk dipakai (Sopir)', 'Berapa truk berbeda yang dipakai sopir itu.'],
    ['Upah / Upah sopir', 'Jumlah upah ritase yang tercatat di surat tugas.'],
    ['Truk (Rute)', 'Berapa truk berbeda yang lewat rute itu.'],
    ['Pendapatan (Rute)', 'Jumlah pendapatan ritase di rute itu. Di kartu atas tertulis dalam juta (jt).'],
    ['Solar vs standar', 'Liter solar yang diklaim dibanding standar rutenya, dalam persen. Merah bila lebih dari 10% di atas standar. Untuk Rute, satu klaim dibagi ke ritasenya menurut standar.'],
    ['Sopir aktif / Rute aktif', 'Yang punya ritase selesai di periode itu.'],
  ],
  notes: [
    'Laporan dihitung langsung dari surat tugas dan klaim solar; tidak perlu menunggu slip atau tagihan dibuat.',
    'Laba per truk ada di Kinerja Truk (tab **Laba periode**), bukan di sini.',
  ],
} satisfies Guide
