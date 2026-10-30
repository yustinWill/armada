<?php

namespace App\Support;

use InvalidArgumentException;
use SimpleXMLElement;
use ZipArchive;

/**
 * Just enough Excel for the import templates, with no library: an .xlsx is a zip of XML. Reads the first sheet
 * (or a .csv, comma or semicolon) and writes one plain sheet.
 * ponytail: no styles, dates come back as Excel serial numbers; add a library if a template ever needs either.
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

    /** One sheet named $title from $rows (strings and numbers; null = empty), as .xlsx bytes. */
    public static function write(string $title, array $rows): string
    {
        $esc = fn ($v) => htmlspecialchars((string) $v, ENT_XML1 | ENT_QUOTES);
        $xmlRows = '';
        foreach (array_values($rows) as $r => $row) {
            $cells = '';
            foreach (array_values($row) as $c => $v) {
                $ref = self::letters($c).($r + 1);
                $cells .= match (true) {
                    $v === null => '',
                    is_int($v) || is_float($v) => "<c r=\"{$ref}\"><v>{$v}</v></c>",
                    default => "<c r=\"{$ref}\" t=\"inlineStr\"><is><t xml:space=\"preserve\">{$esc($v)}</t></is></c>",
                };
            }
            $xmlRows .= '<row r="'.($r + 1).'">'.$cells.'</row>';
        }

        $files = [
            '[Content_Types].xml' => '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
            '_rels/.rels' => '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
            'xl/workbook.xml' => '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="'.self::RELATIONSHIPS.'"><sheets><sheet name="'.$esc(mb_substr($title, 0, 31)).'" sheetId="1" r:id="rId1"/></sheets></workbook>',
            'xl/_rels/workbook.xml.rels' => '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
            'xl/worksheets/sheet1.xml' => '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="24" customWidth="1"/><col min="2" max="2" width="40" customWidth="1"/><col min="3" max="20" width="14" customWidth="1"/></cols><sheetData>'.$xmlRows.'</sheetData></worksheet>',
        ];
        $path = tempnam(sys_get_temp_dir(), 'xlsx');
        $zip = new ZipArchive;
        $zip->open($path, ZipArchive::OVERWRITE);
        foreach ($files as $name => $xml) {
            $zip->addFromString($name, $xml);
        }
        $zip->close();
        $bytes = file_get_contents($path);
        unlink($path);

        return $bytes;
    }

    private static function letters(int $column): string
    {
        $s = '';
        for ($n = $column + 1; $n > 0; $n = intdiv($n - 1, 26)) {
            $s = chr(65 + ($n - 1) % 26).$s;
        }

        return $s;
    }
}
