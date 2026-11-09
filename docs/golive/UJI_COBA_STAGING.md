# Uji coba di staging (sebelum go-live)

Untuk staf yang nanti memakai armada. Tujuannya: memastikan pekerjaan harian bisa diselesaikan tanpa bantuan, dan
menemukan yang membingungkan sebelum data asli masuk.

- Buka **http://armada.178.128.93.203.sslip.io:8083** di HP atau laptop yang biasa dipakai.
- Tidak perlu kata sandi. Ganti peran lewat lingkaran inisial di kanan atas → di bawah **Masuk sebagai**, pilih nama peran yang menjadi judul bagian (mis. **Kasir Kantin**).
- Semua data di staging adalah data uji. Boleh dicoba, salah pun tidak apa-apa.
- Setiap langkah: centang **OK** bila hasilnya sesuai. Bila tidak, atau ada yang membingungkan, tulis di **Catatan**
  (apa yang diklik, apa yang muncul) dan ambil tangkapan layar.

## 0. Persiapan — Pemilik, sekali sebelum yang lain mulai

Periode terakhir di staging berakhir 27 Okt, jadi transaksi hari ini belum masuk periode mana pun.

| No | Langkah | Yang harus terlihat | OK | Catatan |
|---|---|---|---|---|
| 1 | Di tab **Hauling**: **Pengaturan → Periode** → **Tambah periode**. Kode `2026-10-P2`, nama `Okt periode 2`, mulai 28 Okt 2026, sampai 27 Nov 2026. | Periode baru ada di daftar. | ☐ | |
| 2 | Ulangi di tab **Bengkel** dan **Kantin**, dengan isian yang sama. | Tiga perusahaan punya Okt periode 2. | ☐ | |

**Sopir uji:** pilih satu sopir (siapa saja) dan pakai sopir yang sama di bagian 1 dan 2. Tulis namanya di sini: ________

## 1. Kasir Kantin

| No | Langkah | Yang harus terlihat | OK | Catatan |
|---|---|---|---|---|
| 1 | Buka **Kasir**. Ketuk 2 barang, lalu **Simpan Tunai**. | Nota baru muncul di **Penjualan** hari ini, total sama. | ☐ | |
| 2 | Ketik `3*` lalu nama satu barang, pilih barangnya. | Barang masuk keranjang dengan qty 3. | ☐ | |
| 3 | Pilih **Pembeli** = sopir uji, pilih **Kredit**, **Simpan Kredit**. | Nota kredit tercatat atas nama sopir uji. | ☐ | |
| 4 | Buka **Siapa Berutang**. | Sopir uji ada, dengan jumlah nota tadi. | ☐ | |
| 5 | Di HP: ulangi langkah 1. | Tombol cukup besar, total terlihat di bawah layar, tombol **Bayar** membawa ke keranjang. | ☐ | |

## 2. Admin Hauling

| No | Langkah | Yang harus terlihat | OK | Catatan |
|---|---|---|---|---|
| 1 | **Surat Tugas & Ritase** → **Buat surat tugas**: tanggal hari ini, truk, **sopir uji**, rute, pelanggan. Lampirkan satu foto. **Buat**. | Surat tugas baru berstatus **Berangkat**, foto bisa dibuka. | ☐ | |
| 2 | Pada surat tugas itu: **Catat tiba**, isi netto tambang dan netto tujuan. | Status berubah jadi tiba; ritase dan ton terhitung. | ☐ | |
| 3 | **Klaim Solar** → **Klaim baru**: truk yang sama, sopir uji, centang ritasenya, isi **Liter di pelabuhan** dan **Liter dari tangki WSTA**. **Simpan**. | Klaim tercatat, menunggu persetujuan. | ☐ | |
| 4 | **Biaya Lain** → **Catat biaya** untuk truk itu. | Biaya muncul di daftar. | ☐ | |
| 5 | **Status Truk**. | Truk dari langkah 1 terlihat dengan status yang benar. | ☐ | |

## 3. Kepala Hauling

