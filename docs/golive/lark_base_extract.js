// Go-live: pull EVERY table of one Lark base (Workshop, Kantin, or any other) into lark-<base>.json, for reading and
// for imports to come (user, 2026-11-04). Hauling has its own shaped extract, lark_hauling_extract.js.
//
// Open the base in the browser, open the developer console, paste this whole file and press Enter.
//
// Each table becomes { fields: [{ name, type }], rows: [{ id, <field>: value }] }:
// - Every row keeps its Lark record id, so an import can be re-run without duplicates and traced back.
// - Options come as their names; dates as YYYY-MM-DD in the base's zone; text as one string; links as the linked
//   records' ids; people as their names.
// - Formulas and lookups (types 19, 20) are left out: Lark computes them in the browser, so the API has no values.
//   An import recomputes them from the typed values.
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
  const zone = meta.timeZone || 'Asia/Jakarta'
  const day = ms => new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(new Date(ms))
  const COMPUTED = [19, 20]
  const DATES = [5, 1001, 1002]
  const value = (f, v) => {
    if (v == null) return null
    if (DATES.includes(f.type)) return typeof v === 'number' ? day(v) : v
    if (f.property?.options) {
      const name = id => f.property.options.find(o => o.id === id)?.name ?? id
      return Array.isArray(v) ? v.map(name) : name(v)
    }
    if (v.users) return v.users.map(u => u.name).join(', ')
    if (Array.isArray(v)) {
      if (v.every(x => typeof x === 'string')) return v // link: the linked record ids
      if (v.some(x => x?.attachmentToken || x?.fileToken)) return v.map(x => x.name).join(', ') // attachments: names only
      return v.map(x => x?.text ?? x?.name ?? x?.link ?? '').join('').trim() || null
    }
    if (typeof v === 'object') return v.text ?? v.name ?? JSON.stringify(v)
    return v
  }

  const tables = {}
  for (const [id, info] of Object.entries(base.blockInfos)) {
    if (!id.startsWith('tbl')) continue // dashboards and workflows hold no records
    const data = await get(`tableID=${id}&recordLimit=3000&needBase=false`)
    const t = typeof data.table === 'string' ? await unzip(data.table) : data.table
    const records = Object.entries(t.recordMap)
    if (records.length !== t.meta.recordsNum) throw new Error(`"${info.name}": terbaca ${records.length} dari ${t.meta.recordsNum} baris.`)
    const fields = Object.entries(t.fieldMap).filter(([, f]) => !COMPUTED.includes(f.type))
    tables[info.name?.trim() || id] = {
      fields: fields.map(([, f]) => ({ name: f.name.trim(), type: f.type })),
      rows: records.map(([rid, r]) => ({ id: rid, ...Object.fromEntries(fields.map(([fid, f]) => [f.name.trim(), value(f, r[fid]?.value)])) })),
    }
  }

  const out = { base: base.name, token, zone, extracted_at: new Date().toISOString(), tables }
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' })),
    download: `lark-${base.name.replace(/[^\w-]+/g, '-')}.json`,
  })
  a.click()
  console.log(base.name, Object.fromEntries(Object.entries(tables).map(([n, t]) => [n, t.rows.length])))
  return out
})()
