import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Daftar potongan yang masih terbuka: orang atau mitra yang berutang ke salah satu perusahaan dan akan dipotong dari pembayaran berikutnya. Buka untuk tahu berapa yang akan dipotong dan di mana.',
  who: 'Pemilik dan Akuntan',
  tasks: [
    {
      title: 'Memeriksa potongan yang terbuka',
      steps: [
        'Lihat kotak di atas: total potongan terbuka dan jumlahnya per tempat dipotong.',
        'Cari nama, asal atau **HL**/**WS**/**KT** di kotak **Cari**.',
        'Klik baris orang untuk melipat atau membuka rinciannya.',
      ],
      result: 'Tiap baris menunjukkan tanggal, perusahaan yang ditagih, asal, catatan dan jumlah.',
    },
  ],
  terms: [
    ['Berutang ke', 'Perusahaan yang berhak atas uangnya.'],
    ['Asal', '**Belanja kantin**, **Bengkel** (pekerjaan dibayar potong) atau **Kelebihan solar** (klaim solar melewati batas).'],
    ['→ Slip sopir / Settlement mitra / Komisi mekanik', 'Tempat potongan itu akan dinetto: sopir di slip berikutnya, mitra di settlement berikutnya, mekanik di komisi berikutnya.'],
    ['Belum ada slip: tagih manual', 'Orang itu bukan sopir, mitra atau mekanik, jadi tidak ada pembayaran yang bisa memotongnya. Perlu ditagih sendiri (tampil kuning).'],
  ],
  notes: [
    'Halaman ini hanya untuk dibaca. Potongan dinetto otomatis saat slip, settlement atau komisi dibuat.',
    'Potongan kantin menjadi potong hanya saat gajian, untuk orang yang dicentang pembuat slip.',
  ],
} satisfies Guide
