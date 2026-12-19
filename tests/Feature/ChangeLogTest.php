<?php

namespace Tests\Feature;

use App\Models\ChangeLog;
use App\Models\Company;
use App\Models\Hauling\Expense;
use App\Models\Kantin\Sale;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** Riwayat perubahan (App\Models\ChangeLog, /pemilik/riwayat): who added, changed or deleted what. */
class ChangeLogTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        $this->seeded = ChangeLog::pluck('user_id');
        ChangeLog::query()->delete(); // each test starts from an empty log
    }

    private $seeded;

    private function user(string $email): User
    {
        return User::where('email', $email)->first();
    }

    public function test_imports_and_seeders_without_a_user_write_nothing(): void
    {
        // only the five corrections TailSeeder::changes makes signed in, so Riwayat Perubahan has something to show
        $this->assertCount(5, $this->seeded);
        $this->assertNotContains(null, $this->seeded->all());
    }

    public function test_a_cancelled_kantin_sale_is_logged_with_who_and_what(): void
    {
        $sale = Sale::where('payment', 'cash')->latest('id')->first();
        $kepala = $this->user('kantin@armada.test');
        $this->actingAs($kepala)->delete("/KT/penjualan/{$sale->id}")->assertSessionHas('success');

        $log = ChangeLog::where('action', 'deleted')->where('subject_type', Sale::class)->sole();
        $this->assertSame([$kepala->id, $sale->number, $sale->company_id], [$log->user_id, $log->label, $log->company_id]);
        $this->assertEquals($sale->total, $log->changes['total']);
        $this->assertSame(0, ChangeLog::where('subject_type', 'like', '%SaleLine')->count(), 'lines follow their sale');
    }

    public function test_a_kantin_cash_payment_logs_each_sale_it_settles(): void
    {
        $contactId = Sale::openCredit()->value('contact_id');
        $open = Sale::openCredit()->where('contact_id', $contactId)->pluck('number')->sort()->values()->all();
        $kepala = $this->user('kantin@armada.test');
        $this->actingAs($kepala)->post("/KT/siapa-berutang/{$contactId}/lunas")->assertSessionHas('success');

        $logs = ChangeLog::where('subject_type', Sale::class)->where('action', 'updated')->get();
        $this->assertSame($open, $logs->pluck('label')->sort()->values()->all());
        $this->assertSame([$kepala->id], $logs->pluck('user_id')->unique()->values()->all());
        $this->assertNull($logs->first()->changes['paid_at'][0]);
    }

    public function test_a_change_keeps_before_and_after_and_never_a_password(): void
    {
        $expense = Expense::latest('id')->first();
        $this->actingAs($this->user('hauling@armada.test'));
        $before = (float) $expense->amount;
        $expense->update(['amount' => $before + 5000]);
        $this->assertEquals([$before, $before + 5000], array_map('floatval', ChangeLog::where('action', 'updated')->sole()->changes['amount']));

        $kasir = $this->user('kasir@armada.test');
        $this->actingAs($this->user('owner@armada.test'))
            ->put("/pengguna/{$kasir->id}", ['name' => 'Kasir Baru', 'email' => $kasir->email, 'password' => 'rahasia99', 'roles' => ['KT' => 'kasir']]);
        $log = ChangeLog::where('subject_type', User::class)->sole();
        $this->assertSame(['name'], array_keys($log->changes));
        $this->assertStringNotContainsString('rahasia', json_encode(ChangeLog::all()));
    }

    public function test_a_refused_change_leaves_no_row(): void
    {
        $expense = Expense::latest('id')->first();
        Company::find($expense->company_id)->update(['locked_until' => $expense->date->toDateString()]);
        $this->actingAs($this->user('hauling@armada.test'))->delete("/HL/biaya/{$expense->id}");
        $this->assertTrue(Expense::whereKey($expense->id)->exists());
        $this->assertSame(0, ChangeLog::where('subject_type', Expense::class)->count());
    }

    public function test_owner_and_akuntan_read_it_others_dont(): void
    {
        $sale = Sale::latest('id')->first();
        $this->actingAs($this->user('kantin@armada.test'))->delete("/KT/penjualan/{$sale->id}");

        $this->get('/pemilik/riwayat')->assertForbidden();
        $this->actingAs($this->user('akuntan@armada.test'))->get('/pemilik/riwayat?aksi=deleted&co=KT&q='.$sale->number)
            ->assertInertia(fn (Page $p) => $p->component('owner/history')->has('logs.data', 1)
                ->where('logs.data.0.type', 'Penjualan kantin')->where('logs.data.0.action', 'deleted')->where('logs.data.0.user', 'Kepala Kantin')->etc());
        $this->actingAs($this->user('owner@armada.test'))->get('/pemilik/riwayat?aksi=created')->assertInertia(fn (Page $p) => $p->has('logs.data', 0)->etc());
    }
}
