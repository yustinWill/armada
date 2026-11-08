<?php

namespace App\Services;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Hauling\Truck;
use App\Models\ImportRef;
use App\Models\Kantin\Sale;
use App\Models\Purchase;
use App\Models\Shared\Employee;
use App\Models\Workshop\Vehicle;
use App\Models\Workshop\WorkOrder;
use App\Support\BusinessTime;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Open balances from Lark, once at go-live (user, 2026-11-04): Piutang, Hutang and the staff's base pay. An invoice is open
 * when the newest base's Piutang costumer / Hutang Supplier lists it and its payments leave something to pay; Lark carries
 * unpaid invoices forward without their lines, so those are read from the base before.
 *
 * Each becomes one document with source 'lark', no lines and its total = what is left, so Piutang and Hutang take the
 * payments from there; no stock moves, and a job on a fleet truck adds no truck expense (Hauling still equals Lark).
 * An invoice line bills the price typed on it, else Master Harga Barang. Lark's own Total Penjualan uses only the master, so
 * it drops every typed service price; the Total Tagihan stored on Piutang costumer agrees with the typed price (TA-26182).
 */
class LarkOpening
{
    /** The vehicle of a Bengkel invoice whose plate Lark doesn't know; a new work order for it is refused (no such truck). */
    public const NO_PLATE = 'TANPA PLAT';

    public const OWN = 'WSTA'; // Master Mobil's owner of the Hauling fleet

    public const CREDIT_DAYS = 30;

    private const MECHANICS = ['MK', 'KM', 'HM', 'EL']; // Master Karyawan's code prefixes: mekanik, kepala mekanik, helper, elektrik

    private const SOURCE = 'lark';

    /** Spaces and dashes never tell two codes apart: "SEM-169" = "SEM 169". */
    public static function key(?string $code): string
    {
        return preg_replace('/[\s-]+/', '', strtoupper((string) $code));
    }

    private static function price(array $tables): Collection
    {
        return collect($tables['Master Harga Barang']['rows'])->filter(fn ($r) => $r['Kode Barang'])->mapWithKeys(fn ($r) => [ItemImport::key($r['Kode Barang']) => (float) $r['Harga Jual']]);
    }

    /** One entry per invoice × vehicle of a sales table: the billed amount and Lark's own. */
    private static function sales(array $tables): Collection
    {
        $prices = self::price($tables);
        $master = fn ($l) => $prices[ItemImport::key((string) $l['Kode Barang'])] ?? 0;

        return collect($tables['Perhitungan Sales']['rows'])->filter(fn ($r) => $r['SALES INVOICE'])->groupBy('SALES INVOICE')->map(fn (Collection $lines) => [
            'date' => $lines->pluck('Tanggal')->filter()->min() ?? $lines->pluck('Tanggal Keluar')->filter()->min() ?? $lines->pluck('Tanggal Masuk')->filter()->min(),
            'due' => $lines->pluck('Tanggal Jatuh Tempo')->filter()->min(),
            'customer' => $lines->pluck('Kode Costumer')->filter()->first(),
            'filled' => $lines->contains(fn ($l) => $l['Kode Barang'] || $l['Harga Service']),
            'lark' => $lines->sum(fn ($l) => (float) $l['QTY'] * $master($l)),
            'parts' => $lines->groupBy(fn ($l) => (string) ($l['Kode Mobil'] ?? ''))->map(fn (Collection $g) => $g->sum(fn ($l) => (float) $l['QTY'] * ((float) $l['Harga Service'] ?: $master($l))))->all(),
        ]);
    }

    private static function purchases(array $tables): Collection
    {
        return collect($tables['Purchase']['rows'])->filter(fn ($r) => $r['NO INVOICE'])->groupBy('NO INVOICE')->map(fn (Collection $lines) => [
            'date' => $lines->pluck('Tanggal Pembelian')->filter()->min(), 'due' => $lines->pluck('Tanggal Jatuh Tempo')->filter()->min(),
            'supplier' => $lines->pluck('Kode Supplier')->filter()->first(), 'credit' => $lines->contains(fn ($l) => strtolower((string) $l['Jenis Pembayaran']) === 'hutang'),
            'total' => $lines->sum(fn ($l) => (float) $l['QTY'] * (float) $l['Harga Beli']),
        ]);
    }

