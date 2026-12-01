import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Daftar mekanik Bengkel. Buka untuk menambah mekanik baru atau menonaktifkan yang sudah keluar.',
  who: 'Kepala Bengkel (dan Pemilik) menambah dan mengubah. Peran lain melihat.',
  tasks: [
    {
      title: 'Menambah mekanik',
      can: 'masters',
      steps: [
        'Klik **Tambah mekanik**.',
        'Periksa **Kode** (terisi otomatis), isi **Nama** dan **No. HP**.',
        'Klik **Simpan**.',
      ],
      result: 'Mekanik muncul di pilihan work order, Papan Mekanik dan Komisi Mekanik.',
    },
    {
      title: 'Menonaktifkan mekanik yang keluar',
      can: 'masters',
      steps: [
        'Klik ikon pensil pada mekanik.',
        'Hilangkan centang **Aktif**, lalu **Simpan**.',
      ],
      result: 'Status menjadi **Nonaktif** dan ia hilang dari papan dan pilihan mekanik.',
    },
  ],
  terms: [
    ['Sekarang', '**Kerja** diikuti plat = sedang ditugaskan di work order yang belum keluar. **Siap** = bebas. **Nonaktif** = sudah tidak bekerja.'],
  ],
  notes: [
    'Mekanik tidak login. Pekerjaannya dicatat Admin lewat work order.',
    'Mekanik adalah kontak dengan peran mekanik; datanya juga terlihat di Kontak.',
    'Mekanik nonaktif tetap tampil di Papan Mekanik selama masih memegang pekerjaan, dan komisi lamanya tetap ada.',
  ],
} satisfies Guide
