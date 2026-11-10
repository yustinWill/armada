<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Request as Sent;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;
use RuntimeException;
use Tests\TestCase;

/** App\Support\CrashAlert: a crash reaches Discord once, without the request's fields; nothing else does. */
class CrashAlertTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        config(['services.discord.webhook_url' => 'https://discord.test/hook']);
        Route::middleware('web')->group(function () {
            Route::post('/uji-meledak', fn () => throw new RuntimeException('meledak'));
            Route::get('/uji-query', fn () => DB::table('users')->where('email', 'rahasia@armada.test')->update(['nope' => 1]));
            Route::post('/uji-validasi', fn () => request()->validate(['x' => 'required']));
        });
        $this->actingAs(User::where('email', 'kasir@armada.test')->first());
    }

    public function test_a_crash_is_sent_once_with_page_user_and_error_but_no_fields(): void
    {
        Http::fake();
        $this->post('/uji-meledak', ['password' => 'kata-rahasia', 'note' => 'isi form'])->assertStatus(500);
        Http::assertSent(fn (Sent $r) => $r->url() === 'https://discord.test/hook'
            && str_contains($r['content'], 'POST uji-meledak · '.auth()->user()->name)
            && str_contains($r['content'], 'RuntimeException: meledak')
            && str_contains($r['content'], 'tests/Feature/CrashAlertTest.php:')
            && ! str_contains($r['content'], 'kata-rahasia') && ! str_contains($r['content'], 'isi form'));

        $this->post('/uji-meledak')->assertStatus(500);
        Http::assertSentCount(1); // the same error again within 10 minutes
    }

    public function test_a_query_error_sends_the_sql_without_its_values(): void
    {
        Http::fake();
        $this->get('/uji-query')->assertStatus(500);
        Http::assertSent(fn (Sent $r) => str_contains($r['content'], 'QueryException') && str_contains($r['content'], 'update "users"')
            && ! str_contains($r['content'], 'rahasia@armada.test'));
    }

    public function test_refusals_and_form_errors_are_not_crashes(): void
    {
        Http::fake();
        $this->get('/tidak-ada')->assertNotFound();
        $this->post('/uji-validasi')->assertSessionHasErrors('x');
        $this->get('/KT/pembelian')->assertForbidden(); // a Kasir is refused purchases
        Http::assertNothingSent();
    }

    public function test_no_webhook_or_a_dead_one_changes_nothing(): void
    {
        config(['services.discord.webhook_url' => null]);
        Http::fake();
        $this->post('/uji-meledak')->assertStatus(500);
        Http::assertNothingSent();

        config(['services.discord.webhook_url' => 'https://discord.test/hook']);
        Http::fake(fn () => throw new ConnectionException('mati'));
        $this->post('/uji-meledak')->assertStatus(500);
    }
}
