import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Satu truk: sedang apa sekarang, uang dan solarnya di periode terpilih, servisnya, dan riwayat labanya. Buka untuk tahu kenapa truk ini untung atau rugi.',
  who: 'Semua peran di Hauling serta Pemilik dan Akuntan',
  tasks: [
    {
      title: 'Mencari tahu kenapa untung atau rugi',
      steps: [
        'Pilih periode atau bulan di kanan atas (tab **Periode terpilih**).',
        'Klik angka **Rit**, **Pendapatan**, **Laba**, **Solar vs standar** atau **Servis** untuk rinciannya.',
        'Gulir ke **Ritase**, **Servis** dan tabel sopir dan rute untuk tiap catatannya; klik nomornya untuk membukanya.',
      ],
    },
    {
      title: 'Mencatat untuk truk ini',
      can: 'entry',
      steps: [
        'Klik **Tindakan** di kanan atas.',
        'Pilih **Buat surat tugas**, **Klaim solar baru** atau **Catat biaya lain**: halaman itu terbuka dengan formulir dan truk ini sudah terisi.',
      ],
    },
    {
      title: 'Mencatat cek tangki',
      can: 'approve',
      steps: [
        'Klik **Catat cek tangki** di kartu **Estimasi solar di tangki** (atau lewat **Tindakan**).',
        'Isi **Tanggal**, **Liter di tangki** yang benar-benar terbaca, dan **Alasan**, lalu **Simpan**.',
      ],
      result: 'Estimasi tangki lanjut dari angka itu. Cek yang salah bisa dihapus lewat ikon tempat sampah di barisnya; catatannya tetap tersimpan.',
    },
    {
      title: 'Melihat riwayat',
      steps: [
        'Buka tab **Riwayat**: laba dan biaya tiap periode sejak data ada, biaya bengkel dan rit per bulan.',
        'Klik sebuah periode atau bulan untuk membukanya di tab **Periode terpilih**.',
      ],
    },
  ],
  terms: [
    ['Laba', 'Pendapatan − upah sopir − klaim solar − bengkel − biaya lain − leasing. Truk mitra: labanya milik mitra lewat settlement.'],
    ['Estimasi solar di tangki', 'Diteruskan dari sebelumnya: + liter tiap pengisian (klaim dan solar pelabuhan saat Tiba), − standar rute tiap ritase. Cek tangki menyetelnya ke isi yang terbaca.'],
    ['Di atas kapasitas', 'Garis merah putus-putus = kapasitas tangki. Estimasi di atasnya berarti solar terpakai setidaknya sebanyak itu lebih dari standar.'],
    ['Di bawah nol', 'Ada ritase yang pengisiannya belum diklaim, atau pemakaian lebih irit dari standar.'],
    ['Servis', 'Work order Bengkel WSTA dan tagihan bengkel luar. Yang **masih di bengkel** belum masuk laba sampai ditagih ke Hauling.'],
  ],
  notes: [
    'Isi kapasitas tangki di Master → Truk agar pemakaian di atas standar bisa ditandai.',
    'Hanya Kepala yang mencatat dan menghapus cek tangki, karena mengubah cara klaim berikutnya dibaca.',
  ],
} satisfies Guide
