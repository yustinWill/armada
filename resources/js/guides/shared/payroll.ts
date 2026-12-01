import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Gaji bulanan karyawan perusahaan ini (bukan sopir, mekanik atau mitra: mereka dibayar di slip, komisi dan settlement). Buka di akhir bulan untuk memposting dan membayar gaji.',
  who: 'Kepala perusahaan, Akuntan dan Pemilik. Tiap perusahaan (Hauling, Bengkel, Kantin) punya daftar gajinya sendiri.',
  tasks: [
    {
      title: 'Menambah karyawan ke daftar gaji',
      can: 'period',
      steps: [
        'Pastikan orangnya ada di Kontak dengan peran **Karyawan**.',
        'Klik **Tambah karyawan**, pilih **Karyawan**, isi **Gaji pokok (Rp)** per bulan dan **Jabatan**, lalu **Simpan**.',
      ],
      result: 'Ia ikut posting gaji berikutnya.',
    },
    {
      title: 'Memposting gaji bulan ini',
      can: 'period',
      steps: [
        'Pilih periode yang berakhir di akhir bulan (15–akhir).',
        'Isi **Lembur** dan **Bonus** per orang bila ada; **Bersih** langsung dihitung.',
        'Klik **Posting gaji periode**. Di jendelanya, centang siapa yang **utang kantinnya** ikut dipotong.',
        'Klik **Ya, posting**.',
      ],
      result: 'Slip gaji (GJ-…) dibuat per orang dengan status **Belum dibayar**; angkanya tidak bisa diubah lagi.',
    },
    {
      title: 'Mencatat gaji sudah dibayar',
      can: 'period',
      steps: [
        'Klik **Tandai dibayar** pada barisnya, lalu **Ya, dibayar**.',
        'Salah tekan? Klik **Batal dibayar**.',
      ],
      result: 'Status menjadi **Dibayar**.',
    },
    {
      title: 'Mengubah gaji pokok atau mengeluarkan karyawan',
      can: 'period',
      steps: [
        'Pada baris yang belum diposting, klik ikon pensil untuk mengubah gaji pokok dan jabatan.',
        'Klik ikon keluarkan untuk mengeluarkannya dari daftar gaji, lalu **Ya, keluarkan**.',
      ],
      result: 'Berlaku untuk posting berikutnya; slip yang sudah diposting tidak berubah.',
    },
  ],
  terms: [
    ['Gaji pokok', 'Per bulan, diposting sekali di periode 15–akhir bulan.'],
    ['Potongan', 'Potong yang masih terbuka atas nama orang itu, dari perusahaan mana pun, bertanggal sampai akhir periode: mis. servis Bengkel yang dibayar potong. Ikut dipotong saat posting.'],
    ['Utang kantin', 'Kredit kantin yang belum dibayar sampai akhir periode. Hanya dipotong bila dicentang saat posting; yang tidak dicentang tetap kredit di Siapa Berutang.'],
    ['Bersih', 'Gaji pokok + lembur + bonus − potongan. Utang kantin yang dicentang ikut dikurangkan saat posting. Merah bila minus.'],
    ['Belum diposting · Belum dibayar · Dibayar', 'Belum ada slip; slip sudah ada tetapi belum dibayar; sudah ditandai dibayar.'],
  ],
  notes: [
    'Di periode 1–14 tabel kosong: gaji hanya dibayar di periode yang berakhir di akhir bulan.',
    '**Tandai dibayar** hanya mencatat tanggal bayar; uangnya tetap diserahkan di luar aplikasi.',
    'Laba Rugi memakai slip yang sudah diposting (pokok + lembur + bonus); sebelum posting, gaji pokok dipakai sebagai perkiraan.',
    'Slip di periode yang sudah dikunci tidak bisa dibuat lagi; menandai dibayar tetap bisa.',
  ],
} satisfies Guide
