<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class LoginController extends Controller
{
    public function show()
    {
        return Inertia::render('auth/login');
    }

    public function store(Request $request)
    {
        $data = $request->validate(['email' => ['required', 'email'], 'password' => ['required'], 'remember' => ['boolean']]);
        $key = 'login:'.strtolower($data['email']).'|'.$request->ip();
        if (RateLimiter::tooManyAttempts($key, 5)) {
            throw ValidationException::withMessages(['email' => 'Terlalu banyak percobaan. Coba lagi dalam '.RateLimiter::availableIn($key).' detik.']);
        }
        if (! Auth::attempt(['email' => $data['email'], 'password' => $data['password']], $data['remember'] ?? false)) {
            RateLimiter::hit($key);
            throw ValidationException::withMessages(['email' => 'Email atau kata sandi salah.']);
        }
        if (! Auth::user()->is_active) {
            Auth::logout();
            throw ValidationException::withMessages(['email' => 'Akun ini nonaktif. Hubungi Pemilik.']);
        }
        RateLimiter::clear($key);
        $request->session()->regenerate();

        return redirect()->intended(route('home'));
    }

    /** config('app.dev_login'): the account menu's user toggle. */
    public function switch(Request $request, User $user)
    {
        abort_unless(config('app.dev_login'), 404);
        Auth::login($user);
        $request->session()->regenerate();

        return redirect()->route('home');
    }

    /** The account menu's Ganti kata sandi: anyone changes their own, the owner still sets everyone's at /pengguna. */
    public function password(Request $request)
    {
        $data = $request->validate([
            'current_password' => ['required', 'current_password'],
            'password' => ['required', 'string', 'min:8', 'confirmed', 'different:current_password'],
        ], ['current_password.current_password' => 'Kata sandi sekarang salah.', 'password.different' => 'Kata sandi baru harus beda dari yang sekarang.'],
            ['current_password' => 'kata sandi sekarang', 'password' => 'kata sandi baru']);
        $request->user()->update(['password' => $data['password']]);

        return back()->with('success', 'Kata sandi diganti. Perangkat lain yang masuk dengan akun ini sudah dikeluarkan.');
    }

    public function destroy(Request $request)
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('login');
    }
}
