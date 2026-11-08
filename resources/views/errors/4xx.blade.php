{{-- Every error page outside the app's own (pages/error.tsx), in Bahasa. Each errors/<code>.blade.php includes it: the framework's own view for a code would win over 4xx/5xx. --}}
@php
    $status = $exception->getStatusCode();
    [$title, $hint] = match ($status) {
        404 => ['Halaman tidak ditemukan', 'Alamatnya mungkin salah ketik, atau datanya sudah dihapus.'],
        403 => ['Tidak ada akses', 'Minta pemilik atau kepala perusahaan mengubah peran Anda bila halaman ini perlu Anda buka.'],
        419 => ['Sesi sudah berakhir', 'Muat ulang halaman, lalu coba lagi.'],
        429 => ['Terlalu banyak permintaan', 'Tunggu sebentar, lalu coba lagi.'],
        503 => ['Sedang dalam perbaikan', 'Coba lagi beberapa menit lagi.'],
        default => $status >= 500 ? ['Terjadi kesalahan di server', 'Coba lagi. Bila terus terjadi, beri tahu admin beserta jamnya.'] : ['Permintaan tidak bisa diproses', 'Periksa alamatnya, lalu coba lagi.'],
    };
@endphp
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $title }} · {{ config('app.name') }}</title>
    <style>
        body { margin: 0; min-height: 100vh; display: grid; place-items: center; font-family: ui-sans-serif, system-ui, sans-serif; background: #fafafa; color: #18181b; }
        main { max-width: 28rem; padding: 2rem 1.5rem; }
        p.code { margin: 0; font-size: .875rem; color: #71717a; }
        h1 { margin: .25rem 0 .5rem; font-size: 1.5rem; }
        p { line-height: 1.5; color: #52525b; }
        a { display: inline-block; margin-top: 1rem; padding: .5rem 1rem; border-radius: .5rem; background: #18181b; color: #fff; text-decoration: none; font-size: .875rem; }
        @media (prefers-color-scheme: dark) { body { background: #09090b; color: #fafafa; } p { color: #a1a1aa; } a { background: #fafafa; color: #09090b; } }
    </style>
</head>
<body>
<main>
    <p class="code">Kode {{ $status }}</p>
    <h1>{{ $title }}</h1>
    <p>{{ $hint }}</p>
    <a href="{{ url('/') }}">Kembali ke dasbor</a>
</main>
</body>
</html>
