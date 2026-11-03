// Go-live: pull one Lark Hauling base (one half-month period) into a JSON file for
// `php artisan golive:import-lark-hauling <file>...` (user, 2026-11-03: import the trip and fuel history).
// The mapping to armada is in docs/golive/LARK_HAULING.md.
//
// Open the base in the browser (e.g. "Houling September Periode 2"), open the developer console, paste this whole
// file and press Enter. It reads the tables straight from Lark (not the screen, so filters, hidden rows and hidden
// columns don't matter) and downloads lark-<base>.json. Repeat for every period's base.
//
// Only typed-in values are taken: Lark computes its formulas (PENDAPATAN, JARAK, Upah Driver) in the browser, so the
// import recomputes them from the same base's masters, the way Lark does. Every row keeps its Lark record id, so an
// import can be re-run without duplicates and any armada row traced back to its Lark row.
(async () => {
  const token = location.pathname.split('/base/')[1]?.split(/[/?]/)[0]
  if (!token) throw new Error('Buka dulu base Lark-nya (alamat …/base/<kode>).')
  const unzip = async b64 => {
    const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0))
    return JSON.parse(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).text())
  }
  const get = async query => {
    const r = await fetch(`/space/api/v1/bitable/${token}/clientvars?${query}`, { credentials: 'include' }).then(r => r.json())
    if (r.code !== 0) throw new Error(`Lark menolak: ${r.msg}`)
    return r.data
  }

  const meta = await get('needBase=true')
  const base = typeof meta.base === 'string' ? await unzip(meta.base) : meta.base
  const ids = Object.fromEntries(Object.entries(base.blockInfos).map(([id, b]) => [b.name?.trim(), id]))
  const zone = meta.timeZone || 'Asia/Jakarta'
  const day = ms => (ms ? new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(new Date(ms)) : null) // YYYY-MM-DD in the base's zone
  const str = v => (v == null ? null : String(v).trim() || null)

  // one table: rows of { id: Lark record id, field name: plain value }, options as their names, text as one string
  const table = async name => {
    if (!ids[name]) throw new Error(`Tabel "${name}" tidak ada di base ini.`)
    const data = await get(`tableID=${ids[name]}&recordLimit=2000&needBase=false`)
    const t = typeof data.table === 'string' ? await unzip(data.table) : data.table
    const rows = Object.entries(t.recordMap)
    if (rows.length !== t.meta.recordsNum) throw new Error(`"${name}": terbaca ${rows.length} dari ${t.meta.recordsNum} baris.`)
    const fields = Object.entries(t.fieldMap)
    const plain = (f, v) => {
      if (v == null) return null
      if (Array.isArray(v)) return v.map(x => x?.text ?? x?.name ?? x).join('').trim() || null
      const option = f.property?.options?.find(o => o.id === v)
      return option ? option.name : v
    }
    return rows.map(([id, r]) => ({ id, ...Object.fromEntries(fields.map(([fid, f]) => [f.name.trim(), plain(f, r[fid]?.value)])) }))
  }

  const out = {
    base: base.name, token, zone, extracted_at: new Date().toISOString(),
    pits: (await table('Master Tambang')).map(r => ({ id: r.id, code: str(r['Kode Tambang']), name: str(r['Nama Tambang']) })),
    ports: (await table('Master Pelabuhan')).map(r => ({ id: r.id, code: str(r['Kode Pelabuhan']), name: str(r['Nama Pelabuhan']) })),
    routes: (await table('Master Ritase')).map(r => ({ id: r.id, code: str(r['Kode Ritase']), pit: str(r['Kode Tambang']), port: str(r['Kode Pelabuhan']), km: r['Jarak'] == null ? null : Number(r['Jarak']) })),
    liters: (await table('Master Liter')).map(r => ({ id: r.id, route: str(r['KODE RITASE']), liters: r['LITER PENGISIAN'] })),
    trucks: (await table('Master Mobil')).map(r => ({ id: r.id, code: str(r['Kode Mobil']), owner: str(r['Nama Costumer']) })),
    drivers: (await table('Master Driver')).map(r => ({ id: r.id, code: str(r['Kode Driver']), name: str(r['Nama Driver']), phone: str(r['No HP']) })),
    wages: (await table('Master Upah')).map(r => ({ id: r.id, route: str(r['Kode Ritase']), truck: str(r['Kode Mobil']), amount: r['Upah'] })),
    prices: (await table('Master Harga Liter')).map(r => ({ id: r.id, place: str(r['Pemilik Solar']), price: r['Harga Jual'] })),
    trips: (await table('Perhitungan Houling (Harian)')).map(r => ({
      id: r.id, do: str(r['NO DO']), skb: str(r['NO SKB']), date: day(r['Tanggal Berangkat']),
      route: str(r['KODE RITASE']), truck: str(r['Kode Mobil']), driver: str(r['Kode Driver']), kg: r['Tonase (KG)'], rate: r['Upah Angkut'],
    })),
    fuel: (await table('Solar')).map(r => ({ id: r.id, do: str(r['NO DO']), place: str(r['Tempat Pengisian Solar']), liters: r['Pengisian Solar'], time: str(r['Jam Pengisian']) })),
  }

  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' })),
    download: `lark-${base.name.replace(/[^\w-]+/g, '-')}.json`,
  })
  a.click()
  console.log(`${base.name}: ${out.trips.length} ritase, ${out.fuel.length} pengisian solar, ${out.trucks.length} truk, ${out.drivers.length} sopir, ${out.routes.length} rute`)
  return out
})()
