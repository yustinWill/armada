<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/** A page that names a route that no longer exists only fails in the browser (Ziggy), so every literal route name in the front end is checked here. */
class FrontendRouteNamesTest extends TestCase
{
    public function test_every_route_name_the_front_end_uses_exists(): void
    {
        $missing = [];
        foreach (new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator(resource_path('js'), \FilesystemIterator::SKIP_DOTS)) as $file) {
            if (! preg_match('/\.tsx?$/', $file->getFilename())) {
                continue;
            }
            // route('name' ...) and the owner pages' to('name' ...)
            preg_match_all('/\b(?:route|to)\(\s*\'([a-z][a-z0-9-]*(?:\.[a-z0-9-]+)+)\'/', file_get_contents($file->getPathname()), $found);
            foreach (array_unique($found[1]) as $name) {
                Route::has($name) || $missing[] = str_replace(resource_path('js').'/', '', $file->getPathname())." → {$name}";
            }
        }
        $this->assertSame([], $missing, 'route names used by the front end but not defined');
    }
}
