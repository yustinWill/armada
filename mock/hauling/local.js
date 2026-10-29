/*
  Hauling helpers shared by this folder's pages (window.H). Loaded after nav.js.
  Everything marked "mock-only" is invented here because the Lark sheets don't have it; see the hand-over note.
*/
window.H = (() => {
  const D = Mock.D, X = D.hauling, esc = Mock.esc;
  const routes = Object.fromEntries(Mock.rows(X.routeCols, X.routes).map(r => [r.code, r]));
  const pits = Object.fromEntries(X.pits), ports = Object.fromEntries(X.ports), customers = Object.fromEntries(X.customers);
  const trucks = Mock.rows(X.truckCols, X.trucks).map(t => ({ ...t, own: !!t.own }));
  const truckBy = Object.fromEntries(trucks.map(t => [t.code, t]));
  const drivers = Object.keys(D.people).filter(c => c.startsWith('D-'));
  const period = D.periods.find(p => p.id === Mock.period());
  const inPeriod = (date, p = period) => date >= p.from && date <= p.to;
  const hash = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const rnd = i => { const x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x); };
  const no = (prefix, date, i) => `${prefix}-${date.slice(2, 4)}${date.slice(5, 7)}-${String(i).padStart(4, '0')}`;

  /* mock-only: the sheet has no customer, plate, type or tare per truck */
  const custOf = route => ({ 'RTS-03-PLB': 'CS-01', 'RTS-05-PLB': 'CS-02' })[route] || 'CS-03';
  const rateCard = {
    'CS-01': { basis: 'tujuan', tol: X.shrinkTolerancePct },
    'CS-02': { basis: 'terendah', tol: X.shrinkTolerancePct },
    'CS-03': { basis: 'tujuan', tol: 0.007 },
  };
  const BASIS = { tujuan: 'Timbangan tujuan', tambang: 'Timbangan tambang', terendah: 'Terendah dari keduanya' };
  const TYPES = ['Hino 500 FM 260', 'Hino 500 FM 280', 'Mitsubishi Fuso FN 62', 'Isuzu Giga FVZ'];
  const info = code => {
    const h = hash(code);
    return { plate: `KT ${8000 + h % 1900} ${String.fromCharCode(65 + h % 26)}${String.fromCharCode(65 + (h >> 5) % 26)}`, type: TYPES[h % TYPES.length], tare: 10200 + (h % 12) * 100 };
  };

  const wage = (truck, route) => (X.wages.find(w => w[0] === truck && w[1] === route) || [])[2] || 0;
  const billed = (basis, pitNet, destNet) => basis === 'tambang' ? pitNet : basis === 'terendah' ? Math.min(pitNet, destNet) : destNet;
  const fuelRp = (portL, wstaL) => portL * X.fuelPrice.port + wstaL * X.fuelPrice.wsta;

  /* trips: the sheet has one weight (destination); the pit weight is invented 0.2–0.8% above it */
  const trips = Mock.rows(X.tripCols, X.trips).map((t, i) => {
    const r = routes[t.route], cust = custOf(t.route), rc = rateCard[cust], tare = info(t.truck).tare;
    const destNet = t.kgDestination, pitNet = Math.round(destNet * (1.002 + 0.006 * rnd(i + 1) ** 3) / 10) * 10;
    const shrinkKg = pitNet - destNet, shrinkPct = shrinkKg / pitNet, billedKg = billed(rc.basis, pitNet, destNet);
    const w = wage(t.truck, t.route);
    return {
      ...t, no: no('RT', t.date, i + 1), st: no('ST', t.date, i + 1), skb: `SKB/${t.date.slice(5, 7)}/${String(4100 + i * 7)}`,
      customer: cust, km: r.km, standardL: r.standardLiters,
      pitTare: tare, pitGross: pitNet + tare, pitNet, destTare: tare + 10 * (i % 3), destGross: destNet + tare + 10 * (i % 3), destNet,
      shrinkKg, shrinkPct, tol: rc.tol, over: shrinkPct > rc.tol, basis: rc.basis, billedKg,
      income: r.km * t.rateTonKm * billedKg / 1000, wage: w, advance: w * X.advancePct,
      fuelL: t.fuelPortL + t.fuelWstaL, fuelRp: fuelRp(t.fuelPortL, t.fuelWstaL),
    };
  });
  const today = trips[trips.length - 1].date;

  /* mock-only: surat tugas issued today whose trip result is not in yet */
  const openST = [['AL 08', 'D-06', 'RTS-03-PLB', '9184'], ['BR 02', 'D-04', 'RTS-03-PLB', '9190'], ['AL 10', 'D-13', 'RTS-05-PLB', '9203']]
    .map(([truck, driver, route, doNo], i) => ({ st: no('ST', today, trips.length + i + 1), date: today, truck, driver, route, customer: custOf(route), doNo, skb: `SKB/10/${5200 + i}`, advance: wage(truck, route) * X.advancePct }));

  /* fuel claims: one per truck, driver and day, covering that day's trips */
  const claims = Object.values(trips.reduce((m, t) => {
    const k = `${t.date}|${t.truck}|${t.driver}`;
    (m[k] = m[k] || { date: t.date, truck: t.truck, driver: t.driver, trips: [] }).trips.push(t);
    return m;
  }, {})).map((c, i) => {
    const portL = c.trips.reduce((s, t) => s + t.fuelPortL, 0), wstaL = c.trips.reduce((s, t) => s + t.fuelWstaL, 0);
    const expectedL = c.trips.reduce((s, t) => s + t.standardL, 0), claimedL = portL + wstaL, v = (claimedL - expectedL) / expectedL;
    const over = v > X.fuelTolerancePct;
    return {
      ...c, no: no('KS', c.date, i + 1), portL, wstaL, expectedL, claimedL, rp: fuelRp(portL, wstaL), var: v, over,
      place: wstaL && portL ? 'Pelabuhan + WSTA' : wstaL ? 'WSTA' : 'Pelabuhan',
      status: c.date >= '2026-10-23' || (over && c.date >= '2026-10-18') ? 'Menunggu' : over ? 'Dipotong' : 'Disetujui',
    };
  });

  /* mock-only: unexpected expenses, driver deductions, invoice payments, DP instalments */
  const biaya = [
    ['2026-09-16', 'AL 07', null, 'Tol', 85000, 'Tol Samarinda–Bontang'],
    ['2026-09-21', 'HRN 12', null, 'Ban di jalan', 1850000, 'Ban belakang pecah di KM 32'],
    ['2026-09-27', 'AL 11', null, 'Tilang', 250000, 'Muatan lebih'],
    ['2026-10-03', 'BR 02', null, 'Tambal ban', 75000, ''],
    ['2026-10-09', 'AL 81', null, 'Ban di jalan', 2100000, 'Ganti ban depan kiri'],
    ['2026-10-15', 'AL 10', '2276', 'Parkir', 20000, 'Parkir pelabuhan'],
    ['2026-10-18', 'AL 03', null, 'Tol', 85000, ''],
    ['2026-10-20', 'AL 11', '20449', 'Tilang', 250000, 'Lampu belakang mati'],
    ['2026-10-22', 'AL 81', null, 'Tambal ban', 60000, ''],
    ['2026-10-24', 'BR 02', '83449', 'Derek', 1500000, 'Mogok di tanjakan, derek ke WSTA'],
  ].map(([date, truck, doNo, kind, amount, note], i) => ({ no: no('BL', date, i + 1), date, truck, doNo, kind, amount, note }));
  const potongan = (driver, pid) => {
    const h = hash(driver + pid), list = [];
    if (h % 3) list.push({ src: 'Kantin', ref: `${h % 9 + 3} nota kantin`, amount: 25000 + (h % 12) * 18500 });
    if (h % 5 === 0) list.push({ src: 'Bengkel', ref: 'Potong nota bengkel TA-26148', amount: 150000 });
    if (h % 7 === 0) list.push({ src: 'Lainnya', ref: 'Kasbon', amount: 300000 });
    return list;
  };
  const payments = {
    '2026-09-P2|CS-01': [['2026-10-10', 'Transfer', 0.5, 'Cicilan ke-1'], ['2026-10-24', 'Transfer', 0.3, 'Cicilan ke-2']],
    '2026-09-P2|CS-02': [['2026-10-14', 'Transfer', 1, 'Lunas']],
    '2026-09-P2|CS-03': [['2026-10-17', 'Potong', 0.12, 'Offset tagihan suku cadang dari PT Pelanggan C'], ['2026-10-20', 'Transfer', 0.4, 'Cicilan ke-1']],
  };
  const dpPerPeriod = t => t.dpLeft ? 1500000 : 0;

  /* invoices: the period's trips per customer, from the per-route totals of all trips */
  const invoices = D.periods.flatMap((p, pi) => X.customers.map(([cust], ci) => {
    const lines = Mock.rows(X.aggCols, X.byRoute).filter(r => r.period === p.id && custOf(r.key) === cust);
    if (!lines.length) return null;
    const amount = lines.reduce((s, r) => s + r.income, 0);
    const pays = (payments[`${p.id}|${cust}`] || []).map(([date, how, share, note]) => ({ date, how, amount: share === 1 ? amount : Math.round(amount * share / 1000) * 1000, note }));
    const paid = pays.filter(x => x.how !== 'Potong').reduce((s, x) => s + x.amount, 0), potong = pays.filter(x => x.how === 'Potong').reduce((s, x) => s + x.amount, 0);
    const left = Math.max(0, amount - paid - potong), due = new Date(new Date(p.to).getTime() + 30 * 864e5).toISOString().slice(0, 10);
    return {
      no: no('INV', p.to, pi * 3 + ci + 1), period: p.id, periodLabel: p.label.split(' · ')[0], customer: cust, date: p.to, due, lines, pays,
      trips: lines.reduce((s, r) => s + r.trips, 0), tonnes: lines.reduce((s, r) => s + r.kg, 0) / 1000, amount, paid, potong, left,
      status: left < 1 ? 'Lunas' : paid + potong ? 'Sebagian' : 'Belum dibayar',
    };
  }).filter(Boolean));

  /* picker labels: "[CODE] Name" */
  const L = {
    truck: c => Mock.label(c, `${info(c).type}${truckBy[c] && !truckBy[c].own ? ' · ' + truckBy[c].partner : ''}`),
    driver: c => Mock.label(c),
    route: c => Mock.label(c, `${pits[routes[c].pit]} → ${ports['PB-01']} · ${routes[c].km} km`),
    customer: c => Mock.label(c, customers[c]),
  };
  const options = (list, label, value) => list.map(v => `<option value="${esc(v)}" ${v === value ? 'selected' : ''}>${esc(label(v))}</option>`).join('');
  const kg = n => Mock.n(n) + ' kg', t = n => Mock.n(n, 2) + ' t', pct = (r, d = 1) => Mock.pct(r, d);
  const exportBtns = '<button class="btn sm" data-export="Excel">Excel</button><button class="btn sm" data-export="PDF">PDF</button>';

  /* <dialog> for quick-add and detail: H.dialog(title, bodyHtml, onSave(dialog) -> false keeps it open) */
  const dialog = (title, body, onSave, saveLabel = 'Simpan') => {
    const d = document.createElement('dialog');
    d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2>${body}<div class="toolbar dlg-foot"><span class="grow"></span><button class="btn" value="cancel" formnovalidate>Batal</button>${onSave ? `<button class="btn primary" value="ok">${esc(saveLabel)}</button>` : ''}</div></form>`;
    d.querySelector('form').addEventListener('submit', e => { if (e.submitter?.value === 'ok' && onSave) onSave(d); setTimeout(() => d.remove()); });
    d.addEventListener('cancel', () => setTimeout(() => d.remove()));
    document.body.append(d);
    d.showModal();
    return d;
  };

  document.head.insertAdjacentHTML('beforeend', `<style>
    dialog { border: 1px solid var(--ar-line); border-radius: var(--ar-radius-panel); background: var(--ar-raised); color: var(--ar-ink); box-shadow: var(--ar-shadow-2); padding: var(--ar-space-5); width: min(48rem, 94vw); }
    dialog::backdrop { background: rgba(26, 28, 30, .35); }
    dialog h2 { font-size: var(--ar-text-lg); margin-bottom: var(--ar-space-4); }
    .dlg-foot { margin: var(--ar-space-5) 0 0; }
    .calc { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--ar-space-4); margin-top: var(--ar-space-4); padding-top: var(--ar-space-4); border-top: 1px solid var(--ar-line-soft); }
    .calc .v { font-weight: 600; font-variant-numeric: tabular-nums; }
    .lines td:first-child { width: 100%; white-space: normal; }
    .lines .sum td { font-weight: 600; border-top: 1px solid var(--ar-line); }
    details > summary { cursor: pointer; font-weight: 600; font-size: var(--ar-text-lg); }
    details > summary .muted { font-weight: 400; font-size: var(--ar-text-xs); margin-left: var(--ar-space-2); }
    @media print {
      .side, .topbar, .noprint, .toast { display: none !important; }
      .shell { display: block; } .main { padding: 0; }
      .card { border: 0; padding: 0; }
      body, .card { background: #fff; color: #000; }
    }
  </style>`);
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-export]');
    if (b) Mock.toast(`Ekspor ${b.dataset.export} (mock)`);
  });

  return { D, X, routes, pits, ports, customers, trucks, truckBy, drivers, period, inPeriod, info, wage, billed, fuelRp, custOf, rateCard, BASIS,
    trips, today, openST, claims, biaya, potongan, payments, dpPerPeriod, invoices, L, options, kg, t, pct, exportBtns, dialog };
})();
