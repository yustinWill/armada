import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Daftar titik muat (pit tambang) dan titik bongkar (pelabuhan). Buka untuk menambah lokasi sebelum membuat rute baru.',
  who: 'Kepala Hauling mengubah; Admin, Akuntan dan Pemilik melihat.',
  tasks: [
    {
      title: 'Menambah atau mengubah lokasi',
      can: 'masters',
      steps: [
        'Klik **Tambah lokasi**, atau ikon pensil pada barisnya.',
        'Isi **Kode** (tidak boleh kembar), **Nama**, dan **Jenis**: Pit tambang atau Pelabuhan.',
        'Klik **Simpan**.',
      ],
      result: 'Lokasi bisa dipilih di Rute & Upah: pit untuk **Dari**, pelabuhan untuk **Ke**.',
    },
    {
      title: 'Melihat rute dari satu lokasi',
      steps: ['Klik nama lokasi: peta rutenya dan pemakaiannya.'],
    },
  ],
  terms: [['Jenis', 'Pit tambang = tempat muat. Pelabuhan = tempat bongkar.']],
  notes: ['Mengubah nama atau jenis lokasi memengaruhi rute yang memakainya; rute baru perlu pit dan pelabuhan yang tepat.'],
} satisfies Guide
