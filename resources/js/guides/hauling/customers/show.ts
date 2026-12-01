import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Satu pelanggan: tarifnya dari waktu ke waktu, tagihan dan sisanya, ritasenya, dan riwayat perubahan. Buka untuk mengatur tarif atau memeriksa ritase yang belum ditagih.',
  who: 'Kepala Hauling mengatur tarif; Admin, Akuntan dan Pemilik melihat.',
  tasks: [
    {
      title: 'Menambah tarif baru',
      can: 'masters',
      steps: [
        'Di kartu **Tarif**, klik **Tarif baru**.',
        'Isi **Berlaku mulai**, **Tarif (Rp per ton-km)**, **Berat yang ditagih** dan **Toleransi susut (%)**.',
        'Klik **Simpan**.',
      ],
      result: 'Baris baru muncul; yang sedang berlaku bertanda **berlaku**, yang tanggalnya di depan bertanda **akan datang**.',
    },
    {
      title: 'Memperbaiki tarif',
      can: 'masters',
      steps: ['Klik ikon pensil pada baris tarif, ubah, lalu **Simpan**. Dua tarif pelanggan yang sama tidak boleh mulai di tanggal yang sama.'],
    },
    {
      title: 'Mencari ritase yang belum ditagih',
      steps: ['Di tabel **Ritase**, lihat kolom **Ditagih**: "belum" (kuning) = selesai tapi belum masuk tagihan. Klik nomor surat tugas atau tagihan untuk membukanya.'],
    },
  ],
  terms: [
    ['Tarif berlaku', 'Tarif per ton-km hari ini, berat yang ditagih dan toleransi susutnya.'],
    ['Piutang', 'Jumlah sisa semua tagihan; merah bila ada yang lewat jatuh tempo.'],
    ['Ritase di kartu atas', 'Jumlah ritase selesai, dan yang belum ditagih.'],
    ['Tabel Ritase', 'Ritase tidak batal, 300 terakhir, terbaru di atas. Tarif tiap surat tugas diambil saat terbit.'],
    ['Pendapatan', 'Ton ditagih × jarak × tarif surat tugas itu.'],
  ],
  notes: [
    'Tarif lama dan surat tugas yang sudah terbit tidak berubah bila tarif diubah. Perbaikan hanya berlaku untuk surat tugas berikutnya.',
    'Tidak ada tarif pada tanggal surat tugas = surat tugas ditolak dengan pesan "belum punya tarif".',
    'Siapa mengubah pelanggan atau tarifnya dicatat di bagian Riwayat Perubahan di bawah.',
  ],
} satisfies Guide
