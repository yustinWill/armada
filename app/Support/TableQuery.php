<?php

namespace App\Support;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/**
 * The server half of the DataTable component: ?q= searches the given columns (dotted = a relation's column),
 * ?sort=&dir= orders by an allowed column, ?per_page= pages. Everything the table shows comes back as a paginator.
 */
class TableQuery
{
    public static function paginate(Builder $query, Request $request, array $search = [], array $sortable = [], string $defaultSort = 'id', string $defaultDir = 'desc'): LengthAwarePaginator
    {
        if (filled($q = trim((string) $request->query('q')))) {
            $query->where(function (Builder $w) use ($search, $q) {
                foreach ($search as $column) {
                    str_contains($column, '.')
                        ? $w->orWhereHas(Str::beforeLast($column, '.'), fn (Builder $r) => $r->where(Str::afterLast($column, '.'), 'like', "%{$q}%"))
                        : $w->orWhere($column, 'like', "%{$q}%");
                }
            });
        }
        $sort = in_array($request->query('sort'), $sortable, true) ? $request->query('sort') : $defaultSort;
        $dir = in_array($request->query('dir'), ['asc', 'desc'], true) ? $request->query('dir') : $defaultDir;
        $perPage = in_array((int) $request->query('per_page'), [25, 50, 100], true) ? (int) $request->query('per_page') : 25;

        return $query->orderBy($sort, $dir)->orderBy($query->qualifyColumn('id'), $dir)->paginate($perPage)->withQueryString();
    }
}
