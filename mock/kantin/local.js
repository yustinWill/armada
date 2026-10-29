/*
  Kantin-only helpers and mock-only data, shared by the kantin pages (load after app.js and nav.js).
  Candidates for mock/base: pack size per item, a default minimum stock, and per-item sales for the whole period.
*/
window.K = (() => {
  const D = Mock.D.kantin;
  const PERIOD = '2026-09-P2'; // the only kantin period in the sample
  const OPEN_DATE = Mock.D.periods.find(p => p.id === PERIOD).from;
  // Items whose sheet buy price is per pack while the sell price is per piece. Mock guess; the admin fills the real pack size.
  const PACK = { 'BR-SPRTE': ['pak', 2], 'BR-FNTA-MRH': ['pak', 2], 'BR-COLA': ['pak', 2] };
  const MIN_DEFAULT = 12; // ponytail: the sheet has min stock 0 on every item; the mock flags below 12 until admins set it
  // Mock-only sales so drivers appear as customers too (the sample's customers are all staff).
  const EXTRA_SALES = [
    ['419', '2026-09-30', 'D-03', 'p', [['BR-SURYA-12', 2], ['BR-KRT-KLSK', 1]]],
    ['420', '2026-09-30', 'D-07', 'h', [['BR-MGNM-FLTR', 1]]],
    ['421', '2026-09-30', 'D-03', 'h', [['BR-GOLDA-CPN', 2]]],
    ['422', '2026-09-30', 'D-11', 'p', [['BR-CLICK-HJ', 1], ['BR-OKY-JERUK', 2]]],
  ];
  const PAY = { c: ['Tunai', 'ok'], h: ['Kredit', 'warn'], p: ['Potong gaji', 'info'] };
  const STAFF_PAY = [['K-26', 'Penjaga kantin', 1000000]]; // mock: the sheet has no kantin payroll

  const items = Mock.rows(D.itemCols, D.items).map(i => {
    const [packUnit, per] = PACK[i.code] || ['pcs', 1];
    return { ...i, packUnit, per, unitBuy: i.buy / per, min: i.minStock || MIN_DEFAULT, label: Mock.label(i.code, i.name) };
  });
  const item = Object.fromEntries(items.map(i => [i.code, i]));
  const sales = [...D.sales, ...EXTRA_SALES].map(([no, date, customer, pay, lines]) => {
    const l = lines.map(([code, qty]) => ({ code, qty, price: item[code].sell, amount: qty * item[code].sell }));
    return { no: 'KS-2609-' + no.padStart(4, '0'), date, customer, pay, lines: l, total: l.reduce((s, r) => s + r.amount, 0) };
  });
  const purchases = Mock.rows(D.purchaseCols, D.purchases).map(p => ({ ...p, invoice: 'PB-2609-' + p.invoice.padStart(4, '0') }));

  /* one item's movements with running qty, moving-average cost and value */
  const card = code => {
    const i = item[code];
    const moves = [
      { date: OPEN_DATE, ref: 'Saldo awal', note: 'Stok awal periode', in: i.openingStock, out: 0, cost: i.unitBuy },
      ...purchases.filter(p => p.itemCode === code).map(p => ({ date: p.date, ref: p.invoice, note: 'Pembelian · ' + Mock.label(p.supplier, supplierName(p.supplier)), in: p.qty, out: 0, cost: p.buy })),
      ...sales.flatMap(s => s.lines.filter(l => l.code === code).map(l => ({ date: s.date, ref: s.no, note: 'Penjualan · ' + (s.customer ? Mock.label(s.customer) : 'Umum'), in: 0, out: l.qty }))),
    ].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0); // stable: opening, then purchases, then sales on a day
    let qty = 0, avg = i.unitBuy; // an item with no stock in yet still sells at its master cost
    return moves.map(m => {
      if (m.in) avg = qty <= 0 ? m.cost : (qty * avg + m.in * m.cost) / (qty + m.in);
      qty += m.in - m.out;
      return { ...m, qty, avg, value: qty * avg, outCost: m.out * avg };
    });
  };
  const supplierName = code => (D.suppliers.find(s => s[0] === code) || [])[1];

  const stock = () => items.map(i => {
    const c = card(i.code), last = c[c.length - 1];
    const status = last.qty < 0 ? ['Minus', 'bad'] : last.qty === 0 ? ['Habis', 'bad'] : last.qty < i.min ? ['Rendah', 'warn'] : ['Cukup', 'ok'];
    return { ...i, qty: last.qty, avg: last.avg, value: Math.max(0, last.qty) * last.avg, status };
  });

  /* unpaid kredit and potong per customer */
  const debts = () => {
    const by = {};
    sales.filter(s => s.customer && s.pay !== 'c').forEach(s => {
      const d = by[s.customer] ??= { code: s.customer, label: Mock.label(s.customer), kind: s.customer.startsWith('D-') ? 'Supir' : 'Staf', kredit: 0, potong: 0, count: 0, sales: [] };
      d[s.pay === 'h' ? 'kredit' : 'potong'] += s.total;
      d.count++;
      d.sales.push(s);
    });
    return Object.values(by).map(d => ({ ...d, total: d.kredit + d.potong }));
  };
  const next = Mock.D.periods[Mock.D.periods.findIndex(p => p.id === PERIOD) + 1];
  const nextSlip = kind => `${kind === 'Supir' ? 'Slip supir' : 'Slip gaji'} ${next ? next.label.split(' · ')[0] : 'periode berikut'}`;

  const daily = Mock.rows(D.dailyCols, D.daily);
  const payChip = p => Mock.chip(...PAY[p]);
  /* the sample has kantin data for one period only; say so when another is picked */
  const periodNote = () => Mock.period() === PERIOD ? '' :
    `<div class="notice warn">Data contoh kantin hanya ada untuk ${Mock.esc(Mock.D.periods.find(p => p.id === PERIOD).label)}. Halaman ini menampilkan periode itu.</div>`;
  const customers = () => Object.keys(Mock.D.people).filter(c => /^[KD]-/.test(c)).sort();

  return { PERIOD, PAY, STAFF_PAY, items, item, sales, purchases, card, stock, debts, nextSlip, daily, payChip, periodNote, customers, supplierName };
})();
