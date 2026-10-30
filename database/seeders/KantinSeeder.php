<?php

namespace Database\Seeders;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Item;
use App\Models\Kantin\DayTotal;
use App\Models\Kantin\Sale;
use Illuminate\Database\Seeder;

/**
 * The sample's itemized sales (kantin.sales, all on 30 Sep) through the same posting as the cashier,
 * and the sheet's day totals (kantin.daily) as DayTotal rows. A day the cashier also has keeps only
 * the remainder, so each day still adds up to the sheet.
 */
class KantinSeeder extends Seeder
{
    public function run(): void
    {
        $D = BaseSeeder::sample()['kantin'];
        $kt = Company::where('code', Company::KANTIN)->first();
        $items = Item::where('company_id', $kt->id)->get()->keyBy('code');
        $contacts = Contact::pluck('id', 'code');
        $pay = ['c' => 'cash', 'h' => 'credit', 'p' => 'credit']; // the sheet's potong is kredit: the pay run decides (HaulingCloseSeeder ticks)

        foreach (BaseSeeder::rows($D['saleCols'], $D['sales']) as $s) {
            $sale = Sale::create([
                'company_id' => $kt->id,
                'number' => 'KS-'.date('ym', strtotime($s['date'])).'-'.str_pad($s['no'], 4, '0', STR_PAD_LEFT),
                'date' => $s['date'],
                'contact_id' => $contacts[$s['customer']] ?? null,
                'payment' => $pay[$s['pay']],
            ]);
            foreach ($s['lines'] as [$code, $qty]) {
                $sale->lines()->create(['item_id' => $items[$code]->id, 'qty' => $qty, 'price' => $items[$code]->sell_price]);
            }
            $sale->post();
        }

        foreach (BaseSeeder::rows($D['dailyCols'], $D['daily']) as $d) {
            $cashier = Sale::where('company_id', $kt->id)->where('date', $d['date'])->selectRaw('COUNT(*) n, SUM(total) amount, SUM(hpp) hpp')->toBase()->first();
            DayTotal::create([
                'company_id' => $kt->id,
                'date' => $d['date'],
                'sales_count' => max(0, $d['sales'] - $cashier->n),
                'amount' => max(0, $d['amount'] - (float) $cashier->amount),
                'hpp' => max(0, $d['hpp'] - (float) $cashier->hpp),
                'note' => $cashier->n ? 'Sisa rekap sheet di luar nota kasir' : 'Rekap harian sheet',
            ]);
        }
    }
}
