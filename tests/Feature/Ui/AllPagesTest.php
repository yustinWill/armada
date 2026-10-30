<?php

namespace Tests\Feature\Ui;

use App\Models\Company;
use App\Models\User;
use App\Support\Access;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/**
 * Every page, as the owner on the full sample data: each company page renders where its area belongs (HL, WS, KT)
 * and is a 404 elsewhere; the owner pages and Pengguna render. Pages that need a record id are covered by their
 * area's own tests.
 */
class AllPagesTest extends TestCase
{
    use RefreshDatabase;

    public function test_every_page_renders_where_it_belongs(): void
    {
        $this->seed(DatabaseSeeder::class);
        $this->actingAs(User::where('is_owner', true)->first());
        $checked = 0;

        foreach (Route::getRoutes() as $route) {
            if (! in_array('GET', $route->methods()) || ! $route->getName()) {
                continue;
            }
            $params = array_diff($route->parameterNames(), ['company', 'report']);
            if ($params) {
                continue;
            }
            $uri = str_replace('{report}', 'laba-truk', $route->uri());
            if (str_starts_with($uri, '{company}')) {
                foreach (Company::all() as $company) {
                    $url = '/'.str_replace('{company}', $company->code, $uri);
                    $response = $this->get($url);
                    Access::inArea($company, $route->getName())
                        ? $response->assertOk()
                        : $response->assertNotFound();
                    $checked++;
                }
            } elseif (str_starts_with($uri, 'pemilik') || $uri === 'pengguna') {
                $this->get('/'.$uri)->assertOk();
                $checked++;
            }
        }

        $this->assertGreaterThan(80, $checked);
    }
}