| No | Langkah | Yang harus terlihat | OK | Catatan |
|---|---|---|---|---|
| 1 | **Klaim Solar**: **Setujui** klaim dari Admin. | Status klaim berubah jadi disetujui. | ☐ | |
| 2 | **Slip Sopir** → **Buat slip periode**, pilih **Okt periode 2**. Di **Potong utang kantin?**, centang sopir uji (belum tercentang sendiri). **Buat**. | Slip sopir uji memuat potongan kantin. | ☐ | |
| 3 | Masuk sebagai **Kasir Kantin** → **Siapa Berutang**. | Sopir uji tidak berutang lagi. | ☐ | |
| 4 | **Tagihan Pelanggan** → **Buat tagihan periode**. | Tagihan per pelanggan berisi ritase periode itu. | ☐ | |
| 5 | **Laporan → Laba per Truk**. | Truk dari Admin langkah 1 ada; pendapatan, upah, solar dan biaya masuk akal. | ☐ | |

## 4. Kepala Bengkel

| No | Langkah | Yang harus terlihat | OK | Catatan |
|---|---|---|---|---|
| 1 | **Work Order** → **Kendaraan masuk**: pilih truk Hauling dari bagian 2, **Tambah barang** satu sparepart yang ada stoknya, **Tambah jasa** satu jasa dan pilih mekaniknya. **Simpan**. | Work order baru di **Papan Mekanik**. | ☐ | |
| 2 | **Papan Mekanik** → **Tugaskan mekanik**. | Mekanik tampil sedang kerja. | ☐ | |
| 3 | Buka work order itu → **Selesai**. | Stok sparepart di **Barang & Stok** berkurang. | ☐ | |
| 4 | Masuk sebagai **Kepala Hauling** (Kepala Bengkel tidak membuka Hauling) → **Biaya Lain**. | Ada "Tagihan bengkel" untuk truk itu, sejumlah work order. | ☐ | |
| 5 | **Pembelian** → **Catat pembelian** satu sparepart, **Pembayaran** Kredit, isi **Jatuh tempo**. **Simpan**. | Stok bertambah; pembelian muncul di **Hutang**. | ☐ | |
| 6 | **Stok Opname** → **Opname baru**, ubah satu angka, simpan. | Stok barang itu jadi angka hasil hitung. | ☐ | |

## 5. Kepala Kantin

| No | Langkah | Yang harus terlihat | OK | Catatan |
|---|---|---|---|---|
| 1 | **Barang & Stok** → COCA COLA → **Ubah**: Satuan beli `dus`, Isi per dus `24`. **Simpan**. Lalu **Pembelian** → **Catat pembelian** 1 dus COCA COLA. | Stok COCA COLA bertambah 24 pcs. | ☐ | |
| 2 | **Penjualan**: buka satu nota tunai → **Batalkan** → **Ya**. | Nota hilang dari daftar (tidak bisa dikembalikan), stok barangnya kembali. | ☐ | |
| 3 | **Laba Rugi**. | Penjualan dan HPP periode ini tampil. | ☐ | |

## 6. Akuntan Grup

| No | Langkah | Yang harus terlihat | OK | Catatan |
|---|---|---|---|---|
| 1 | Bengkel → **Piutang** → **Catat bayar** untuk satu tagihan. | Sisa piutang berkurang. | ☐ | |
| 2 | Bengkel → **Hutang** → **Catat bayar** untuk pembelian dari Kepala Bengkel langkah 5. | Hutang berkurang atau lunas. | ☐ | |
| 3 | Coba **Buat surat tugas** di Hauling. | Tidak bisa: Akuntan hanya keuangan. | ☐ | |

## 7. Pemilik

| No | Langkah | Yang harus terlihat | OK | Catatan |
|---|---|---|---|---|
| 1 | **Semua** → **Ringkasan**. | Angka tiga perusahaan; kartu bisa diklik ke rinciannya. | ☐ | |
| 2 | **Laba Rugi**. | Laba tiap perusahaan dan gabungan. | ☐ | |
| 3 | Menu akun → **Pengguna & peran**: tambah satu pengguna Kasir. | Pengguna baru muncul dengan perannya. | ☐ | |

## Setelah selesai

Kirim tabel yang sudah diisi (foto atau file) beserta tangkapan layar. Yang ditandai tidak OK atau membingungkan
diperbaiki sebelum go-live. Di production nanti setiap orang masuk dengan email dan kata sandinya sendiri, dan
tidak ada **Masuk sebagai**.
