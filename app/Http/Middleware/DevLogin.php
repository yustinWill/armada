<?php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

/** config('app.dev_login'): a guest is signed in as the owner, so no page asks for a password while we build. */
class DevLogin
{
    public function handle(Request $request, Closure $next)
    {
        if (config('app.dev_login') && Auth::guest() && $owner = User::where('is_owner', true)->orderBy('id')->first()) {
            Auth::login($owner);
            $request->session()->regenerate();
        }

        return $next($request);
    }
}
