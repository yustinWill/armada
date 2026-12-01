import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Rincian satu settlement mitra: laba tiap truknya dan bagaimana hasil akhirnya dihitung. Cetak untuk diserahkan bersama uangnya.',
  who: 'Kepala Hauling dan Akuntan (juga menandai dibayar); Admin dan Pemilik melihat.',
  tasks: [
    {
      title: 'Mencetak dan membayar',
      steps: [
        'Periksa angka **Hasil** dan tabel **Per truk**.',
        'Klik **Cetak** untuk dokumen bertanda tangan.',
        'Setelah uang diserahkan, klik **Tandai dibayar** lalu **Ya, dibayar**.',
      ],
      result: 'Kolom **Dibayar** di atas berisi tanggalnya.',
    },
    {
      title: 'Membatalkan tanda dibayar',
      can: 'period',
      steps: ['Klik **Batal dibayar**, lalu **Ya, batalkan**.'],
      result: 'Settlement kembali belum dibayar.',
    },
  ],
  terms: [
    ['Per truk', 'Tiap truk mitra: ritase, ton, pendapatan, lalu biayanya (upah sopir, solar, bengkel, biaya lain, leasing). Laba = pendapatan − semua biaya itu.'],
    ['Rugi periode lalu', 'Hasil minus settlement sebelumnya yang dibawa ke sini.'],
    ['− Cicilan DP & potongan', 'DP dan potongan digabung. Hasil = Laba truk + rugi lalu − angka ini.'],
    ['Hasil minus', 'Tidak dibayar; dibawa ke settlement berikutnya.'],
    ['Kotak kuning "berbeda dari settlement ini"', 'Laba per Truk periode itu sekarang tidak sama dengan salinan di settlement. Selisihnya tertulis per truk dan komponen.'],
  ],
  notes: [
    'Nomor truk bisa diklik untuk membuka halaman truk.',
    '**Tandai dibayar** hanya mencatat tanggal. Tombolnya tidak muncul bila hasilnya Rp 0 atau minus.',
  ],
} satisfies Guide
