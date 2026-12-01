import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Satu daftar orang dan badan usaha untuk ketiga perusahaan: pelanggan, pemasok, sopir, mekanik, karyawan dan mitra truk. Kontak yang dibuat di Hauling juga ada di Bengkel dan Kantin.',
  who: 'Kepala dan Admin menambah dan mengubah. Kasir, Akuntan dan Pemilik melihat (Pemilik juga mengubah).',
  tasks: [
    {
      title: 'Menambah kontak',
      can: 'entry',
      steps: [
        'Klik **Tambah kontak**.',
        'Isi **Kode** (unik untuk semua perusahaan, mis. S-12) dan **Nama**; **Telepon** dan **Catatan** boleh kosong.',
        'Centang satu atau beberapa **Peran**, lalu **Simpan**.',
      ],
      result: 'Kontak muncul di pilihan halaman yang memakai peran itu: Pelanggan dan Sopir di Surat Tugas, Mitra truk di Truk, Pemasok di Pembelian, Mekanik di Bengkel, Karyawan di Gaji Karyawan dan Kasir.',
    },
    {
      title: 'Mengubah atau menonaktifkan',
      can: 'entry',
      steps: [
        'Klik ikon pensil pada barisnya.',
        'Ubah data atau perannya. Untuk orang yang sudah keluar, hapus centang **Aktif**.',
        'Klik **Simpan**.',
      ],
      result: 'Kontak nonaktif pindah ke tab **Nonaktif**, hilang dari pilihan, dan tetap tampil di dokumen lama.',
    },
    {
      title: 'Menghapus kontak salah ketik',
      can: 'entry',
      steps: [
        'Klik ikon tempat sampah, lalu **Ya, hapus**.',
        'Bila ditolak, kontak itu sudah dipakai di transaksi: nonaktifkan saja.',
      ],
    },
  ],
  terms: [
    ['Peran', 'Pelanggan, Pemasok, Sopir, Mekanik, Karyawan, Mitra truk. Satu kontak bisa punya beberapa peran, mis. sopir yang juga belanja kredit di kantin.'],
    ['Aktif · Nonaktif · Semua', 'Tab status. Angka di tab Nonaktif = jumlah kontak nonaktif.'],
  ],
  notes: [
    'Cari dengan kode, nama atau telepon; pilih peran di kotak pilihan untuk menyaring.',
    'Kasir Kantin bisa menambah pembeli langsung dari Kasir (**Pembeli baru**); hasilnya juga masuk di sini.',
  ],
} satisfies Guide
