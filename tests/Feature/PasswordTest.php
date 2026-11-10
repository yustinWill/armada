<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

/** Production sign-in (DEV_LOGIN off): password sign-in, its lockout, Ganti kata sandi, and a new password signing out other devices. */
class PasswordTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        config(['app.dev_login' => false]);
    }

    private function kasir(): User
    {
        return User::where('email', 'kantin@armada.test')->first();
    }

    private function otherDevice(User $user): void
    {
        DB::table('sessions')->insert(['id' => 'other-device-'.$user->id, 'user_id' => $user->id, 'payload' => '', 'last_activity' => time()]);
    }

    public function test_sign_in_with_the_password_and_lock_after_five_wrong_tries(): void
    {
        $this->post('/masuk', ['email' => 'kantin@armada.test', 'password' => 'salah'])->assertSessionHasErrors(['email' => 'Email atau kata sandi salah.']);
        $this->assertGuest();
        $this->post('/masuk', ['email' => 'kantin@armada.test', 'password' => 'password'])->assertRedirect('/');
        $this->assertAuthenticatedAs($this->kasir());
        $this->post('/keluar');

        foreach (range(1, 5) as $_) {
            $this->post('/masuk', ['email' => 'kantin@armada.test', 'password' => 'salah']);
        }
        $this->post('/masuk', ['email' => 'kantin@armada.test', 'password' => 'password'])->assertSessionHasErrors('email');
        $this->assertGuest();
        $this->assertStringContainsString('Terlalu banyak percobaan', session('errors')->first('email'));
    }

    public function test_anyone_changes_their_own_password_and_other_devices_are_signed_out(): void
    {
        $kasir = $this->kasir();
        $this->otherDevice($kasir);
        $this->otherDevice($owner = User::where('is_owner', true)->first());
        $token = $kasir->remember_token;
        $this->actingAs($kasir);

        $this->from('/KT/kasir')->put('/kata-sandi', ['current_password' => 'salah', 'password' => 'barubaru1', 'password_confirmation' => 'barubaru1'])
            ->assertSessionHasErrors(['current_password' => 'Kata sandi sekarang salah.']);
        $this->put('/kata-sandi', ['current_password' => 'password', 'password' => 'barubaru1', 'password_confirmation' => 'lain'])->assertSessionHasErrors('password');
        $this->put('/kata-sandi', ['current_password' => 'password', 'password' => 'pendek', 'password_confirmation' => 'pendek'])->assertSessionHasErrors('password');
        $this->assertTrue(Hash::check('password', $kasir->fresh()->password));

        $this->from('/KT/kasir')->put('/kata-sandi', ['current_password' => 'password', 'password' => 'barubaru1', 'password_confirmation' => 'barubaru1'])
            ->assertRedirect('/KT/kasir')->assertSessionHas('success');
        $this->assertTrue(Hash::check('barubaru1', $kasir->fresh()->password));
        $this->assertNotSame($token, $kasir->fresh()->remember_token);
        $this->assertDatabaseMissing('sessions', ['user_id' => $kasir->id]);
        $this->assertDatabaseHas('sessions', ['user_id' => $owner->id]); // someone else's stay
    }

    public function test_the_owner_setting_a_password_locks_out_someone_who_left(): void
    {
        $kasir = $this->kasir();
        $this->otherDevice($kasir);
        $this->actingAs(User::where('is_owner', true)->first())
            ->put("/pengguna/{$kasir->id}", ['name' => $kasir->name, 'email' => $kasir->email, 'password' => 'gantibaru9', 'roles' => ['KT' => 'kasir']])
            ->assertSessionHas('success');
        $this->assertDatabaseMissing('sessions', ['user_id' => $kasir->id]);

        $this->put("/pengguna/{$kasir->id}", ['name' => 'Kasir Baru', 'email' => $kasir->email, 'roles' => ['KT' => 'kasir']]);
        $this->otherDevice($kasir);
        $kasir->fresh()->update(['name' => 'Kasir Lagi']); // no new password: nobody is signed out
        $this->assertDatabaseHas('sessions', ['user_id' => $kasir->id]);
    }

    public function test_a_nonaktif_user_is_signed_out_and_cant_sign_in_until_made_aktif_again(): void
    {
        $kasir = $this->kasir();
        $owner = User::where('is_owner', true)->first();
        $this->otherDevice($kasir);
        $form = fn (array $more = []) => ['name' => $kasir->name, 'email' => $kasir->email, 'roles' => ['KT' => 'kasir']] + $more;

        $this->actingAs($owner)->put("/pengguna/{$kasir->id}", $form(['active' => false]))->assertSessionHas('success');
        $this->assertFalse($kasir->fresh()->is_active);
        $this->assertDatabaseMissing('sessions', ['user_id' => $kasir->id]);
        $this->put("/pengguna/{$kasir->id}", $form(['name' => 'Kasir Lama']));
        $this->assertFalse($kasir->fresh()->is_active, 'a save without the switch keeps it off');
        $this->put("/pengguna/{$owner->id}", ['name' => $owner->name, 'email' => $owner->email, 'group' => 'owner', 'active' => false])->assertStatus(409);
        $this->assertTrue($owner->fresh()->is_active);

        $this->post('/keluar');
        $this->post('/masuk', ['email' => $kasir->email, 'password' => 'password'])->assertSessionHasErrors(['email' => 'Akun ini nonaktif. Hubungi Pemilik.']);
        $this->assertGuest();

        $kasir->fresh()->update(['is_active' => true]);
        $this->post('/masuk', ['email' => $kasir->email, 'password' => 'password'])->assertRedirect('/');
        $this->assertAuthenticatedAs($kasir);
    }

    public function test_dev_login_lists_only_aktif_users(): void
    {
        config(['app.dev_login' => true]);
        $this->kasir()->update(['is_active' => false]);
        $this->get('/KT')->assertInertia(fn ($p) => $p->where('devUsers', fn ($users) => ! collect($users)->contains('id', $this->kasir()->id))->etc());
    }
}
