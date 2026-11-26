<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /** The base first; each perspective adds its own seeder file and needs no edit here. */
    public function run(): void
    {
        $this->call(BaseSeeder::class);
        foreach (['Hauling', 'Workshop', 'Kantin', 'Owner', 'HaulingClose', 'Tail'] as $perspective) {
            class_exists($seeder = "Database\\Seeders\\{$perspective}Seeder") && $this->call($seeder);
        }
    }
}
