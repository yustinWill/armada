<?php

// Indonesian validation messages for the app's own pages; a rule missing here falls back to English (lang/en).
return [
    'accepted' => ':Attribute harus disetujui.',
    'after_or_equal' => ':Attribute harus sama dengan atau sesudah :date.',
    'array' => ':Attribute harus berupa daftar.',
    'before_or_equal' => ':Attribute harus sama dengan atau sebelum :date.',
    'boolean' => ':Attribute harus ya atau tidak.',
    'confirmed' => 'Konfirmasi :attribute tidak cocok.',
    'date' => ':Attribute bukan tanggal yang valid.',
    'decimal' => ':Attribute harus angka dengan :decimal desimal.',
    'distinct' => ':Attribute ada yang ganda.',
    'email' => ':Attribute harus alamat email yang valid.',
    'exists' => ':Attribute yang dipilih tidak valid.',
    'gt' => ['numeric' => ':Attribute harus lebih dari :value.'],
    'gte' => ['numeric' => ':Attribute minimal :value.'],
    'in' => ':Attribute yang dipilih tidak valid.',
    'integer' => ':Attribute harus bilangan bulat.',
    'max' => [
        'array' => ':Attribute paling banyak :max item.',
        'numeric' => ':Attribute paling besar :max.',
        'string' => ':Attribute paling panjang :max karakter.',
    ],
    'min' => [
        'array' => ':Attribute paling sedikit :min item.',
        'numeric' => ':Attribute paling kecil :min.',
        'string' => ':Attribute paling pendek :min karakter.',
    ],
    'numeric' => ':Attribute harus berupa angka.',
    'required' => ':Attribute wajib diisi.',
    'required_if' => ':Attribute wajib diisi bila :other :value.',
    'required_with' => ':Attribute wajib diisi bila :values diisi.',
    'string' => ':Attribute harus berupa teks.',
    'unique' => ':Attribute sudah dipakai.',
    'attributes' => [],
];
