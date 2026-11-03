<?php

namespace Database\Seeders;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Hauling\Invoice;
use App\Models\Hauling\InvoicePayment;
use App\Models\Hauling\Settlement;
use App\Models\Hauling\Slip;
use App\Models\Period;
use App\Support\BusinessTime;
use Illuminate\Database\Seeder;

/** Runs last, so September's slips and settlements include the workshop's bills, every company's potong and (all ticked) the kantin kredit. */
class HaulingCloseSeeder extends Seeder
{
    /** September periode 2 is closed: slips paid, partners settled, invoices out with some payments in. */
    public function run(): void
    {
        $sep = Period::where('company_id', Company::where('code', Company::HAULING)->value('id'))->where('code', '2026-09-P2')->firstOrFail();
        $everyone = Contact::pluck('id')->all(); // as the sheet did: every driver's and partner's kantin debt is deducted
        Slip::generate($sep, $everyone);
        Slip::where('period_id', $sep->id)->update(['paid_at' => BusinessTime::at('2026-10-01 10:00')]);
        Settlement::generate($sep, $everyone);
        Settlement::where('period_id', $sep->id)->where('net', '>', 0)->update(['paid_at' => BusinessTime::at('2026-10-02 10:00')]);
        Invoice::generate($sep);

        $payments = [
            'CS-01' => [['2026-10-10', 'transfer', 0.5, 'Cicilan ke-1'], ['2026-10-24', 'transfer', 0.3, 'Cicilan ke-2']],
            'CS-02' => [['2026-10-14', 'transfer', 1, 'Lunas']],
            'CS-03' => [['2026-10-17', 'offset', 0.12, 'Offset tagihan suku cadang dari pelanggan'], ['2026-10-20', 'transfer', 0.4, 'Cicilan ke-1']],
        ];
        foreach (Invoice::where('period_id', $sep->id)->with('customer')->get() as $invoice) {
            foreach ($payments[$invoice->customer->code] ?? [] as [$date, $method, $share, $note]) {
                InvoicePayment::create([
                    'invoice_id' => $invoice->id, 'date' => $date, 'method' => $method, 'note' => $note,
                    'amount' => $share == 1 ? $invoice->amount : round($invoice->amount * $share, -3),
                ]);
            }
        }
        $sep->update(['closed_at' => BusinessTime::at('2026-10-02 10:00')]);
    }
}
