import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Papan kerja mekanik: siapa mengerjakan kendaraan apa, kendaraan yang belum punya mekanik, dan log kerja per jasa. Buka untuk membagi pekerjaan.',
  who: 'Kepala dan Admin Bengkel menugaskan; semua peran, Akuntan dan Pemilik melihat.',
  tasks: [
    {
      title: 'Menugaskan mekanik',
      can: 'entry',
      steps: [
        'Pada kartu **Kendaraan menunggu mekanik**, klik **Tugaskan**. Atau klik **Tugaskan mekanik** di kanan atas dan pilih kendaraannya.',
        'Pilih satu mekanik atau lebih di **Mekanik**.',
        'Klik **Tugaskan**.',
      ],
      result: 'Mekanik ditambahkan ke work order (yang sudah ada tetap). Statusnya berubah menjadi Kerja.',
    },
    {
      title: 'Melihat siapa nganggur',
      steps: [
        'Lihat kotak **Mekanik kerja**: nama yang siap tertulis di bawah angkanya.',
        'Di **Status mekanik sekarang**, klik kartu mekanik yang bekerja untuk membuka work order-nya.',
      ],
    },
    {
      title: 'Memeriksa log kerja',
      steps: [
        'Di **Log kerja**, pilih periode dan, bila perlu, satu mekanik.',
        'Cari nomor WO, plat atau jasa di kotak cari. Klik nomor WO untuk membukanya.',
      ],
    },
  ],
  terms: [
    ['Mekanik kerja', 'Mekanik yang ditugaskan di work order belum keluar, dari seluruh mekanik aktif.'],
    ['Kendaraan menunggu', 'Work order di bengkel yang belum punya mekanik. Tanggal di bawahnya adalah yang paling lama.'],
    ['Okupansi rata-rata', 'Rata-rata hari kerja mekanik dibagi jumlah hari periode komisi yang sedang dihitung. Hari kerja = hari ketika ia mengerjakan jasa di work order selesai.'],
    ['Nganggur ≥3 hari', 'Siap, tetapi pekerjaan terakhirnya selesai 3 hari lalu atau lebih.'],
    ['Jasa periode ini · komisi (kartu)', 'Jumlah baris jasa dan komisi mekanik itu pada periode komisi yang sedang dihitung.'],
    ['Fee jasa · Bagian', 'Fee jasa di work order selesai; bagian mekanik = fee × 60% dibagi jumlah mekanik pada jasa itu. **Bersama** = mekanik lain pada jasa yang sama.'],
  ],
  notes: [
    'Log kerja hanya berisi work order yang sudah keluar.',
    'Menugaskan di sini mengisi mekanik work order saja. Bagian komisi dihitung dari mekanik yang dipilih pada tiap baris jasa di formulir work order.',
    'Mekanik yang sudah nonaktif tampil hanya selama masih memegang pekerjaan.',
  ],
} satisfies Guide
