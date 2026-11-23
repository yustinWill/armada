<?php

namespace App\Http\Controllers\Shared;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Period;
use App\Models\Shared\Employee;
use App\Models\Shared\PaySlip;
use App\Services\Payroll;
use App\Support\Scope;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/** Gaji Karyawan: the company's staff with their base pay, and per period base + overtime + bonus − deductions (App\Services\Payroll). */
class PayrollController extends Controller
{
    private function period(Request $request): ?Period
    {
        return Period::find($request->input('period')) ?? Payroll::defaultPeriod();
    }

    public function index(Request $request, Company $company)
    {
        $period = $this->period($request);

        return Inertia::render('shared/payroll', [
            'period' => $period ? ['id' => (string) $period->id, 'name' => $period->name, 'paysSalary' => $period->paysSalary()] : null,
            'rows' => $period ? Payroll::forPeriod($period) : [],
            ...Scope::forPeriod($period),
            // staff contacts not yet on this company's payroll
            'candidates' => Contact::role('staff')->whereNotIn('id', Employee::select('contact_id'))->orderBy('code')->get()->map->option(),
        ]);
    }

    public function store(Request $request, Company $company)
    {
        $data = $request->validate([
            'contact_id' => ['required', Rule::exists('contacts', 'id')->where('is_staff', true), Rule::unique('employees')->where('company_id', $company->id)],
            'base_pay' => ['required', 'numeric', 'min:0'],
            'position' => ['nullable', 'string', 'max:60'],
        ], ['contact_id.unique' => 'Sudah ada di daftar gaji.'], ['contact_id' => 'karyawan', 'base_pay' => 'gaji pokok', 'position' => 'jabatan']);
        $employee = Employee::create($data);

        return back()->with('success', "{$employee->contact->label} masuk daftar gaji.");
    }

    public function update(Request $request, Company $company, Employee $employee)
    {
        $employee->update($request->validate([
            'base_pay' => ['required', 'numeric', 'min:0'],
            'position' => ['nullable', 'string', 'max:60'],
        ], [], ['base_pay' => 'gaji pokok', 'position' => 'jabatan']));

        return back()->with('success', "Gaji pokok {$employee->contact->label} disimpan.");
    }

    /** Off the payroll from the next posting; posted slips stay. */
    public function destroy(Company $company, Employee $employee)
    {
        $employee->delete();

        return back()->with('success', "{$employee->contact->label} dikeluarkan dari daftar gaji.");
    }

    public function post(Request $request, Company $company)
    {
        $period = $this->period($request) ?? abort(404);
        $data = $request->validate([
            'lines' => ['array'],
            'lines.*.overtime' => ['nullable', 'numeric', 'min:0'],
            'lines.*.bonus' => ['nullable', 'numeric', 'min:0'],
            'kantin' => ['array'], 'kantin.*' => ['integer'],
        ], [], ['lines.*.overtime' => 'lembur', 'lines.*.bonus' => 'bonus']);
        $n = Payroll::post($period, $data['lines'] ?? [], array_map('intval', $data['kantin'] ?? []));

        return back()->with('success', $n ? "{$n} slip gaji {$period->name} diposting." : 'Tidak ada gaji baru untuk diposting.');
    }

    public function pay(Company $company, PaySlip $paySlip)
    {
        abort_if($paySlip->paid_at, 409, 'Slip gaji ini sudah dibayar.');
        $paySlip->update(['paid_at' => now()]);

        return back()->with('success', "Slip {$paySlip->number} ditandai dibayar.");
    }

    /** Undo of a mistaken "Tandai dibayar": paid_at is only the record of the payout, nothing else reads it. */
    public function unpay(Company $company, PaySlip $paySlip)
    {
        abort_unless((bool) $paySlip->paid_at, 409, 'Slip gaji ini belum ditandai dibayar.');
        $paySlip->update(['paid_at' => null]);

        return back()->with('success', "Tanda dibayar slip gaji {$paySlip->number} dibatalkan.");
    }
}
