<?php

namespace Tests\Feature;

use App\Support\BusinessTime;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/** A bill is late from the day after its due date (user, 2026-12-01): the due day itself may still be paid on time. */
class OverdueTest extends TestCase
{
    public function test_late_starts_the_day_after_the_due_date(): void
    {
        Carbon::setTestNow('2026-12-05 01:00'); // 09:00 WITA
        $this->assertFalse(BusinessTime::overdue(Carbon::parse('2026-12-06')));
        $this->assertFalse(BusinessTime::overdue(Carbon::parse('2026-12-05')));
        $this->assertTrue(BusinessTime::overdue(Carbon::parse('2026-12-04')));
        $this->assertFalse(BusinessTime::overdue(null));

        Carbon::setTestNow('2026-12-05 16:30'); // 00:30 WITA on 6 Dec: the business day has turned
        $this->assertTrue(BusinessTime::overdue(Carbon::parse('2026-12-05')));
    }
}
