<?php

namespace App\Http\Controllers\Shared;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Contact;
use App\Support\TableQuery;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/** One contact list for every company (not scoped); a contact holds several roles (Contact::ROLES as is_* flags). */
class ContactController extends Controller
{
    public function index(Request $request)
    {
        $role = array_key_exists((string) $request->query('role'), Contact::ROLES) ? $request->query('role') : null;
        $status = in_array($request->query('status'), ['active', 'inactive', 'all'], true) ? $request->query('status') : 'active';
        $query = Contact::query()->when($role, fn ($q) => $q->role($role))->when($status !== 'all', fn ($q) => $q->where('active', $status === 'active'));

        return Inertia::render('shared/contacts/index', [
            'contacts' => TableQuery::paginate($query, $request, ['code', 'name', 'phone'], ['code', 'name'], 'code', 'asc')
                ->through(fn (Contact $c) => ['id' => $c->id, 'code' => $c->code, 'name' => $c->name, 'phone' => $c->phone, 'note' => $c->note, 'roles' => self::roles($c), 'active' => $c->active]),
            'filters' => ['role' => $role, 'status' => $status, 'q' => $request->query('q', ''), 'sort' => $request->query('sort'), 'dir' => $request->query('dir')],
            'inactive' => Contact::where('active', false)->count(),
            'roles' => Contact::ROLES,
        ]);
    }

    /** @return string[] the role keys the contact holds */
    private static function roles(Contact $c): array
    {
        return array_keys(array_filter(Contact::ROLES, fn ($l, $r) => $c->{"is_{$r}"}, ARRAY_FILTER_USE_BOTH));
    }

    private function validated(Request $request, ?Contact $contact = null): array
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'max:20', Rule::unique('contacts', 'code')->ignore($contact)],
            'name' => ['required', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:30'],
            'note' => ['nullable', 'string', 'max:255'],
            'roles' => ['required', 'array', 'min:1'],
            'roles.*' => [Rule::in(array_keys(Contact::ROLES))],
            'active' => ['boolean'],
        ], [], ['code' => 'kode', 'name' => 'nama', 'phone' => 'telepon', 'note' => 'catatan', 'roles' => 'peran', 'active' => 'aktif']);

        return collect($data)->except('roles')->all()
            + collect(Contact::ROLES)->mapWithKeys(fn ($l, $r) => ["is_{$r}" => in_array($r, $data['roles'], true)])->all();
    }

    public function store(Request $request)
    {
        $contact = Contact::create($this->validated($request));

        return back()->with('success', "Kontak {$contact->label} ditambahkan.");
    }

    public function update(Request $request, Company $company, Contact $contact)
    {
        $contact->update($this->validated($request, $contact));

        return back()->with('success', "Kontak {$contact->label} disimpan.");
    }

    public function destroy(Company $company, Contact $contact)
    {
        try {
            $contact->delete();
        } catch (QueryException) { // still on a trip, work order, sale, purchase or potong
            return back()->with('error', "{$contact->label} sudah dipakai di transaksi, jadi tidak bisa dihapus.");
        }

        return back()->with('success', "Kontak {$contact->label} dihapus.");
    }
}