    /** What Lark's Total Perhitungan shows, to set beside the base; and what this import bills for the same lines. */
    public static function salesTotals(array $base): array
    {
        $sales = self::sales($base['tables']);

        return ['lark' => $sales->sum('lark'), 'billed' => $sales->sum(fn ($s) => array_sum($s['parts'])), 'purchases' => self::purchases($base['tables'])->sum('total')];
    }

    /** @return array{0: list<array>, 1: list<array>, 2: list<array>} a company's open receivables, open payables and the problems found */
    public static function open(array $latest, ?array $before): array
    {
        $sales = self::sales($latest['tables'])->union($before ? self::sales($before['tables']) : []);
        $bought = self::purchases($latest['tables'])->union($before ? self::purchases($before['tables']) : []);
        $paid = function (string $table, string $field) use ($latest, $before) {
            return collect([...$latest['tables'][$table]['rows'], ...($before['tables'][$table]['rows'] ?? [])])->filter(fn ($r) => $r[$field] ?? null)
                ->unique('id')->groupBy($field)->map(fn (Collection $g) => (float) $g->sum('Nominal Bayar'));
        };
        $received = $paid('Pembayaran Piutang', 'Sales Invoice');
        $spent = $paid('pembayaran Hutang', 'NO INVOICE');
        $problems = [];

        $receivables = collect($latest['tables']['Piutang costumer']['rows'])->filter(fn ($r) => $r['SALES INVOICE'])->flatMap(function ($r) use ($sales, $received, &$problems) {
            $no = $r['SALES INVOICE'];
            $s = $sales[$no] ?? null;
            if (! $s) {
                $problems[] = ['Piutang', $no, 'error', 'tidak ada baris penjualannya di kedua base.'];

                return [];
            }
            $total = array_sum($s['parts']);
            $left = round($total - ($received[$no] ?? 0), 2);
            if ($total <= 0 && $s['filled']) {
                $problems[] = ['Piutang', $no, 'cek', 'ada barisnya, tapi tanpa harga atau qty: nilainya Rp 0, jadi tidak dimuat.'];
            }
            if ($left <= 0) {
                return [];
            }
            if (! ($s['date'] ?? $r['Tanggal Sales'] ?? null)) {
                $problems[] = ['Piutang', $no, 'error', 'tidak ada tanggalnya.'];

                return [];
            }
            $share = $left / max($total, 0.01); // a part-paid invoice over two vehicles: each keeps its share of what is left
            $split = count($s['parts']) > 1;

            return collect(array_keys($s['parts']))->values()->map(fn ($vehicle, $i) => [
                'record' => $split ? "{$no}/".($i + 1) : $no, 'invoice' => $no, 'vehicle' => $vehicle === '' ? null : $vehicle, 'customer' => $s['customer'],
                'date' => $s['date'] ?? $r['Tanggal Sales'], 'due' => $s['due'], 'left' => round($s['parts'][$vehicle] * $share, 2),
            ])->filter(fn ($row) => $row['left'] > 0)->all();
        })->values()->all();

        $lastBuy = $bought->pluck('date')->filter()->max();
        $listed = collect($latest['tables']['Hutang Supplier']['rows'])->pluck('NO INVOICE')->filter()->all();
        $payables = collect($latest['tables']['Hutang Supplier']['rows'])->filter(fn ($r) => $r['NO INVOICE'])->map(function ($r) use ($bought, $spent, $lastBuy, &$problems) {
            $no = $r['NO INVOICE'];
            $p = $bought[$no] ?? null;
            if (! $p || ! $p['supplier']) {
                $problems[] = ['Hutang', $no, 'error', 'tidak ada baris pembeliannya (pemasok) di kedua base.'];

                return null;
            }
            $left = round($p['total'] - ($spent[$no] ?? 0), 2);
            if (! $p['date'] && $left > 0) { // the amount owed is certain; the date only sets its age
                $problems[] = ['Hutang', $no, 'cek', "tanpa Tanggal Pembelian di Lark: dicatat tanggal pembelian terakhir, {$lastBuy}."];
            }

            return ['record' => $no, 'supplier' => $p['supplier'], 'date' => $p['date'] ?? $lastBuy, 'due' => $p['due'], 'left' => $left];
        })->filter(fn ($r) => $r && $r['left'] > 0)->values()->all();

        foreach (self::purchases($latest['tables'])->filter(fn ($p, $no) => $p['credit'] && ! in_array((string) $no, $listed, true)) as $no => $p) {
            $problems[] = ['Hutang', $no, 'cek', "{$p['supplier']} Rp ".number_format($p['total'], 0, ',', '.').': pembelian Hutang yang tak ada di Hutang Supplier, jadi tidak dimuat.'];
        }

        return [$receivables, $payables, $problems];
    }

