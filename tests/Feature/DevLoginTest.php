<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** config('app.dev_login'): no sign-in while we build, a user toggle in the account menu; off, nothing changes. */
class DevLoginTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_production_ignores_dev_login_true(): void
    {
        $read = function (string $env, string $dev) {
            $old = [$_SERVER['APP_ENV'] ?? null, $_ENV['APP_ENV'] ?? null];
            [$_SERVER['APP_ENV'], $_ENV['APP_ENV'], $_SERVER['DEV_LOGIN'], $_ENV['DEV_LOGIN']] = [$env, $env, $dev, $dev];
            try {
                return (require config_path('app.php'))['dev_login'];
            } finally {
                [$_SERVER['APP_ENV'], $_ENV['APP_ENV']] = $old;
                unset($_SERVER['DEV_LOGIN'], $_ENV['DEV_LOGIN']);
            }
        };
        $this->assertFalse($read('production', 'true'));
        $this->assertTrue($read('staging', 'true'));
        $this->assertFalse($read('staging', 'false'));
    }

    public function test_on_a_visitor_is_the_owner_and_can_switch_user(): void
    {
        config(['app.dev_login' => true]);
        $owner = User::where('is_owner', true)->orderBy('id')->first();
        $kantin = User::where('email', 'kantin@armada.test')->first();

        $this->get('/masuk')->assertRedirect('/');
        $this->assertAuthenticatedAs($owner);
        $this->get('/pemilik')->assertOk()->assertInertia(fn (Page $p) => $p->where('devUsers', fn ($users) => collect($users)->contains('id', $kantin->id)));

        $this->post("/masuk-sebagai/{$kantin->id}")->assertRedirect('/');
        $this->assertAuthenticatedAs($kantin);
    }

    public function test_on_a_link_straight_to_a_page_opens_that_page(): void
    {
        config(['app.dev_login' => true]);
        $this->get('/HL/status-truk')->assertOk();
        $this->assertAuthenticatedAs(User::where('is_owner', true)->orderBy('id')->first());
    }

    public function test_off_the_sign_in_stays_and_the_toggle_is_gone(): void
    {
        config(['app.dev_login' => false]);
        $this->get('/')->assertRedirect('/masuk');
        $this->assertGuest();

        $this->actingAs(User::where('email', 'kantin@armada.test')->first());
        $this->post('/masuk-sebagai/1')->assertNotFound();
        $this->get('/KT')->assertOk()->assertInertia(fn (Page $p) => $p->where('devUsers', null));
    }
}
