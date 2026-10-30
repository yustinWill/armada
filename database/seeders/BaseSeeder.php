<?php

namespace Database\Seeders;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Item;
use App\Models\Purchase;
use App\Models\User;
use App\Services\Numbers;
use App\Services\Stock;
use Illuminate\Database\Seeder;

/**
 * Companies, logins, periods, contacts, items with opening stock, and purchases, from the anonymized
 * Lark sample (sample.json = the static mock's data.js). Perspective seeders run after this one.
 */
class BaseSeeder extends Seeder
{
    /** Prototype logins, one per role (App\Support\Access); every password is "password". [email, name, company, role] */
    public const LOGINS = [
        ['owner@armada.test', 'Pemilik', null, 'owner'],
        ['akuntan@armada.test', 'Akuntan Grup', null, 'accountant'],
        ['hauling@armada.test', 'Kepala Hauling', Company::HAULING, 'kepala'],
        ['bengkel@armada.test', 'Kepala Bengkel', Company::WORKSHOP, 'kepala'],
        ['kantin@armada.test', 'Kepala Kantin', Company::KANTIN, 'kepala'],
        ['admin.hauling@armada.test', 'Admin Hauling', Company::HAULING, 'admin'],
        ['kasir@armada.test', 'Kasir Kantin', Company::KANTIN, 'kasir'],
    ];

    public const OPENING_DATE = '2026-09-12';

    public static function sample(): array
    {
        return json_decode(file_get_contents(__DIR__.'/sample.json'), true);
    }

    /** ["a,b(x),c", [[1,2,3]]] -> [['a'=>1,'b'=>2,'c'=>3]], like the mock's Mock.rows(). */
    public static function rows(string $cols, array $rows): array
    {
        $keys = array_map(fn ($c) => preg_match('/[A-Za-z]+/', $c, $m) ? $m[0] : $c, explode(',', $cols));

        return array_map(fn ($r) => array_combine(array_slice($keys, 0, count($r)), array_slice($r, 0, count($keys))), $rows);
    }

    public function run(): void
    {
        $D = self::sample();

        $companies = collect($D['companies'])->mapWithKeys(fn ($c) => [
            $c['id'] => Company::create(['code' => $c['id'], 'name' => $c['name'], 'short' => $c['short']]),
        ]);

        foreach (self::LOGINS as [$email, $name, $company, $role]) {
            $user = User::create(['email' => $email, 'name' => $name, 'password' => 'password', 'is_owner' => $role === 'owner', 'is_accountant' => $role === 'accountant']);
            $company && $user->companies()->attach($companies[$company], ['role' => $role]);
        }

        foreach ($companies as $company) {
            foreach ($D['periods'] as $p) {
                $company->periods()->create([
                    'code' => $p['id'], 'name' => explode(' · ', $p['label'])[0], 'starts_on' => $p['from'], 'ends_on' => $p['to'],
                ]);
            }
        }

        $this->contacts($D);
        $this->items($companies[Company::WORKSHOP], $D['workshop']['itemCols'], $D['workshop']['items'], fn ($code) => str_starts_with($code, 'SV-') ? 'service' : 'part');
        $this->items($companies[Company::KANTIN], $D['kantin']['itemCols'], $D['kantin']['items'], fn () => 'goods');
        $this->purchases($companies[Company::WORKSHOP], $D['workshop']['purchaseCols'], $D['workshop']['purchases']);
        $this->purchases($companies[Company::KANTIN], $D['kantin']['purchaseCols'], $D['kantin']['purchases']);
    }

    private function contacts(array $D): void
    {
        $add = fn (string $code, string $name, array $roles, ?string $note = null) => Contact::updateOrCreate(
            ['code' => $code],
            ['name' => $name, 'note' => $note] + collect($roles)->mapWithKeys(fn ($r) => ["is_{$r}" => true])->all(),
        );

        foreach ($D['people'] as $code => $name) {
            $add($code, $name, [match ($code[0]) {
                'D' => 'driver', 'M' => 'mechanic', default => 'staff'
            }]);
        }
        foreach ($D['hauling']['customers'] as [$code, $name]) {
            $add($code, $name, ['customer']);
        }
        foreach ($D['workshop']['suppliers'] as [$code, $name, $type]) {
            $add($code, $name, ['supplier'], $type === 'WSB' ? 'Pemasok WSB' : null);
        }
        foreach ($D['kantin']['suppliers'] as [$code, $name]) {
            $add($code, $name, ['supplier']);
        }
        foreach (collect($D['hauling']['trucks'])->pluck(2)->filter()->unique()->values() as $i => $partner) {
            $add('MTR-'.chr(65 + $i), $partner, ['partner']);
        }
    }

    private function items(Company $company, string $cols, array $rows, \Closure $kind): void
    {
        foreach (self::rows($cols, $rows) as $r) {
            $item = Item::create([
                'company_id' => $company->id, 'code' => $r['code'], 'name' => $r['name'], 'kind' => $kind($r['code']),
                'buy_price' => $r['buy'], 'sell_price' => $r['sell'], 'min_stock' => $r['minStock'],
            ]);
            Stock::post($item, self::OPENING_DATE, (float) $r['openingStock'], (float) $r['buy'], 'opening', null, 'Saldo awal dari sheet');
        }
    }

    private function purchases(Company $company, string $cols, array $rows): void
    {
        $items = Item::where('company_id', $company->id)->pluck('id', 'code');
        $suppliers = Contact::pluck('id', 'code');

        foreach (collect(self::rows($cols, $rows))->groupBy('invoice') as $invoice => $lines) {
            $first = $lines->first();
            $purchase = Purchase::create([
                'company_id' => $company->id,
                'number' => Numbers::next(Purchase::class, $company->id, 'PB', $first['date']),
                'supplier_invoice' => $invoice,
                'date' => $first['date'],
                'contact_id' => $suppliers[$first['supplier']],
                'payment' => $first['pay'] === 'c' ? 'cash' : 'credit',
                'due_on' => $first['due'] ?? null,
            ]);
            foreach ($lines as $l) {
                $purchase->lines()->create(['item_id' => $items[$l['itemCode']], 'qty' => $l['qty'], 'price' => $l['buy']]);
            }
            $purchase->post();
        }
    }
}