    /** Who owes each Bengkel row, from Master Mobil: the fleet (owner WSTA, or not listed but a Hauling truck) owes as Armada Hauling. */
    public static function billing(array $receivables, array $tables, Collection $trucks): array
    {
        $owners = collect($tables['Master Mobil']['rows'])->filter(fn ($r) => $r['Kode Mobil'])->keyBy(fn ($r) => self::key($r['Kode Mobil']));
        $names = collect($tables['Master Costumer']['rows'])->filter(fn ($r) => $r['Nama Costumer'])->keyBy(fn ($r) => self::key($r['Nama Costumer']));
        $rows = [];
        $problems = [];
        foreach ($receivables as $r) {
            $key = self::key($r['vehicle']);
            $owner = $owners[$key]['Nama Costumer'] ?? null;
            $truck = $trucks[$key] ?? null;
            if (! $r['vehicle'] || (! $owner && ! $truck)) {
                // user, 2026-11-08: billed to Armada Hauling under one placeholder vehicle, not left out
                $problems[] = ['Piutang', $r['record'], 'cek', ($r['vehicle'] ? "Kendaraan {$r['vehicle']} tidak ada di Master Mobil maupun truk Hauling" : 'Kendaraannya kosong')
                    .': ditagih ke Armada Hauling atas kendaraan '.self::NO_PLATE.', Rp '.number_format($r['left'], 0, ',', '.').'.'];
                $rows[] = $r + ['code' => self::NO_PLATE, 'internal' => true, 'owner' => null, 'owner_code' => null, 'owner_phone' => null];

                continue;
            }
            $own = ! $owner || self::key($owner) === self::OWN;
            if (! $own && $truck) {
                $problems[$key] = ['Piutang', $r['vehicle'], 'cek', "Truk Hauling, tapi Master Mobil menagih {$owner}; piutangnya atas nama {$owner}."];
            }
            if ($own && ! $truck) {
                $problems[$key] = ['Piutang', $r['vehicle'], 'cek', 'Kendaraan WSTA, tapi tidak ada di truk Hauling: WO baru untuknya akan ditolak sampai truknya ada.'];
            }
            $rows[] = $r + [
                'code' => $truck ?? Vehicle::plate($r['vehicle']), 'internal' => $truck || $own, 'owner' => $own ? null : $owner,
                'owner_code' => $own ? null : ($names[self::key($owner)]['Kode Costumer'] ?? 'CS-'.substr(self::key($owner), 0, 8)),
                'owner_phone' => $own ? null : ($owners[$key]['No HP'] ?? null),
            ];
        }

        return [$rows, array_values($problems)];
    }

