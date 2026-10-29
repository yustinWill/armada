/*
  Shared bits for the workshop pages: the sample rows as objects, the moving-average stock run,
  invoices, receivables and payables, open jobs, a grouped table and a dialog.
  Anything marked MOCK-ONLY is made up here because data.js does not have it (listed in the hand-over note).
*/
window.WS = (() => {
  const D = Mock.D, W = D.workshop, esc = Mock.esc;
  const days = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
  const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

  /* masters */
  const items = Mock.rows(W.itemCols, W.items).map(i => ({ ...i, service: i.code.startsWith('SV-') }));
  const item = Object.fromEntries(items.map(i => [i.code, i]));
  const suppliers = W.suppliers.map(([code, name, type]) => ({ code, name, type }));
  const supplier = Object.fromEntries(suppliers.map(s => [s.code, s]));
  const trucks = Object.fromEntries(Mock.rows(D.hauling.truckCols, D.hauling.trucks).map(t => [t.code, t]));
  const custCode = Object.fromEntries(D.hauling.customers.map(([c, n]) => [n, c]));
  const vehicles = Mock.rows(W.vehicleCols, W.vehicles).map(v => {
    const t = trucks[v.code];
    const customer = v.type !== 'Internal' ? { code: custCode[v.owner] || v.owner, name: v.owner, kind: 'ext' }
      : t && !t.own ? { code: 'MTR-' + t.partner.slice(-1), name: t.partner, kind: 'potong' }
      : { code: 'HL', name: 'Armada Hauling', kind: 'ic' };
    const what = v.type === 'Internal' ? (customer.kind === 'potong' ? 'Truk mitra · ' + customer.name : 'Truk hauling') : `${v.type} · ${v.owner}`;
    const driver = D.hauling.trips.find(r => r[1] === v.code)?.[2] || '';
    return { ...v, customer, driver, label: Mock.label(v.code, what) };
  });
  const vehicle = Object.fromEntries(vehicles.map(v => [v.code, v]));
  const mechanics = W.mechanics;
  const drivers = Object.keys(D.people).filter(k => k.startsWith('D-'));

  /* MOCK-ONLY: min stock (the sample has 0 everywhere), base pay, deductions, payments, opening AR/AP, open jobs */
  const MIN = { 'BR-OLI-MSN': 300, 'BR-FILTER-OLI': 20, 'BR-BAN-DLM-11': 40, 'BR-GREASE-TOP-ONE': 12, 'BR-SOLAR': 500, 'BR-KARET-SUSU-DPN': 20, 'BR-BAN-11-TAHU-GLDN-CRWN': 5 };
  const BASE = { 'M-01': 1500000, 'M-02': 1200000, 'M-03': 1500000, 'M-04': 1500000, 'M-05': 1500000 };
  const DEDUCT = { 'M-01': [['Kantin (potong)', 85000]], 'M-03': [['Kantin (potong)', 42000], ['Kasbon', 500000]], 'M-05': [['Kasbon', 1000000]] };
  const PAID = {
    'TA-26139': [['2026-10-05', 3385000]], 'TA-26144': [['2026-10-10', 1000000]], 'TA-26156': [['2026-10-12', 4000000], ['2026-10-26', 2000000]],
    'TA-26087': [['2026-09-20', 1000000]],
    'RJS-SL202609005004': [['2026-10-05', 15000000], ['2026-10-20', 15000000]], '477495': [['2026-10-20', 928541]],
  };
  const OPENING_AR = [{ invoice: 'TA-26087', date: '2026-08-20', vehicle: 'KT 8812 AB', pay: 'h', total: 3250000, opening: true }];
  const OPENING_AP = [{ invoice: 'INV-0812', date: '2026-08-12', supplier: 'SUP-05', pay: 'h', due: '2026-09-11', total: 2400000, opening: true }];
  const today = '2026-09-30'; // the last day with workshop rows: the board and the dashboard treat it as "today"
  const asOf = '2026-10-29'; // aging date
  const OPEN = [
    { invoice: 'TA-26163', vehicle: 'SEM 181', driver: 'D-06', in: '2026-09-30T08:15', complaint: 'Rem bunyi, angin bocor', mechanics: ['M-01'] },
    { invoice: 'TA-26164', vehicle: 'AL 11', driver: 'D-11', in: '2026-09-30T10:40', complaint: 'Lampu kabin mati, cek aki', mechanics: ['M-02'] },
    { invoice: 'TA-26165', vehicle: 'KT 8812 AB', driver: '', in: '2026-09-30T13:05', complaint: 'Ganti oli + filter', mechanics: [] },
    { invoice: 'TA-26166', vehicle: 'AL 03', driver: 'D-09', in: '2026-09-30T14:20', complaint: 'Spring belakang patah', mechanics: [] },
  ];

  /* the period: sample rows exist only for Sep periode 2 */
  const lines = Mock.rows(W.lineCols, W.lines).map((l, i) => ({
    ...l, i, service: l.itemCode.startsWith('SV-'), amount: l.qty * l.price,
    mech: l.mechanics ? l.mechanics.split('+') : [], hpp: null,
  }));
  const purchases = Mock.rows(W.purchaseCols, W.purchases).map(p => ({ ...p, amount: p.qty * p.buy }));
  const inPeriod = p => lines.some(l => l.date >= p.from && l.date <= p.to);
  const want = D.periods.find(p => p.id === Mock.period());
  const period = inPeriod(want) ? want : D.periods.find(inPeriod);
  const periodDays = days(period.from, period.to) + 1;

  /*
    Stock card per part: opening count, then purchases in and sales out by date (in before out on a day).
    Moving average: a purchase re-weights the average; a sale goes out at the current average.
  */
  const moves = {};
  items.filter(i => !i.service).forEach(i => {
    moves[i.code] = [{ date: period.from, doc: 'SALDO AWAL', note: 'Saldo awal (hitung fisik)', qin: i.openingStock, qout: 0, cost: i.buy || null, o: 0 }];
  });
  purchases.forEach(p => moves[p.itemCode]?.push({ date: p.date, doc: p.invoice, note: 'Pembelian · ' + Mock.label(p.supplier, supplier[p.supplier]?.name), qin: p.qty, qout: 0, cost: p.buy, o: 1 }));
  lines.filter(l => !l.service).forEach(l => moves[l.itemCode]?.push({ date: l.date, doc: l.invoice, note: 'Work order · ' + l.vehicle, qin: 0, qout: l.qty, line: l, o: 2 }));
  Object.values(moves).forEach(list => {
    list.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.o - b.o);
    let qty = 0, avg = null;
    list.forEach(m => {
      if (m.qin && m.cost != null) {
        // ponytail: an opening count without a cost takes the first purchase price as its cost; the import must supply opening costs
        if (avg == null && qty > 0) m.guess = true;
        avg = qty <= 0 || avg == null ? m.cost : (qty * avg + m.qin * m.cost) / (qty + m.qin);
      }
      if (m.qout) { m.hpp = avg; if (m.line) m.line.hpp = avg; }
      qty += m.qin - m.qout;
      Object.assign(m, { qty, avg, value: avg == null ? null : qty * avg });
    });
  });
  const stock = items.filter(i => !i.service).map(i => {
    const last = moves[i.code].at(-1), min = i.minStock || MIN[i.code] || 0;
    const status = last.qty < 0 ? ['Minus', 'bad'] : last.qty === 0 ? ['Habis', 'bad'] : last.qty <= min ? ['Menipis', 'warn'] : ['Aman', 'ok'];
    return { ...i, qty: last.qty, avg: last.avg, value: last.value, min, status, low: status[1] !== 'ok', noHpp: last.avg == null, moves: moves[i.code] };
  });

  /* work orders = lines grouped by invoice */
  const invoices = Object.values(lines.reduce((m, l) => {
    const v = m[l.invoice] ||= { invoice: l.invoice, date: l.date, vehicle: l.vehicle, inDate: l.inDate, outDate: l.outDate, pay: l.pay, lines: [] };
    v.lines.push(l);
    if (l.date > v.date) v.date = l.date;
    if (l.inDate < v.inDate) v.inDate = l.inDate;
    if (l.outDate > v.outDate) v.outDate = l.outDate;
    return m;
  }, {})).map(v => {
    const parts = v.lines.filter(l => !l.service), svc = v.lines.filter(l => l.service);
    const known = parts.filter(l => l.hpp != null);
    return {
      ...v, total: v.lines.reduce((s, l) => s + l.amount, 0),
      parts: parts.reduce((s, l) => s + l.amount, 0), services: svc.reduce((s, l) => s + l.amount, 0),
      hpp: known.reduce((s, l) => s + l.qty * l.hpp, 0), hppKnownSales: known.reduce((s, l) => s + l.amount, 0),
      hppMissing: parts.length - known.length,
      mech: [...new Set(svc.flatMap(l => l.mech))], customer: vehicle[v.vehicle].customer,
    };
  }).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : a.invoice < b.invoice ? 1 : -1);

  /* mechanics' service jobs: a shared line splits evenly */
  const jobs = lines.filter(l => l.service).flatMap(l => l.mech.map(m => ({
    mech: m, line: l, invoice: l.invoice, date: l.date, vehicle: l.vehicle, item: l.itemCode, fee: l.amount, share: 1 / l.mech.length,
    shared: l.mech.length > 1, days: days(l.inDate, l.outDate) + 1,
  })));
  const agg = Object.fromEntries(Mock.rows(W.mechanicAggCols, W.mechanicAgg).map(a => [a.code, a]));

  /* receivables and payables, with instalments and Mekari aging buckets */
  const settle = (doc, total) => {
    const paid = (PAID[doc.invoice] || []).reduce((s, p) => s + p[1], 0);
    const overdue = doc.due ? days(doc.due, asOf) : null;
    const bucket = doc.due == null ? 'Settlement' : overdue <= 0 ? 'Belum jatuh tempo' : overdue <= 30 ? '1–30 hari' : overdue <= 60 ? '31–60 hari' : overdue <= 90 ? '61–90 hari' : '> 90 hari';
    return { ...doc, total, paid, left: total - paid, payments: PAID[doc.invoice] || [], overdue, bucket };
  };
  const ar = [...OPENING_AR.map(o => ({ ...o, customer: vehicle[o.vehicle].customer })), ...invoices.filter(v => v.pay !== 'c')]
    .map(v => settle({ invoice: v.invoice, date: v.date, vehicle: v.vehicle, pay: v.pay, customer: v.customer, opening: v.opening, due: v.pay === 'p' ? null : addDays(v.date, 30) }, v.total));
  const purchaseDocs = Object.values(purchases.reduce((m, p) => {
    const d = m[p.invoice] ||= { invoice: p.invoice, date: p.date, supplier: p.supplier, pay: p.pay, due: p.due, lines: [] };
    d.lines.push(p);
    return m;
  }, {})).map(d => ({ ...d, total: d.lines.reduce((s, p) => s + p.amount, 0) }));
  const ap = [...OPENING_AP, ...purchaseDocs.filter(d => d.pay !== 'c')].map(d => settle({ invoice: d.invoice, date: d.date, supplier: d.supplier, pay: d.pay, due: d.pay === 'p' ? null : d.due, opening: d.opening }, d.total));
  const buckets = ['Belum jatuh tempo', '1–30 hari', '31–60 hari', '61–90 hari', '> 90 hari'];

  const pay = code => Mock.chip(...({ c: ['Tunai', 'ok'], h: ['Kredit', 'info'], p: ['Potong', 'warn'] }[code] || [code]));
  const itemLabel = code => Mock.label(code, item[code]?.name);
  const exportTools = '<button class="btn sm" data-toast="Ekspor Excel (mock)">Excel</button><button class="btn sm" data-toast="Ekspor PDF (mock)">PDF</button>';

  /*
    groupTable(el, {cols, rows, group: row -> key, head: (key, rows) -> {colKey: html}, tools, expanded})
    Group rows show the head cells and the sums of `total` columns; a click opens or closes a group.
    Search matches detail rows and group heads, and opens the groups it hits.
  */
  const groupTable = (el, o) => {
    let q = '';
    const open = new Set(o.expanded ? o.rows.map(o.group) : []);
    const text = h => String(h ?? '').replace(/<[^>]+>/g, '').toLowerCase();
    const cell = (c, r) => c.fmt ? c.fmt(r[c.key], r) : esc(r[c.key]);
    const sum = (rows, c) => rows.reduce((s, r) => s + (+r[c.key] || 0), 0);
    const tot = (c, v) => c.fmt ? c.fmt(v, {}) : Mock.n(v);
    el.innerHTML = `<div class="toolbar"><input type="search" placeholder="Cari…" class="grow" aria-label="Cari">${o.tools || ''}</div>` +
      '<div class="table-wrap"><table class="grouped"><thead></thead><tbody></tbody><tfoot></tfoot></table></div>';
    el.querySelector('thead').innerHTML = '<tr>' + o.cols.map(c => `<th class="${c.num ? 'num' : ''}">${esc(c.label)}</th>`).join('') + '</tr>';
    const draw = () => {
      const groups = new Map();
      o.rows.forEach(r => { const k = o.group(r); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
      let html = '', shown = [];
      groups.forEach((rows, k) => {
        const head = o.head(k, rows);
        const headHit = !q || Object.values(head).some(h => text(h).includes(q));
        const hits = headHit ? rows : rows.filter(r => o.cols.some(c => text(cell(c, r)).includes(q)));
        if (!hits.length) return;
        shown.push(...rows);
        const isOpen = open.has(k) || (q && !headHit);
        html += `<tr class="grp ${isOpen ? 'open' : ''}" data-g="${esc(k)}">` + o.cols.map(c =>
          `<td class="${c.num ? 'num' : ''}">${head[c.key] ?? (c.total ? tot(c, sum(rows, c)) : '')}</td>`).join('') + '</tr>';
        if (isOpen) html += hits.map(r => `<tr class="sub">` + o.cols.map(c => `<td class="${c.num ? 'num' : ''}">${cell(c, r) ?? ''}</td>`).join('') + '</tr>').join('');
      });
      el.querySelector('tbody').innerHTML = html || `<tr><td colspan="${o.cols.length}" class="muted">Tidak ada data.</td></tr>`;
      el.querySelector('tfoot').innerHTML = '<tr>' + o.cols.map((c, i) => `<td class="num">${c.total ? tot(c, sum(shown, c)) : i === 0 ? '<span style="float:left">Total</span>' : ''}</td>`).join('') + '</tr>';
    };
    el.addEventListener('click', e => {
      const tr = e.target.closest('tr.grp');
      if (!tr || e.target.closest('a,button,input,select')) return;
      open.has(tr.dataset.g) ? open.delete(tr.dataset.g) : open.add(tr.dataset.g);
      draw();
    });
    el.querySelector('input[type=search]').addEventListener('input', e => { q = e.target.value.toLowerCase(); draw(); });
    draw();
    return { set: rows => { o.rows = rows; draw(); } };
  };

  /* dialog(title, bodyHtml, {save: 'Simpan', onSave(form) -> false keeps it open, wide}) for quick-adds and slips */
  const dialog = (title, body, opt = {}) => {
    const d = document.createElement('dialog');
    d.className = 'ws-dialog' + (opt.wide ? ' wide' : '');
    d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2><div class="body">${body}</div>
      <div class="btns">${opt.extra || ''}<button class="btn" value="cancel" formnovalidate>${opt.save === false ? 'Tutup' : 'Batal'}</button>${opt.save === false ? '' : `<button class="btn primary" value="ok">${esc(opt.save || 'Simpan')}</button>`}</div></form>`;
    document.body.append(d);
    d.addEventListener('close', () => {
      if (d.returnValue === 'ok') (opt.onSave ? opt.onSave(d.querySelector('form')) : Mock.toast('Tersimpan (mock)'));
      d.remove();
    });
    d.showModal();
    return d;
  };

  /* every page: a notice when the chosen period has no workshop rows, and [data-toast] buttons */
  Mock.ready(() => {
    if (period.id !== want.id) document.querySelector('main').insertAdjacentHTML('afterbegin',
      `<div class="notice warn">Data contoh bengkel hanya ada untuk <b>${esc(period.label)}</b>. Halaman ini menampilkan periode itu.</div>`);
    document.addEventListener('click', e => { const b = e.target.closest('[data-toast]'); if (b) { e.preventDefault(); Mock.toast(b.dataset.toast); } });
  });

  return {
    items, item, itemLabel, suppliers, supplier, vehicles, vehicle, mechanics, drivers, trucks,
    lines, purchases, purchaseDocs, invoices, stock, jobs, agg, ar, ap, buckets,
    period, periodDays, today, asOf, open: OPEN, base: BASE, deduct: DEDUCT, split: W.split,
    pay, exportTools, groupTable, dialog, days, addDays,
  };
})();
