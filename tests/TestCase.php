<?php

namespace Tests;

use Database\Seeders\TailSeeder;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Carbon;

abstract class TestCase extends BaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite(); // page tests render the Blade root view; they must not need `npm run build`
        // the sample's "today", not the real one: its mocked tail runs up to the day before, and its periods end soon after
        Carbon::setTestNow(TailSeeder::TODAY.' 10:00');
    }
}