    /** @return array{0: list<array{code: string, name: string, pay: float, company: string}>, 1: list<array>} the sheet's staff and what is wrong with it */
    public static function staff(array $sheet): array
    {
        $problems = [];
        $rows = [];
        foreach ($sheet as $i => $r) {
            $code = trim((string) ($r['Kode'] ?? ''));
            $company = strtoupper(trim((string) ($r['Perusahaan'] ?? '')));
            if (! in_array($company, [Company::HAULING, Company::WORKSHOP, Company::KANTIN], true)) {
                $problems[] = ['Gaji', $code ?: 'baris '.($i + 2), 'error', 'Isi Perusahaan: HL, WS atau KT.'];
            }
            if (isset($rows[$code])) {
                $problems[] = ['Gaji', $code, 'error', 'Satu orang dua baris: satu gaji hanya di satu perusahaan.'];
            }
            $rows[$code] = ['code' => $code, 'name' => trim((string) ($r['Nama'] ?? '')), 'pay' => (float) str_replace(['.', ','], ['', '.'], (string) ($r['Gaji pokok'] ?? 0)), 'company' => $company];
        }

        return [array_values($rows), $problems];
    }

    private static function contact(string $code, ?string $name, ?string $phone, string $role): Contact
    {
        $contact = Contact::firstOrCreate(['code' => $code], ['name' => $name ?: $code, 'phone' => $phone]);
        $contact->update(["is_{$role}" => true]);

        return $contact;
    }

    private static function due(array $row): string
    {
        return $row['due'] ?? Carbon::parse($row['date'])->addDays(self::CREDIT_DAYS)->toDateString();
    }

    private static function owner(array $r): ?Contact
    {
        return $r['owner'] ? self::contact($r['owner_code'], $r['owner'], $r['owner_phone'], 'customer') : null;
    }

    private static function vehicle(Company $company, array $r, ?Contact $owner): Vehicle
    {
        return Vehicle::firstOrCreate(['company_id' => $company->id, 'code' => $r['code']], ['type' => $r['internal'] ? 'internal' : 'external', 'contact_id' => $r['internal'] ? null : $owner?->id]);
    }

    /** Every supplier, person, customer and vehicle of a base, open balance or not: day-one work picks from these. Returns how many are new. */
    private static function masters(Company $company, array $tables): int
    {
        $rows = fn (string $table, string $code) => collect($tables[$table]['rows'])->filter(fn ($r) => filled($r[$code]));
        $made = $rows('Master Supplier', 'Kode Supplier')->map(fn ($r) => self::contact($r['Kode Supplier'], $r['Nama Supplier'], $r['No HP'], 'supplier'));
        $people = $rows('Master Karyawan', 'Kode Karyawan');
        foreach ($people as $r) {
            $prefix = strtok($r['Kode Karyawan'], '-');
            $made[] = $person = self::contact($r['Kode Karyawan'], $r['Nama Karyawan'], $r['No HP'], $prefix === 'D' ? 'driver' : 'staff');
            in_array($prefix, self::MECHANICS) && $person->update(['is_mechanic' => true]);
        }
        if ($company->code === Company::WORKSHOP) {
            $codes = $people->pluck('Kode Karyawan', 'Nama Karyawan');
            foreach (collect($tables['Perhitungan Sales']['rows'])->flatMap(fn ($r) => (array) ($r['Kode Mekanik'] ?? []))->unique() as $m) { // whoever Lark's jobs name, whatever the code says: WR-RDH did the most in October
                $made[] = self::contact($codes[$m] ?? $m, $m, null, 'mechanic');
            }
            foreach ($rows('Master Costumer', 'Kode Costumer')->reject(fn ($r) => self::key($r['Nama Costumer']) === self::OWN) as $r) {
                $made[] = self::contact($r['Kode Costumer'], $r['Nama Costumer'], $r['No HP'], 'customer');
            }
            $trucks = self::trucks();
            $plates = $rows('Master Mobil', 'Kode Mobil')->pluck('Kode Mobil')->concat($trucks->values())->map(fn ($c) => ['vehicle' => $c, 'record' => $c, 'left' => 0]);
            foreach (self::billing($plates->all(), $tables, $trucks)[0] as $r) {
                $made[] = self::vehicle($company, $r, self::owner($r));
            }
        }

        return collect($made)->where('wasRecentlyCreated', true)->count();
    }

