<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\User;
use App\Support\Access;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

/** Pengguna & peran: the owner adds users and gives each a group role or a role per company. */
class UserController extends Controller
{
    public function index(Request $request)
    {
        abort_unless($request->user()->is_owner, 403, 'Hanya pemilik yang mengatur pengguna.');
        $companies = Company::orderBy('id')->get();

        return Inertia::render('users/index', [
            'users' => User::with('companies')->orderByDesc('is_active')->orderByDesc('is_owner')->orderByDesc('is_accountant')->orderBy('name')->get()
                ->map(fn (User $u) => $u->only('id', 'name', 'email') + ['active' => $u->is_active,
                    'group' => $u->is_owner ? 'owner' : ($u->is_accountant ? 'accountant' : ''),
                    'roles' => $companies->mapWithKeys(fn ($c) => [$c->code => $u->companies->firstWhere('id', $c->id)?->pivot->role ?? ''])->all(),
                ]),
            'companies' => $companies->map->only('code', 'name', 'short'),
            'roles' => collect(Access::ROLES)->map(fn ($label, $value) => compact('value', 'label'))->values(),
        ]);
    }

    public function save(Request $request, ?User $user = null)
    {
        abort_unless($request->user()->is_owner, 403, 'Hanya pemilik yang mengatur pengguna.');
        $companies = Company::pluck('id', 'code');
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'email' => ['required', 'email', Rule::unique('users')->ignore($user?->id)],
            'password' => [$user ? 'nullable' : 'required', 'string', 'min:8'],
            'group' => ['nullable', Rule::in(['owner', 'accountant'])],
            'active' => ['boolean'],
            'roles' => ['array'],
            'roles.*' => ['nullable', Rule::in(Access::COMPANY_ROLES)],
        ], [], ['name' => 'nama', 'password' => 'kata sandi', 'group' => 'peran grup']);
        abort_if($user?->is($request->user()) && ($data['group'] ?? null) !== 'owner', 409, 'Anda tidak bisa mencabut peran pemilik Anda sendiri.');
        abort_if($user?->is($request->user()) && ! ($data['active'] ?? true), 409, 'Anda tidak bisa menonaktifkan akun Anda sendiri.');
        $companyRoles = collect($data['roles'] ?? [])->filter()->only($companies->keys());
        if (! ($data['group'] ?? null) && $companyRoles->isEmpty()) {
            throw ValidationException::withMessages(['group' => 'Beri peran grup atau peran di minimal satu perusahaan.']);
        }

        DB::transaction(function () use ($data, $companyRoles, $companies, &$user) {
            $fields = ['name' => $data['name'], 'email' => $data['email'], 'is_owner' => ($data['group'] ?? null) === 'owner', 'is_accountant' => ($data['group'] ?? null) === 'accountant', 'is_active' => $data['active'] ?? $user?->is_active ?? true]
                + (filled($data['password'] ?? null) ? ['password' => $data['password']] : []);
            $user ? $user->update($fields) : $user = User::create($fields);
            // a group role covers every company, so it carries no per-company rows
            $user->companies()->sync($data['group'] ?? null ? [] : $companyRoles->mapWithKeys(fn ($role, $code) => [$companies[$code] => ['role' => $role]])->all());
        });

        return back()->with('success', "Pengguna {$data['name']} tersimpan.");
    }
}
