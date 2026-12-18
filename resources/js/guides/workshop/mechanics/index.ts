import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Daftar semua mekanik dan bengkel tempat masing-masing bekerja. Buka untuk menambah mekanik baru, memindahkannya ke bengkel lain, atau menonaktifkan yang sudah keluar.',
  who: 'Kepala Bengkel (dan Pemilik) menambah dan mengubah. Peran lain melihat.',
  tasks: [
    {
      title: 'Menambah mekanik',
      can: 'masters',
      steps: [
        'Klik **Tambah mekanik**.',
        'Periksa **Kode** (terisi otomatis), isi **Nama** dan **No. HP**.',
        'Di **Bengkel**, bengkel yang sedang dibuka sudah dicentang; centang bengkel lain bila ia juga bekerja di sana.',
        'Klik **Simpan**.',
      ],
      result: 'Mekanik muncul di pilihan work order, Papan Mekanik, Dasbor dan Komisi Mekanik bengkel yang dicentang.',
    },
    {
      title: 'Memindahkan mekanik ke bengkel lain',
      can: 'masters',
      steps: [
        'Klik ikon pensil pada mekanik.',
        'Di **Bengkel**, centang bengkel barunya dan hilangkan centang yang lama, lalu **Simpan**.',
      ],
      result: 'Kolom **Bengkel** berubah. Work order yang masih ia pegang dan komisinya di bengkel lama tetap ada sampai selesai.',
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
    ['Bengkel', 'Kode bengkel tempat ia bekerja. **belum ada** = mekanik yang dibuat dari Kontak di luar bengkel; ubah dan centang bengkelnya agar bisa dipilih di work order.'],
    ['Sekarang', '**Kerja** diikuti plat = sedang ditugaskan di work order yang belum keluar. **Siap** = bebas. **Nonaktif** = sudah tidak bekerja.'],
  ],
  notes: [
    'Mekanik tidak login. Pekerjaannya dicatat Admin lewat work order.',
    'Mekanik adalah kontak dengan peran mekanik; datanya juga terlihat di Kontak. Mekanik yang ditambahkan dari Kontak di sebuah bengkel otomatis bekerja di bengkel itu.',
    'Mekanik nonaktif tetap tampil di Papan Mekanik selama masih memegang pekerjaan, dan komisi lamanya tetap ada.',
  ],
} satisfies Guide
