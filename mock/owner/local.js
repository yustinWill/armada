/*
  Owner-only numbers that mock/base has no helper for yet: truck signals, cross-company AR/AP,
  the deduction ledger, the workshop/kantin period summaries and the monthly P&L.
  Truck figures always come from Mock.calc.truckPL. Everything else is derived from DATA here.
  Mock assumptions (listed in the hand-over note) are marked ASSUME.
*/
window.Owner = (() => {
  const M = window.Mock, D = window.DATA, H = D.hauling, W = D.workshop, K = D.kantin;
  const ASOF = '2026-10-29';                                   // ASSUME: aging is "per hari ini"
  const TERMS = 14;                                            // ASSUME: invoice terms, days
  const CUSTOMER_OF_ROUTE = { 'RTS-01-PLB': 'CS-01', 'RTS-02-PLB': 'CS-01', 'RTS-03-PLB': 'CS-02', 'RTS-04-PLB': 'CS-03', 'RTS-05-PLB': 'CS-03' }; // ASSUME: trips carry no customer
  const PAID = { '2026-09-P2|CS-01': 1, '2026-09-P2|CS-02': 0.5 }; // ASSUME: share of a hauling invoice already paid
  const MECHANIC_NAMES = Object.fromEntries(W.mechanics.map(m => [D.people[m], m]));
  const employerOf = k => MECHANIC_NAMES[D.people[k]] ? 'WS' : 'HL'; // ASSUME: kantin customers who aren't mechanics are hauling staff

  const dayMs = 864e5;
  const addDays = (iso, n) => new Date(new Date(iso + 'T00:00:00Z').getTime() + n * dayMs).toISOString().slice(0, 10);
  const daysLate = due => Math.round((new Date(ASOF) - new Date(due)) / dayMs);
  const yymm = iso => iso.slice(2, 4) + iso.slice(5, 7);
  const co = id => D.companies.find(c => c.id === id) || { id, name: id, short: id };
  const periodOf = iso => D.periods.find(p => iso >= p.from && iso <= p.to);
  const periodShort = pid => D.periods.find(p => p.id === pid).label.split(' · ')[0];
  const has = pid => pid === '2026-09-P2';                     // workshop and kantin sheets cover Sep P2 only
  const sum = (list, k) => list.reduce((s, r) => s + (typeof k === 'function' ? k(r) : +r[k] || 0), 0);
  const truck = Object.fromEntries(M.rows(H.truckCols, H.trucks).map(t => [t.code, t]));
  const isOwnTruck = code => truck[code]?.own === 1;
  const isPartnerTruck = code => truck[code]?.own === 0;

  /* ---------- trucks: both periods, lifetime, signal ---------- */
  const pl = Object.fromEntries(D.periods.map(p => [p.id, M.calc.truckPL(p.id)]));
  const trucks = () => {
    const ids = D.periods.map(p => p.id);
    const codes = [...new Set(ids.flatMap(id => pl[id].map(r => r.truck)))];
    return codes.map(code => {
      const by = Object.fromEntries(ids.map(id => [id, pl[id].find(r => r.truck === code) || null]));
      const profits = ids.map(id => by[id]?.profit ?? 0);
      const lifetime = sum(profits, v => v);
      const last = profits[profits.length - 1], prev = profits[profits.length - 2] ?? 0;
      const trend = last - prev;
      const t = truck[code] || {};
      const sellWord = t.own ? 'Jual' : 'Lepas mitra';
      let signal, kind, reason;
      if (lifetime < 0 && trend <= 0) [signal, kind, reason] = [sellWord, 'bad', `Rugi kumulatif ${M.rp(lifetime)} dan tren tidak membaik`];
      else if (lifetime < 0) [signal, kind, reason] = ['Pantau', 'warn', `Rugi kumulatif ${M.rp(lifetime)}, tapi naik ${M.rp(trend)} dari periode lalu`];
      else if (last < 0) [signal, kind, reason] = ['Pantau', 'warn', `Rugi ${M.rp(last)} di periode terakhir`];
      else if (prev > 0 && trend < -0.4 * prev) [signal, kind, reason] = ['Pantau', 'warn', `Laba turun ${M.pct(-trend / prev)} dari periode lalu`];
      else [signal, kind, reason] = ['Pertahankan', 'ok', `Laba kumulatif ${M.rp(lifetime)}, tren ${trend >= 0 ? 'naik' : 'turun tipis'}`];
      return { truck: code, own: !!t.own, partner: t.partner, by, profits, lifetime, trend, signal, kind, reason, leasingLeft: t.leasingLeft, dpLeft: t.dpLeft };
    });
  };
  const idleTrucks = pid => Object.keys(truck).filter(c => !pl[pid].some(r => r.truck === c));

  /* ---------- workshop and kantin period summaries ---------- */
  const wsItems = Object.fromEntries(M.rows(W.itemCols, W.items).map(i => [i.code, i]));
  const wsLines = M.rows(W.lineCols, W.lines).map(l => ({ ...l, amount: l.qty * l.price, service: l.itemCode.startsWith('SV-'), cost: l.itemCode.startsWith('SV-') ? 0 : (wsItems[l.itemCode]?.buy || 0) * l.qty }));
  const wsPurch = M.rows(W.purchaseCols, W.purchases).map(p => ({ ...p, amount: p.qty * p.buy }));
  const wstaFuel = pid => sum(M.rows(H.aggCols, H.byTruck).filter(r => r.period === pid), 'fuelWstaL') * H.fuelPrice.wsta;
  const workshop = pid => {
    if (!has(pid)) return null;
    const parts = wsLines.filter(l => !l.service), services = wsLines.filter(l => l.service);
    const fuelToHauling = wstaFuel(pid);
    const sales = sum(wsLines, 'amount') + fuelToHauling;
    const hpp = sum(parts, 'cost');
    const noCost = parts.filter(l => !l.cost);
    const commission = sum(M.rows(W.mechanicAggCols, W.mechanicAgg), 'feeShare');
    const items = Object.values(wsItems);
    const stock = sum(items, i => i.buy * i.openingStock) + sum(wsPurch, 'amount') - hpp;
    return {
      parts: sum(parts, 'amount'), services: sum(services, 'amount'), fuelToHauling, sales, hpp, margin: sales - hpp, commission,
      noCostLines: noCost.length, noCostAmount: sum(noCost, 'amount'), stock, itemsNoBuy: items.filter(i => !i.buy).length, itemCount: items.length,
      icParts: sum(wsLines.filter(l => isOwnTruck(l.vehicle) && !l.service), 'amount'),
      icServices: sum(wsLines.filter(l => isOwnTruck(l.vehicle) && l.service), 'amount'),
    };
  };
  const ktItems = Object.fromEntries(M.rows(K.itemCols, K.items).map(i => [i.code, i]));
  const ktSales = M.rows(K.saleCols, K.sales).map(s => ({ ...s, amount: s.lines.reduce((a, [c, q]) => a + q * (ktItems[c]?.sell || 0), 0) }));
  const kantin = pid => {
    if (!has(pid)) return null;
    const daily = M.rows(K.dailyCols, K.daily);
    const items = Object.values(ktItems);
    const sales = sum(daily, 'amount'), hpp = sum(daily, 'hpp');
    const purchases = sum(M.rows(K.purchaseCols, K.purchases), p => p.qty * p.buy);
    return {
      sales, hpp, margin: sales - hpp, tx: sum(daily, 'sales'), days: daily.length, purchases,
      stock: sum(items, i => i.buy * i.openingStock) + purchases - hpp,
      buyOverSell: items.filter(i => i.buy > i.sell), itemCount: items.length,
    };
  };

  /* ---------- AR / AP across companies ---------- */
  // row: {company, side 'AR'|'AP', contact, contactLabel, doc, date, due, amount, paid, open, ic, late}
  const arap = () => {
    const out = [], push = r => { r.open = r.amount - (r.paid || 0); r.late = daysLate(r.due); if (r.open > 0) out.push(r); };
    const n = {};
    const num = (prefix, iso) => { const k = prefix + yymm(iso); n[k] = (n[k] || 0) + 1; return `${prefix}-${yymm(iso)}-${String(n[k]).padStart(4, '0')}`; };
    const cust = Object.fromEntries(H.customers);
    // Hauling invoices: one per customer per period
    D.periods.forEach(p => {
      const by = {};
      M.rows(H.aggCols, H.byRoute).filter(r => r.period === p.id).forEach(r => { const c = CUSTOMER_OF_ROUTE[r.key]; by[c] = (by[c] || 0) + r.income; });
      const date = addDays(p.to, 1);
      Object.entries(by).forEach(([c, amount]) => push({ company: 'HL', side: 'AR', contact: c, contactLabel: M.label(c, cust[c]), doc: num('INV', date), date, due: addDays(date, TERMS), amount, paid: amount * (PAID[p.id + '|' + c] || 0) }));
    });
    // Workshop credit jobs on own hauling trucks: workshop AR and the hauling bill, both sides
    const jobs = {};
    wsLines.filter(l => l.pay === 'h' && isOwnTruck(l.vehicle)).forEach(l => { (jobs[l.invoice] ||= { date: l.date, vehicle: l.vehicle, amount: 0 }).amount += l.amount; });
    Object.entries(jobs).forEach(([doc, j]) => {
      const due = addDays(j.date, TERMS), note = `Truk ${j.vehicle}`;
      push({ company: 'WS', side: 'AR', contact: 'HL', contactLabel: M.label('HL', co('HL').name), doc, date: j.date, due, amount: j.amount, ic: true, note });
      push({ company: 'HL', side: 'AP', contact: 'WS', contactLabel: M.label('WS', co('WS').name), doc, date: j.date, due, amount: j.amount, ic: true, note });
    });
    // WSTA fuel to hauling trucks: one invoice per period
    D.periods.forEach(p => {
      const amount = wstaFuel(p.id);
      if (!amount) return;
      const date = p.to, doc = num('BBM', date), due = addDays(date, TERMS), note = 'Solar WSTA';
      push({ company: 'WS', side: 'AR', contact: 'HL', contactLabel: M.label('HL', co('HL').name), doc, date, due, amount, ic: true, note });
      push({ company: 'HL', side: 'AP', contact: 'WS', contactLabel: M.label('WS', co('WS').name), doc, date, due, amount, ic: true, note });
    });
    // Workshop purchases on credit
    const sup = Object.fromEntries(W.suppliers.map(s => [s[0], s[1]]));
    const bills = {};
    wsPurch.filter(p => p.pay === 'h').forEach(p => { (bills[p.invoice] ||= { date: p.date, due: p.due, supplier: p.supplier, amount: 0 }).amount += p.amount; });
    Object.entries(bills).forEach(([doc, b]) => push({ company: 'WS', side: 'AP', contact: b.supplier, contactLabel: M.label(b.supplier, sup[b.supplier]), doc, date: b.date, due: b.due, amount: b.amount }));
    // Partner settlements payable (positive net only; a negative one carries forward)
    D.periods.forEach(p => {
      const by = {};
      pl[p.id].filter(r => !r.own).forEach(r => { by[r.partner] = (by[r.partner] || 0) + r.net; });
      Object.entries(by).filter(([, v]) => v > 0).forEach(([partner, amount]) => push({ company: 'HL', side: 'AP', contact: partner, contactLabel: partner, doc: num('STL', p.to), date: p.to, due: addDays(p.to, 7), amount, note: `Settlement ${periodShort(p.id)}` }));
    });
    // Kantin sales on credit
    ktSales.filter(s => s.pay === 'h').forEach(s => push({ company: 'KT', side: 'AR', contact: s.customer, contactLabel: M.label(s.customer), doc: 'KS-' + s.no, date: s.date, due: addDays(s.date, TERMS), amount: s.amount }));
    return out;
  };
  const AGES = [['Belum jatuh tempo', l => l <= 0], ['1–30 hari', l => l > 0 && l <= 30], ['31–60 hari', l => l > 30 && l <= 60], ['61–90 hari', l => l > 60 && l <= 90], ['> 90 hari', l => l > 90]];

  /* ---------- deduction ledger (potong) ---------- */
  // row: {debtor, debtorLabel, kind, company (who is owed), doc, date, amount, nettedIn, nettedBy (company running it), status, kindChip}
  const potongan = () => {
    const out = [];
    const partnerNet = {};
    D.periods.forEach(p => pl[p.id].filter(r => !r.own).forEach(r => { partnerNet[p.id + '|' + r.partner] = (partnerNet[p.id + '|' + r.partner] || 0) + r.net; }));
    const jobs = {};
    wsLines.filter(l => l.pay === 'p').forEach(l => { (jobs[l.invoice] ||= { date: l.date, vehicle: l.vehicle, amount: 0 }).amount += l.amount; });
    Object.entries(jobs).forEach(([doc, j]) => {
      const partner = truck[j.vehicle]?.partner || j.vehicle, pid = periodOf(j.date).id;
      const net = partnerNet[pid + '|' + partner] ?? 0;
      out.push({ debtor: partner, debtorLabel: partner, kind: 'Mitra truk', company: 'WS', doc, date: j.date, amount: j.amount, note: `Servis/sparepart truk ${j.vehicle}`,
        nettedIn: `Settlement ${partner} · ${periodShort(pid)}`, nettedBy: 'HL', settled: net >= 0,
        status: net >= 0 ? 'Dinetto' : `Terbawa (settlement ${M.rp(net)})` });
    });
    ktSales.filter(s => s.pay === 'p').forEach(s => {
      const pid = periodOf(s.date).id, emp = employerOf(s.customer);
      out.push({ debtor: s.customer, debtorLabel: M.label(s.customer), kind: emp === 'WS' ? 'Mekanik' : 'Staf', company: 'KT', doc: 'KS-' + s.no, date: s.date, amount: s.amount, note: 'Belanja kantin',
        nettedIn: `Slip gaji · ${periodShort(pid)}`, nettedBy: emp, settled: true, status: 'Dinetto' });
    });
    return out;
  };

  /* ---------- monthly P&L, Mekari layout ---------- */
  const MONTHS = [['2026-09', 'Sep 2026'], ['2026-10', 'Okt 2026']];
  const periodsIn = ym => D.periods.filter(p => p.from.startsWith(ym));
  // returns {pendapatan:[[label, v]], hpp:[[label, v]], beban:[[label, v]], notes:[]}
  const pnl = (company, ym) => {
    const pids = periodsIn(ym).map(p => p.id);
    if (company === 'HL') {
      const rows = pids.flatMap(id => pl[id]);
      const partner = rows.filter(r => !r.own);
      return {
        pendapatan: [['Pendapatan angkutan', sum(rows, 'income')]],
        hpp: [['Upah sopir', sum(rows, 'driverWage')], ['Solar', sum(rows, 'fuel')], ['Biaya bengkel', sum(rows, 'workshop')]],
        beban: [['Leasing truk', sum(rows, 'leasing')], ['Bagian mitra (settlement)', sum(partner, 'profit')]],
      };
    }
    if (company === 'WS') {
      const s = pids.map(workshop).filter(Boolean);
      return {  // the WSTA fuel sale comes from the hauling fuel claims, so it exists even where the workshop sheet doesn't
        pendapatan: [['Penjualan sparepart', sum(s, 'parts')], ['Jasa servis', sum(s, 'services')], ['Penjualan solar ke Hauling', sum(pids, wstaFuel)]],
        hpp: [['HPP sparepart (yang punya harga beli)', sum(s, 'hpp')], ['HPP solar', 0]],
        beban: [['Komisi mekanik', sum(s, 'commission')], ['Gaji staf', 0]],
      };
    }
    const s = pids.map(kantin).filter(Boolean);
    return {
      pendapatan: [['Penjualan kantin', sum(s, 'sales')]],
      hpp: [['HPP barang', sum(s, 'hpp')]],
      beban: [['Gaji staf', 0]],
    };
  };
  // intercompany to eliminate in the consolidated view, per month
  const intercompany = ym => {
    const pids = periodsIn(ym).map(p => p.id);
    const ws = pids.map(workshop).filter(Boolean);
    const parts = sum(ws, 'icParts'), services = sum(ws, 'icServices'), fuel = sum(pids, wstaFuel);
    const hlWorkshop = sum(pids.flatMap(id => pl[id]).filter(r => r.own), 'workshop'); // the hauling side as truckPL sees it
    return { parts, services, fuel, total: parts + services + fuel, hlWorkshop };
  };

  /* ---------- small UI bits ---------- */
  const exportTools = '<button class="btn sm" onclick="Mock.toast(\'Ekspor Excel (mock)\')">Excel</button> <button class="btn sm" onclick="Mock.toast(\'Ekspor PDF (mock)\')">PDF</button>';
  const signed = v => `<span style="color:var(${v < 0 ? '--ar-bad-fg' : '--ar-ink'})">${M.rp(v)}</span>`;
  const trendCell = v => `<span style="color:var(${v < 0 ? '--ar-bad-fg' : '--ar-ok-fg'})">${v < 0 ? '▼' : '▲'} ${M.rp(Math.abs(v))}</span>`;
  const truckLink = code => `<a href="truk.html?t=${encodeURIComponent(code)}">${M.esc(code)}</a>`;

  /*
    groupTable(el, {cols:[{key,label,num,fmt}], groups:[{label, rows, note}], search, tools})
    Mekari-style: a group row with its subtotals (click to fold), its lines under it, a grand total.
  */
  const groupTable = (el, opt) => {
    let q = '';
    const shut = new Set();
    el.innerHTML = `<div class="toolbar"><input type="search" placeholder="Cari…" class="grow" aria-label="Cari">${opt.tools || ''}</div>` +
      '<div class="table-wrap"><table class="grouped"><thead></thead><tbody></tbody><tfoot></tfoot></table></div>';
    const text = r => opt.cols.map(c => String(c.fmt ? c.fmt(r[c.key], r) : r[c.key] ?? '').replace(/<[^>]+>/g, '')).join(' ').toLowerCase();
    const totals = rows => opt.cols.map((c, i) => c.num ? `<td class="num">${(c.fmt || M.n)(sum(rows, c.key), {})}</td>` : (i ? '<td></td>' : ''));
    const draw = () => {
      el.querySelector('thead').innerHTML = '<tr>' + opt.cols.map(c => `<th class="${c.num ? 'num' : ''}">${M.esc(c.label)}</th>`).join('') + '</tr>';
      const shown = opt.groups.map(g => ({ ...g, rows: !q || g.label.toLowerCase().includes(q) ? g.rows : g.rows.filter(r => text(r).includes(q)) })).filter(g => g.rows.length);
      el.querySelector('tbody').innerHTML = shown.map((g, gi) => {
        const open = !shut.has(g.label);
        return `<tr class="grp" data-g="${M.esc(g.label)}"><td><span class="caret">${open ? '▾' : '▸'}</span> ${g.html || M.esc(g.label)} <span class="muted">· ${g.rows.length}</span></td>${totals(g.rows).slice(1).join('')}</tr>` +
          (open ? g.rows.map(r => '<tr class="line">' + opt.cols.map(c => `<td class="${c.num ? 'num' : ''}">${c.fmt ? c.fmt(r[c.key], r) : M.esc(r[c.key])}</td>`).join('') + '</tr>').join('') : '');
      }).join('') || `<tr><td colspan="${opt.cols.length}" class="muted">Tidak ada data.</td></tr>`;
      const all = shown.flatMap(g => g.rows);
      el.querySelector('tfoot').innerHTML = `<tr><td>Total</td>${totals(all).slice(1).join('')}</tr>`;
    };
    el.onclick = e => {  // onclick, not addEventListener: a page may redraw into the same element
      const g = e.target.closest('tr.grp');
      if (!g || e.target.closest('a')) return;
      shut.has(g.dataset.g) ? shut.delete(g.dataset.g) : shut.add(g.dataset.g);
      draw();
    };
    el.querySelector('input[type=search]').addEventListener('input', e => { q = e.target.value.toLowerCase(); draw(); });
    draw();
  };

  /* hbars(rows:[{label, values:[...]}], series:[...]) -> inline SVG, one bar per series per row, zero line in the middle */
  const hbars = (rows, series) => {
    const rowH = 12 * series.length + 10, w = 640, lw = 70, vals = rows.flatMap(r => r.values);
    const lo = Math.min(...vals, 0), hi = Math.max(...vals, 0);
    const scale = (w - lw - 4) / (hi - lo || 1), zero = lw + -lo * scale;
    const colors = ['var(--ar-line-strong)', 'var(--ar-accent)'];
    const h = rows.length * rowH + 24;
    return `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Grafik laba per truk" style="font-size:11px;max-width:${w}px">
      ${series.map((s, i) => `<rect x="${lw + i * 120}" y="2" width="10" height="10" fill="${colors[i]}" rx="2"/><text x="${lw + i * 120 + 14}" y="11" fill="var(--ar-muted)">${M.esc(s)}</text>`).join('')}
      ${rows.map((r, ri) => {
        const y = 22 + ri * rowH;
        return `<text x="${lw - 6}" y="${y + rowH / 2}" text-anchor="end" fill="var(--ar-ink-2)">${M.esc(r.label)}</text>` +
          r.values.map((v, i) => `<rect x="${v < 0 ? zero + v * scale : zero}" y="${y + 3 + i * 12}" width="${Math.max(1, Math.abs(v) * scale)}" height="10" rx="2" fill="${v < 0 ? 'var(--ar-bad-fg)' : colors[i]}" opacity="${v < 0 && i === 0 ? .55 : 1}"><title>${M.esc(r.label)} · ${M.esc(series[i])}: ${M.rp(v)}</title></rect>`).join('');
      }).join('')}
      <line x1="${zero}" x2="${zero}" y1="18" y2="${h}" stroke="var(--ar-line-strong)"/>
    </svg>`;
  };

  const css = `
    table.grouped tr.grp td { background: var(--ar-hover); font-weight: 600; cursor: pointer; }
    table.grouped tr.line td:first-child { padding-left: calc(var(--ar-space-5) + var(--ar-space-4)); }
    table.grouped .caret { display: inline-block; width: 1em; color: var(--ar-muted); }
    .att h2 { display: flex; align-items: center; gap: var(--ar-space-2); }
    .att ul { margin: 0; padding: 0; list-style: none; }
    .att li { display: flex; justify-content: space-between; gap: var(--ar-space-3); padding: var(--ar-space-1) 0; border-bottom: 1px solid var(--ar-line-soft); }
    .att li:last-child { border-bottom: 0; }
    .seg { display: inline-flex; gap: 2px; }
    .seg .btn.on { background: var(--ar-accent-soft); border-color: var(--ar-accent); color: var(--ar-accent-hover); }
  `;
  document.head.append(Object.assign(document.createElement('style'), { textContent: css }));

  return {
    ASOF, TERMS, co, periodShort, has, sum, truck, isOwnTruck, isPartnerTruck, pl, trucks, idleTrucks,
    workshop, kantin, wsLines, wstaFuel, arap, AGES, potongan, MONTHS, periodsIn, pnl, intercompany,
    exportTools, signed, trendCell, truckLink, groupTable, hbars,
  };
})();
