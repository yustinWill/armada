import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Semua yang dicatat dan diubah di Hauling, terbaru di atas: siapa, kapan, dan apa. Buka untuk menelusuri siapa mencatat atau mengubah sesuatu.',
  who: 'Semua peran di Hauling (Kepala, Admin, Kasir) serta Pemilik dan Akuntan; hanya melihat',
  tasks: [
    {
      title: 'Mencari satu kejadian',
      steps: [
        'Klik chip jenisnya di atas, mis. **Klaim solar** atau **Diubah**, untuk menyaring. **Semua** menampilkan semuanya lagi.',
        'Klik baris untuk membuka surat tugas, klaim atau truknya.',
        'Klik **Lebih lama** untuk 30 kejadian sebelumnya; **Terbaru** kembali ke awal.',
      ],
    },
  ],
  terms: [
    ['Berangkat · Tiba · Batal', 'Surat tugas diterbitkan, tiba dicatat, atau dibatalkan Kepala.'],
    ['Klaim solar · Disetujui · Dipotong', 'Klaim dicatat, lalu diputuskan Kepala: disetujui seluruhnya atau kelebihannya dipotong dari slip sopir.'],
    ['Cek tangki', 'Isi tangki truk dibaca; estimasi solar truk itu dihitung mulai dari sini.'],
    ['Diubah · Dihapus', 'Perubahan atau penghapusan data Hauling yang sudah dicatat, dengan nilai lama → baru.'],
    ['Penguncian', 'Tanggal penguncian diubah: data sampai tanggal itu tidak bisa diubah lagi.'],
    ['Jam', 'Jam di perangkat Anda. Kejadian hari ini hanya menampilkan jamnya.'],
  ],
  notes: [
    'Baris yang tidak bisa diklik tidak punya halaman: data yang sudah dihapus, atau data seperti biaya dan rute.',
    '**Diubah** dan **Dihapus** hanya mencatat perubahan oleh pengguna yang masuk; impor dan sistem tidak tercatat.',
    'Pemilik dan Akuntan melihat riwayat semua perusahaan di **Riwayat Perubahan**.',
  ],
} satisfies Guide