    /** Save a company's rows; a row already loaded is left alone, since its payments are armada's from then on. */
    public static function apply(Company $company, array $receivables, array $payables, array $tables): array
    {
        return DB::transaction(function () use ($company, $receivables, $payables, $tables) {
            $base = "opening-{$company->code}";
            $n = ['masters' => self::masters($company, $tables), 'receivables' => 0, 'payables' => 0];
            $suppliers = collect($tables['Master Supplier']['rows'])->keyBy('Kode Supplier');
            $people = collect($tables['Master Costumer']['rows'])->keyBy('Kode Costumer');

            foreach ($receivables as $r) {
                if (ImportRef::has(self::SOURCE, $base, 'Piutang', $r['record'])) {
                    continue;
                }
                if ($company->code === Company::WORKSHOP) {
                    $owner = self::owner($r);
                    $vehicle = self::vehicle($company, $r, $owner);
                    $at = BusinessTime::at("{$r['date']} 12:00");
                    $doc = WorkOrder::create([
                        'company_id' => $company->id, 'number' => $r['record'], 'vehicle_id' => $vehicle->id, 'contact_id' => $owner?->id, 'in_at' => $at, 'out_at' => $at,
                        'complaint' => "Saldo awal Lark · faktur {$r['invoice']}", 'payment' => 'credit', 'due_on' => self::due($r), 'total' => $r['left'], 'source' => self::SOURCE,
                    ]);
                } else {
                    $doc = Sale::create([
                        'company_id' => $company->id, 'number' => "LARK-{$r['record']}", 'date' => $r['date'], 'payment' => 'credit', 'total' => $r['left'], 'source' => self::SOURCE,
                        'contact_id' => $r['customer'] ? self::contact($r['customer'], $people[$r['customer']]['Nama Costumer'] ?? null, $people[$r['customer']]['No HP'] ?? null, 'customer')->id : null,
                    ]);
                }
                ImportRef::remember(self::SOURCE, $base, 'Piutang', $r['record'], $doc);
                $n['receivables']++;
            }

            foreach ($payables as $r) {
                if (ImportRef::has(self::SOURCE, $base, 'Hutang', $r['record'])) {
                    continue;
                }
                $s = $suppliers[$r['supplier']] ?? null;
                $doc = Purchase::create([
                    'company_id' => $company->id, 'number' => Numbers::next(Purchase::class, $company->id, 'PB', $r['date']), 'supplier_invoice' => $r['record'], 'date' => $r['date'],
                    'contact_id' => self::contact($r['supplier'], $s['Nama Supplier'] ?? null, $s['No HP'] ?? null, 'supplier')->id,
                    'payment' => 'credit', 'due_on' => self::due($r), 'total' => $r['left'], 'note' => 'Saldo awal Lark', 'source' => self::SOURCE,
                ]);
                ImportRef::remember(self::SOURCE, $base, 'Hutang', $r['record'], $doc);
                $n['payables']++;
            }

            return $n;
        });
    }

    /** Each person on one company's payroll at Lark's Gaji Pokok. */
    public static function applyStaff(array $staff): int
    {
        return DB::transaction(function () use ($staff) {
            foreach ($staff as $s) {
                Employee::withoutGlobalScopes()->updateOrCreate(
                    ['company_id' => Company::where('code', $s['company'])->value('id'), 'contact_id' => self::contact($s['code'], $s['name'], null, 'staff')->id],
                    ['base_pay' => $s['pay']],
                );
            }

            return count($staff);
        });
    }

    /** Fleet truck codes by key, as Hauling spells them, so a Bengkel vehicle bills the truck it means (WorkshopBilling matches on code). */
    public static function trucks(): Collection
    {
        return Truck::withoutGlobalScopes()->where('company_id', Company::where('code', Company::HAULING)->value('id'))->pluck('code')->mapWithKeys(fn ($c) => [self::key($c) => $c]);
    }
}
