<?php

namespace Tests\Feature\Ui;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Deduction;
use App\Models\Kantin\Sale;
use App\Models\Period;
use App\Models\Shared\Employee;
use App\Models\Shared\PaySlip;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** Gaji Karyawan: the staff list with base pay, then base + lembur + bonus − potongan (and ticked kantin kredit) per period. */
class SharedPayrollTest extends TestCase
{
    use RefreshDatabase;

    private Company $ws;

    private Period $period;

    private Contact $sari;

    private Contact $budi;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-10-20 09:00');
        $this->ws = Company::create(['code' => 'WS', 'name' => 'Bengkel WSTA', 'short' => 'Bengkel']);
        Company::create(['code' => 'HL', 'name' => 'Armada Hauling', 'short' => 'Hauling']);
        $this->period = Period::create(['company_id' => $this->ws->id, 'code' => 'P', 'name' => 'Okt 1', 'starts_on' => '2026-10-01', 'ends_on' => '2026-10-15']);
        $this->sari = Contact::create(['code' => 'K-01', 'name' => 'Sari', 'is_staff' => true]);
        $this->budi = Contact::create(['code' => 'K-02', 'name' => 'Budi', 'is_staff' => true]);
        Contact::create(['code' => 'C-01', 'name' => 'PT Luar', 'is_customer' => true]);
        $kepala = User::create(['name' => 'Kepala', 'email' => 'k@test', 'password' => 'x']);
        $kepala->companies()->attach($this->ws, ['role' => 'kepala']);
        $this->actingAs($kepala);
    }

    public function test_staff_join_the_list_and_their_pay_is_posted_with_overtime_bonus_and_deductions(): void
    {
        $this->get('/WS/gaji')->assertInertia(fn (Page $p) => $p->component('shared/payroll')->where('period.name', 'Okt 1')->has('rows', 0)
            ->where('candidates', fn ($c) => collect($c)->pluck('label')->all() === ['[K-01] Sari', '[K-02] Budi'])); // staff only
        $this->post('/WS/gaji/karyawan', ['contact_id' => $this->sari->id, 'base_pay' => 2000000, 'position' => 'Admin'])->assertSessionHas('success');
        $this->post('/WS/gaji/karyawan', ['contact_id' => $this->budi->id, 'base_pay' => 1500000])->assertSessionHas('success');
        $this->post('/WS/gaji/karyawan', ['contact_id' => $this->sari->id, 'base_pay' => 1])->assertSessionHasErrors(['contact_id' => 'Sudah ada di daftar gaji.']);
        $this->post('/WS/gaji/karyawan', ['contact_id' => Contact::where('code', 'C-01')->value('id'), 'base_pay' => 1])->assertSessionHasErrors('contact_id');

        // Sari: a workshop potong in the period, one after it, and kantin kredit; Budi owes the kantin too but is not ticked
        Deduction::create(['company_id' => $this->ws->id, 'contact_id' => $this->sari->id, 'date' => '2026-10-10', 'amount' => 100000, 'source' => 'work_order']);
        $later = Deduction::create(['company_id' => $this->ws->id, 'contact_id' => $this->sari->id, 'date' => '2026-10-18', 'amount' => 7000, 'source' => 'work_order']);
        $kt = Company::create(['code' => 'KT', 'name' => 'Kantin', 'short' => 'Kantin']);
        $kredit = fn (Contact $c, float $t) => Sale::withoutGlobalScopes()->create(['company_id' => $kt->id, 'number' => 'KS-'.uniqid(), 'date' => '2026-10-05', 'contact_id' => $c->id, 'payment' => 'credit', 'total' => $t]);
        [$sariSale, $budiSale] = [$kredit($this->sari, 25000), $kredit($this->budi, 30000)];

        $this->get('/WS/gaji')->assertInertia(fn (Page $p) => $p->has('rows', 2)
            ->where('rows.0', fn ($r) => $r['employee'] === '[K-01] Sari' && $r['position'] === 'Admin' && $r['deductions'] == 100000 && $r['kantin'] == 25000 && ! $r['posted'])
            ->where('rows.1.kantin', 30000));

        $this->post('/WS/gaji/posting', ['period' => $this->period->id, 'kantin' => [$this->sari->id],
            'lines' => [$this->sari->id => ['overtime' => 150000, 'bonus' => 50000]]])->assertSessionHas('success', '2 slip gaji Okt 1 diposting.');
        $sari = PaySlip::where('contact_id', $this->sari->id)->sole();
        $this->assertSame(['GJ-2610-0001', 2000000.0, 150000.0, 50000.0, 125000.0, 2075000.0], [$sari->number, $sari->base_pay, $sari->overtime, $sari->bonus, $sari->deductions, $sari->net]);
        $this->assertSame([0.0, 1500000.0], [PaySlip::where('contact_id', $this->budi->id)->sole()->deductions, PaySlip::where('contact_id', $this->budi->id)->sole()->net]);
        $this->assertSame(2, Deduction::withoutGlobalScopes()->where('settled_by', "gaji:{$sari->id}")->count()); // the potong and the kantin kredit
        $this->assertNull($later->fresh()->settled_at); // after the period: the next slip's
        $this->assertNotNull($sariSale->fresh()->paid_at);
        $this->assertNull($budiSale->fresh()->paid_at);

        $this->post('/WS/gaji/posting', ['period' => $this->period->id])->assertSessionHas('success', 'Tidak ada gaji baru untuk diposting.');
        $this->post("/WS/gaji/{$sari->id}/bayar")->assertSessionHas('success');
        $this->post("/WS/gaji/{$sari->id}/bayar")->assertStatus(409);
        $this->post("/WS/gaji/{$sari->id}/batal-bayar")->assertSessionHas('success');
        $this->post("/WS/gaji/{$sari->id}/bayar")->assertSessionHas('success');
        $this->get('/WS/gaji')->assertInertia(fn (Page $p) => $p->where('rows.0.paid', true)->where('rows.0.net', 2075000)->where('rows.0.kantin', 0));
    }

    public function test_the_list_is_per_company_base_pay_changes_and_who_left_or_was_removed_is_not_paid(): void
    {
        $this->post('/WS/gaji/karyawan', ['contact_id' => $this->sari->id, 'base_pay' => 2000000]);
        $this->post('/WS/gaji/karyawan', ['contact_id' => $this->budi->id, 'base_pay' => 1500000]);
        $sari = Employee::where('contact_id', $this->sari->id)->sole();
        $this->put("/WS/gaji/karyawan/{$sari->id}", ['base_pay' => 2200000, 'position' => 'Kasir'])->assertSessionHas('success');
        $this->budi->update(['active' => false]);
        $this->get('/WS/gaji')->assertInertia(fn (Page $p) => $p->has('rows', 1)->where('rows.0.base', 2200000));

        $this->delete("/WS/gaji/karyawan/{$sari->id}")->assertSessionHas('success');
        $this->get('/WS/gaji')->assertInertia(fn (Page $p) => $p->has('rows', 0));
        auth()->user()->companies()->attach(Company::where('code', 'HL')->value('id'), ['role' => 'kepala']);
        $this->post('/HL/gaji/karyawan', ['contact_id' => $this->budi->id, 'base_pay' => 1]); // another company's own list
        $this->get('/WS/gaji')->assertInertia(fn (Page $p) => $p->has('rows', 0)->where('candidates', fn ($c) => count($c) === 1));

        $admin = User::create(['name' => 'Admin', 'email' => 'a@test', 'password' => 'x']);
        $admin->companies()->attach($this->ws, ['role' => 'admin']);
        $this->actingAs($admin)->get('/WS/gaji')->assertForbidden(); // salaries: Kepala, Akuntan, Pemilik
    }
}
