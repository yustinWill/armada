import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Biaya di jalan yang dibebankan ke satu truk: tol, parkir, ban, tilang, derek. Tagihan Bengkel WSTA masuk ke sini sendiri dari work order.',
  who: 'Admin dan Kepala Hauling mencatat; Pemilik dan Akuntan bisa melihat',
  tasks: [
    {
      title: 'Mencatat biaya',
      can: 'entry',
      steps: [
        'Klik **Catat biaya**.',
        'Isi **Tanggal**, **Truk**, **Jenis** dan **Jumlah (Rp)**.',
        'Bila biayanya untuk satu rit, pilih di **Ritase (opsional)**; daftar itu berisi surat tugas truk itu 45 hari terakhir.',
        'Tulis **Keterangan** bila perlu, lalu **Simpan**.',
      ],
      result: 'Biaya muncul di daftar dengan nomor BL-, dan masuk laba truk di periode tanggalnya.',
    },
    {
      title: 'Membetulkan atau menghapus',
      can: 'entry',
      steps: [
        'Klik ikon pensil di baris biaya untuk mengubahnya, atau ikon tempat sampah untuk menghapusnya.',
        'Baris **dari work order** tidak bisa diubah di sini: ubah work order-nya di Bengkel.',
      ],
    },
  ],
  terms: [
    ['Total tersaring', 'Jumlah semua biaya yang cocok dengan periode, jenis dan pencarian yang dipilih, bukan hanya halaman ini.'],
    ['Tagihan bengkel', 'Biaya bengkel truk dari work order Bengkel WSTA, masuk sendiri saat work order ditagih ke Hauling.'],
  ],
  notes: [
    'Di laba truk, Tagihan bengkel masuk baris Bengkel; jenis lainnya masuk Biaya lain.',
    'Biaya truk mitra ikut ditanggung mitra lewat settlement. Biaya di periode yang sudah dikunci, atau truk mitra yang periodenya sudah di-settlement, tidak bisa diubah atau dihapus.',
    'Daftar menampilkan semua tanggal; pilih periode di samping pencarian untuk menyaringnya.',
  ],
} satisfies Guide
