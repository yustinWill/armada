# Petunjuk hitung stok (hari go-live)

Untuk admin Bengkel dan Kantin. Buka file di Excel (kolom dipisah titik koma), isi, simpan tetap sebagai CSV, lalu
serahkan kembali. Jangan ubah kolom **Kode** dan jangan hapus baris.

| File | Isi yang diminta |
|---|---|
| `bengkel-hitung-stok.csv` | Stok fisik untuk 97 barang yang ditandai |
| `kantin-hitung-stok.csv` | Stok fisik untuk 22 barang yang ditandai, dan harga beli per pcs untuk 5 barang (langkah 3) |
| `bengkel-harga-beli-prioritas.csv` | Harga beli asli untuk 131 barang (langkah 3) |

## 1. Barang mana yang dihitung

Saring kolom **Perlu dihitung** = `Ya`. Kolom **Alasan** menjelaskan kenapa angka Lark-nya diragukan. Kolom Lark di
sebelah kanan hanya untuk pembanding; jangan disalin begitu saja.

## 2. Tulis hasil hitung di **Stok fisik**

- Hitung dalam **satuan jual**: pcs, botol, bungkus, liter. Bukan dus atau pak. Satu dus isi 24 ditulis `24`.
- Barang yang habis ditulis `0`. **Jangan dikosongkan:** baris bertanda `Ya` yang Stok fisiknya kosong ditolak
  saat dimuat.
- Hitung semua di hari yang sama, sebelum ada penjualan hari itu.
- Ada yang ditemukan di rak tapi tidak ada di daftar? Tulis di baris baru paling bawah: Kode, Nama, Harga beli,
  Harga jual, Stok fisik.

## 3. Harga beli

- **Bengkel:** isi kolom **Harga beli** di `bengkel-harga-beli-prioritas.csv` dari nota pemasok terakhir, harga per
  satuan jual. Daftar sudah diurutkan dari nilai stok terbesar; kerjakan dari atas.
- **Kantin:** COCA COLA, FANTA MERAH, SPRITE, 76 APEL dan PINBOLT tercatat dengan harga per dus/pak. Ganti
  **Harga beli**-nya dengan harga **per pcs**: harga dus dibagi isi dus.
- Harga beli yang tidak diketahui biarkan kosong; jangan ditebak.

## 4. Nama

Baris dengan Alasan "Nama diisi dari kode Lark" namanya diisi otomatis. Betulkan bila salah.
