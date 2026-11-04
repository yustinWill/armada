<?php

namespace Tests\Feature\GoLive;

use App\Models\Company;
use App\Models\Period;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class StartTest extends TestCase
{
    use RefreshDatabase;

    private const ARGS = ['--owner' => 'pemilik@armada.test', '--period' => ['2026-10-P1|Okt periode 1|2026-10-01|2026-10-31', '2026-11-P1|Nov periode 1|2026-11-01|2026-11-15']];

    public function test_an_empty_database_gets_companies_periods_and_only_the_owner(): void
    {
        $this->artisan('golive:start', self::ARGS)->expectsQuestion('Kata sandi pemilik (minimal 8 karakter)', 'rahasia-panjang')->assertSuccessful();

        $this->assertSame(['HL', 'KT', 'WS'], Company::orderBy('code')->pluck('code')->all());
        $this->assertSame(6, Period::withoutGlobalScopes()->count());
        $owner = User::sole();
        $this->assertTrue($owner->is_owner);
        $this->assertTrue(Hash::check('rahasia-panjang', $owner->password));
    }

    public function test_it_refuses_a_database_in_use_a_bad_period_and_a_short_password(): void
    {
        $this->artisan('golive:start', ['--period' => ['2026-10-P1|Okt|2026-10-31|2026-10-01']] + self::ARGS)->assertFailed();
        $this->artisan('golive:start', self::ARGS)->expectsQuestion('Kata sandi pemilik (minimal 8 karakter)', 'pendek')->assertFailed();
        $this->assertSame(0, Company::count() + User::count());

        Company::create(['code' => 'HL', 'name' => 'Armada Hauling', 'short' => 'Hauling']);
        $this->artisan('golive:start', self::ARGS)->assertFailed();
    }
}
