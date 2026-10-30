<?php

namespace App\Support;

use InvalidArgumentException;
use SimpleXMLElement;
use ZipArchive;

/**
 * Just enough Excel for the one-time go-live import from Lark, with no library: an .xlsx is a zip of XML.
 * Reads the first sheet, or a .csv (comma or semicolon).
 * ponytail: dates come back as Excel serial numbers; add a library if an import ever needs them.
 */
class Spreadsheet
{
    private const RELATIONSHIPS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

    /** @return array<int, array<int, string|float|null>> rows keyed by their Excel row number, cells by column (0 = A) */
    public static function read(string $path, string $extension): array
    {
        return in_array(strtolower($extension), ['csv', 'txt'], true) ? self::csv($path) : self::xlsx($path);
    }

    private static function xlsx(string $path): array
    {
        $zip = new ZipArchive;
        if ($zip->open($path) !== true || ($book = $zip->getFromName('xl/workbook.xml')) === false) {
            throw new InvalidArgumentException('Berkas bukan Excel (.xlsx) yang bisa dibaca.');
        }
        $shared = [];
        if (($strings = $zip->getFromName('xl/sharedStrings.xml')) !== false) {
            foreach (simplexml_load_string($strings)->si as $si) {
                $shared[] = self::text($si);
            }
        }

        $rows = [];
        foreach (simplexml_load_string($zip->getFromName(self::firstSheet($zip, $book)))->sheetData->row as $row) {
            $cells = [];
            foreach ($row->c as $c) {
                $value = match ((string) $c['t']) {
                    's' => $shared[(int) $c->v] ?? null,
                    'inlineStr' => self::text($c->is),
                    'str', 'b', 'e' => (string) $c->v,
                    default => (string) $c->v === '' ? null : (float) (string) $c->v,
                };
                $cells[self::column((string) $c['r'])] = is_string($value) && trim($value) === '' ? null : $value;
            }
            $rows[(int) $row['r']] = $cells ? array_replace(array_fill(0, max(array_keys($cells)) + 1, null), $cells) : [];
        }

        return $rows;
    }

    private static function firstSheet(ZipArchive $zip, string $book): string
    {
        $id = (string) simplexml_load_string($book)->sheets->sheet[0]->attributes(self::RELATIONSHIPS)['id'];
        foreach (simplexml_load_string($zip->getFromName('xl/_rels/workbook.xml.rels'))->Relationship as $rel) {
            if ((string) $rel['Id'] === $id) {
                $target = (string) $rel['Target'];

                return str_starts_with($target, '/') ? ltrim($target, '/') : 'xl/'.$target;
            }
        }
        throw new InvalidArgumentException('Sheet pertama tidak ditemukan di berkas Excel.');
    }

    /** A shared or inline string: plain <t>, or rich text runs <r><t>. */
    private static function text(SimpleXMLElement $node): string
    {
        if (isset($node->t)) {
            return (string) $node->t;
        }
        $text = '';
        foreach ($node->r as $run) {
            $text .= (string) $run->t;
        }

        return $text;
    }

    /** "AB12" → 27. */
    private static function column(string $ref): int
    {
        $n = 0;
        foreach (str_split(preg_replace('/\d/', '', $ref)) as $letter) {
            $n = $n * 26 + ord(strtoupper($letter)) - 64;
        }

        return $n - 1;
    }

    private static function csv(string $path): array
    {
        $text = preg_replace('/^\xEF\xBB\xBF/', '', (string) file_get_contents($path));
        $first = strtok($text, "\n");
        $delimiter = substr_count($first, ';') > substr_count($first, ',') ? ';' : ','; // Excel in Bahasa saves CSV with ;
        $rows = [];
        foreach (preg_split('/\r\n|\n|\r/', $text) as $n => $line) {
            if ($line !== '') {
                $rows[$n + 1] = array_map(fn ($v) => trim($v) === '' ? null : $v, str_getcsv($line, $delimiter, '"', ''));
            }
        }

        return $rows;
    }
}
