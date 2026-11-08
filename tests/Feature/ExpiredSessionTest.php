<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class ExpiredSessionTest extends TestCase
{
    public function test_a_refused_session_token_returns_to_the_form_with_a_message(): void
    {
        Route::middleware('web')->post('/_expired', fn () => abort(419));

        $this->from('/masuk')->post('/_expired', [], ['X-Inertia' => 'true'])
            ->assertRedirect('/masuk')
            ->assertSessionHas('error')
            ->assertSessionHasErrors('session'); // without an error the form takes it for a success and resets
    }

    public function test_an_unknown_address_answers_in_bahasa(): void
    {
        $this->get('/tidak-ada-halaman-ini')->assertNotFound()->assertSee('Halaman tidak ditemukan')->assertDontSee('Not Found');
    }
}
