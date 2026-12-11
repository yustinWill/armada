<?php

namespace Tests\Feature\Ui;

use App\Models\Company;
use App\Models\User;
use App\Support\Access;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Illuminate\View\View;
use Tests\TestCase;

/**
 * Every page has its Panduan (user, 2026-12-01): resources/js/guides/<page component>.ts, which the top bar's ⓘ-like
 * button opens (`lib/guide.ts`). Detail pages without their own guide show their list's, so only the pages reachable
 * without a record id are required here.
 */
class GuidesTest extends TestCase
{
    use RefreshDatabase;

    public function test_every_page_has_a_guide(): void
    {
        $this->seed(DatabaseSeeder::class);
        $this->actingAs(User::where('is_owner', true)->first());
        $missing = [];

        foreach (Route::getRoutes() as $route) {
            if (! in_array('GET', $route->methods()) || ! $route->getName() || array_diff($route->parameterNames(), ['company', 'report'])) {
                continue;
            }
            $uri = str_replace('{report}', 'sopir', $route->uri());
            $urls = str_starts_with($uri, '{company}')
                ? Company::all()->filter(fn ($c) => Access::inArea($c, $route->getName()))->map(fn ($c) => '/'.str_replace('{company}', $c->code, $uri))
                : (str_starts_with($uri, 'pemilik') || in_array($uri, ['pengguna', 'perusahaan']) ? ['/'.$uri] : []);

            foreach ($urls as $url) {
                $view = $this->get($url)->baseResponse->original ?? null; // a CSV, a print page or a redirect has no Inertia page
                $page = $view instanceof View ? ($view->getData()['page']['component'] ?? null) : null;
                if ($page && ! is_file(resource_path("js/guides/{$page}.ts"))) {
                    $missing[$page] = $url;
                }
            }
        }

        $this->assertSame([], $missing, 'Pages without a guide in resources/js/guides/');
    }
}
