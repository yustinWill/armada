<?php

namespace App\Http\Controllers\Workshop;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Deduction;
use App\Models\Workshop\Receipt;
use App\Models\Workshop\Vehicle;
use App\Models\Workshop\WorkOrder;
use App\Support\BusinessTime;
use App\Support\Feed;
use Illuminate\Http\Request;
use Inertia\Inertia;

/** Credit work orders with their instalments and age per customer, plus the open potong rows until a slip nets them. */
class ReceivableController extends Controller
{
    public const BUCKETS = ['current' => 'Belum jatuh tempo', 'd30' => '1–30 hari', 'd60' => '31–60 hari', 'd90' => '61–90 hari', 'older' => '> 90 hari'];

    public static function bucket(int $overdue): string
    {
        return match (true) {
            $overdue <= 0 => 'current', $overdue <= 30 => 'd30', $overdue <= 60 => 'd60', $overdue <= 90 => 'd90', default => 'older',
        };
    }

    public function index(Request $request)
    {
        $tab = in_array($request->query('tab'), ['open', 'paid', 'all'], true) ? $request->query('tab') : 'open';
        $q = trim((string) $request->query('q'));

        $aging = [];
        $add = function ($key, string $name, string $bucket, float $amount) use (&$aging) {
            $aging[$key] ??= ['contact' => $name, 'potong' => 0, 'total' => 0] + array_fill_keys(array_keys(self::BUCKETS), 0);
            $aging[$key][$bucket] += $amount;
            $aging[$key]['total'] += $amount;
        };
        foreach (WorkOrder::unpaid()->get() as $wo) {
            $add($wo->contact_id ?? 0, $wo->bill_to, self::bucket((int) $wo->due_on->diffInDays(BusinessTime::today(), false)), $wo->total - $wo->paid);
        }
        foreach (Deduction::open()->with('contact')->get() as $d) {
            $add($d->contact_id, $d->contact->label, 'potong', $d->amount);
        }

        $orders = WorkOrder::credit()->with('receipts')->orderBy('date')
            ->when($q !== '', fn ($w) => $w->where(fn ($w) => $w->where('number', 'like', "%{$q}%")
                ->orWhereHas('vehicle', fn ($v) => $v->where('code', 'like', "%{$q}%"))->orWhereHas('contact', fn ($c) => $c->where('name', 'like', "%{$q}%"))))
            ->get()
            ->filter(fn (WorkOrder $wo) => match ($tab) {
                'open' => $wo->total > $wo->paid, 'paid' => $wo->total <= $wo->paid, default => true
            })
            ->map(function (WorkOrder $wo) {
                $late = (int) $wo->due_on->diffInDays(BusinessTime::today(), false);

                return [
                    'id' => $wo->id, 'number' => $wo->number, 'contactKey' => $wo->contact_id ?? $wo->bill_to, 'billTo' => $wo->bill_to, 'vehicle' => $wo->vehicle->code,
                    'date' => $wo->date->translatedFormat('j M Y'), 'dueOn' => $wo->due_on->translatedFormat('j M Y'),
                    'total' => $wo->total, 'paid' => (float) $wo->paid, 'left' => $wo->total - $wo->paid,
                    'age' => $wo->total <= $wo->paid ? 'Lunas' : ($late > 0 ? "lewat {$late} hari" : ($late === 0 ? 'jatuh tempo hari ini' : (-$late).' hari lagi')),
                    'late' => $wo->total > $wo->paid && $late > 0,
                    'receipts' => $wo->receipts->sortBy('date')->map(fn ($r) => ['id' => $r->id, 'date' => $r->date->translatedFormat('j M Y'), 'amount' => $r->amount, 'note' => $r->note])->values(),
                ];
            });

        return Inertia::render('workshop/receivables', [
            'aging' => collect($aging)->sortByDesc('total')->values(),
            'buckets' => self::BUCKETS,
            'groups' => $orders->groupBy('contactKey')->map(fn ($rows) => [
                'key' => $rows->first()['contactKey'], 'billTo' => $rows->first()['billTo'], 'rows' => $rows->values(),
                'total' => $rows->sum('total'), 'paid' => $rows->sum('paid'), 'left' => $rows->sum('left'),
            ])->sortByDesc('left')->values(),
            'filters' => ['tab' => $tab, 'q' => $q],
            'creditDays' => WorkOrder::CREDIT_DAYS,
            'hauling' => Company::ofKind(Company::HAULING)->get()->map(fn (Company $c) => "[{$c->code}] {$c->name}")->join(', ', ' dan '),
        ]);
    }

    public function receive(Request $request, Company $company, WorkOrder $workOrder)
    {
        $left = $workOrder->total - $workOrder->receipts()->sum('amount');
        abort_unless($workOrder->payment === 'credit' && $workOrder->out_at && $left > 0, 409, 'Work order ini tidak punya sisa piutang.');
        $receipt = $workOrder->receipts()->create($request->validate([
            'date' => ['required', 'date'],
            'amount' => ['required', 'numeric', 'min:1', "max:{$left}"],
            'note' => ['nullable', 'string', 'max:255'],
        ], [], ['date' => 'tanggal', 'amount' => 'jumlah', 'note' => 'catatan']));

        Feed::receipt($workOrder, $receipt, $request->user());

        return back()->with('success', "Pembayaran {$workOrder->number} tercatat.");
    }

    /** A payment typed wrong: removed, so the work order owes that amount again. */
    public function destroyReceipt(Request $request, Company $company, WorkOrder $workOrder, Receipt $receipt)
    {
        abort_unless($receipt->work_order_id === $workOrder->id, 404);
        $receipt->delete();
        Feed::receiptRemoved($workOrder, $receipt, $request->user());

        return back()->with('success', "Pembayaran {$workOrder->number} dihapus.");
    }
}
