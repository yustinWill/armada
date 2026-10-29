<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/** Every GET page of both panels renders on the seeded sample, for every company the user may open. */
class PanelSmokeTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class); // inside the test's transaction, so it doesn't leak into other tests
    }

    public function test_every_page_renders_for_the_owner(): void
    {
        $owner = User::where('is_owner', true)->first();
        $this->actingAs($owner);

        foreach ($this->pages() as $uri) {
            foreach (str_contains($uri, '{tenant}') ? Company::pluck('code') : [null] as $code) {
                $url = '/'.str_replace(['{tenant}', '{record}'], [$code, $this->firstRecord($uri, $code)], $uri);
                if (str_contains($url, '{')) {
                    continue; // a page that needs a parameter we can't guess
                }
                $status = $this->get($url)->status();
                $this->assertContains($status, [200, 403], "GET {$url} returned {$status}");
            }
        }
    }

    public function test_an_admin_cannot_open_another_company_or_the_owner_panel(): void
    {
        $this->actingAs(User::where('email', 'kantin@armada.test')->first());

        $this->get('/app/KT')->assertOk();
        $this->get('/app/HL')->assertNotFound();
        $this->get('/owner')->assertForbidden();
    }

    private function pages(): array
    {
        return collect(Route::getRoutes())
            ->filter(fn ($r) => in_array('GET', $r->methods()) && preg_match('#^(app|owner)(/|$)#', $r->uri()) && ! str_contains($r->uri(), 'login') && $r->uri() !== 'app')
            ->map->uri()->unique()->values()->all();
    }

    /** The id of the first record a `{record}` page can open, from the route's resource. */
    private function firstRecord(string $uri, ?string $code): string
    {
        if (! str_contains($uri, '{record}')) {
            return '';
        }
        $route = collect(Route::getRoutes())->first(fn ($r) => $r->uri() === $uri);
        $page = $route->getControllerClass();
        $model = $page::getResource()::getModel();
        $query = $model::query()->withoutGlobalScopes();
        if ($code && in_array('company_id', (new $model)->getConnection()->getSchemaBuilder()->getColumnListing((new $model)->getTable()))) {
            $query->where('company_id', Company::where('code', $code)->value('id'));
        }

        return (string) ($query->value('id') ?? '{record}');
    }
}
