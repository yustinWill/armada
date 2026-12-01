import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Daftar kendaraan yang dilayani Bengkel dan siapa yang menagihnya. Buka untuk menambah kendaraan baru atau mengubah pemiliknya.',
  who: 'Kepala dan Admin Bengkel menambah dan mengubah. Peran lain, Akuntan dan Pemilik melihat.',
  tasks: [
    {
      title: 'Menambah kendaraan',
      can: 'entry',
      steps: [
        'Klik **Tambah kendaraan**.',
        'Isi **Kode / plat**. Penulisan diseragamkan, jadi hrn12 menjadi HRN 12.',
        'Pilih **Jenis**. Untuk Internal, **Pemilik** diisi hanya bila truk mitra; kosong berarti truk Armada Hauling sendiri. Untuk jenis lain, pilih pelanggan pemiliknya.',
        'Klik **Simpan**.',
      ],
      result: 'Kendaraan bisa dipilih di work order. Kendaraan juga bisa ditambah langsung dari formulir work order.',
    },
    {
      title: 'Mengubah pemilik atau jenis',
      can: 'entry',
      steps: [
        'Klik ikon pensil pada kendaraan.',
        'Ubah isian, lalu **Simpan**.',
      ],
    },
    {
      title: 'Mencari kendaraan',
      steps: [
        'Ketik plat atau pemilik di kotak cari, atau pilih tab jenis.',
        'Urutkan lewat judul kolom **Kendaraan**, **WO** atau **Total WO**.',
      ],
    },
  ],
  terms: [
    ['Jenis', 'Internal = truk Armada Hauling (sendiri atau milik mitra). Jenis lain = kendaraan pelanggan luar.'],
    ['Ditagih ke', 'Pemilik kendaraan. Truk Internal ditagih ke Hauling; baris kecilnya menjelaskan antar-perusahaan langsung atau lewat settlement mitra.'],
    ['Sekarang', '**Di bengkel** bila ada work order yang belum keluar.'],
    ['WO · Total WO', 'Jumlah work order kendaraan itu dan total nilainya.'],
  ],
  notes: [
    'Satu kode hanya boleh sekali di Bengkel.',
    'Kendaraan tidak bisa dihapus dari halaman ini.',
    'Pekerjaan truk Internal menjadi biaya truk itu di Hauling; mitra menanggungnya lewat laba truk di settlement, tidak sebagai potongan.',
  ],
} satisfies Guide
