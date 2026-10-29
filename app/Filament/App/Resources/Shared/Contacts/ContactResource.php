<?php

namespace App\Filament\App\Resources\Shared\Contacts;

use App\Filament\App\Resources\Shared\Contacts\Pages\ManageContacts;
use App\Models\Contact;
use BackedEnum;
use Filament\Actions\DeleteAction;
use Filament\Actions\EditAction;
use Filament\Forms\Components\CheckboxList;
use Filament\Forms\Components\TextInput;
use Filament\Resources\Resource;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;

/** One contact list for every company; a contact can hold several roles. */
class ContactResource extends Resource
{
    protected static ?string $model = Contact::class;

    protected static ?string $slug = 'kontak';

    protected static bool $isScopedToTenant = false;

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedUsers;

    protected static ?string $modelLabel = 'kontak';

    protected static ?string $navigationLabel = 'Kontak';

    protected static string|\UnitEnum|null $navigationGroup = 'Master';

    protected static ?int $navigationSort = 90;

    protected static ?string $recordTitleAttribute = 'name';

    public static function form(Schema $schema): Schema
    {
        return $schema->columns(2)->components([
            TextInput::make('code')->label('Kode')->required()->unique(ignoreRecord: true)->maxLength(20),
            TextInput::make('name')->label('Nama')->required(),
            TextInput::make('phone')->label('Telepon')->tel(),
            TextInput::make('note')->label('Catatan'),
            CheckboxList::make('roles')->label('Peran')->options(Contact::ROLES)->columns(3)->columnSpanFull()
                ->required()
                ->afterStateHydrated(fn (CheckboxList $c, ?Contact $record) => $c->state(
                    $record ? array_keys(array_filter(Contact::ROLES, fn ($l, $r) => $record->{"is_{$r}"}, ARRAY_FILTER_USE_BOTH)) : []))
                ->dehydrated(false)
                ->saveRelationshipsUsing(fn (Contact $record, array $state) => $record->update(
                    collect(Contact::ROLES)->mapWithKeys(fn ($l, $r) => ["is_{$r}" => in_array($r, $state)])->all())),
        ]);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->defaultSort('code')
            ->columns([
                TextColumn::make('code')->label('Kode')->searchable()->sortable(),
                TextColumn::make('name')->label('Nama')->searchable()->sortable(),
                TextColumn::make('roles')->label('Peran')->badge()
                    ->state(fn (Contact $r) => collect(Contact::ROLES)->filter(fn ($l, $role) => $r->{"is_{$role}"})->values()->all()),
                TextColumn::make('phone')->label('Telepon')->toggleable(),
                TextColumn::make('note')->label('Catatan')->toggleable(),
            ])
            ->filters([
                SelectFilter::make('role')->label('Peran')->options(Contact::ROLES)
                    ->query(fn (Builder $query, array $data) => $data['value'] ? $query->role($data['value']) : $query),
            ])
            ->recordActions([EditAction::make(), DeleteAction::make()]);
    }

    public static function getPages(): array
    {
        return ['index' => ManageContacts::route('/')];
    }
}
