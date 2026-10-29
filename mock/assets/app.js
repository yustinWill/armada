/*
  The mock's shell and helpers. A page is plain HTML:

    <body data-page="trips.html" data-title="Perjalanan">
      <main> ...page content... </main>
      <script> Mock.ready(() => { ...build the page with DATA and the helpers below... }); </script>

  It loads ../assets/{tokens.css,app.css,data.js,app.js} and its folder's nav.js, which sets Mock.nav.
  The shell (sidebar, company and period pickers, perspective switcher, theme) is built around <main>.
  Nothing is saved: buttons that would save call Mock.toast().
*/
window.Mock = (() => {
  const D = window.DATA;
  const store = {
    get: (k, d) => { try { return localStorage.getItem('mock.' + k) ?? d; } catch (e) { return d; } },
    set: (k, v) => { try { localStorage.setItem('mock.' + k, v); } catch (e) { /* private mode: keep going */ } },
  };
  const theme = store.get('theme', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.documentElement.dataset.theme = theme;

  const PERSPECTIVES = [
    ['owner', 'Pemilik'], ['hauling', 'Admin Hauling'], ['workshop', 'Admin Bengkel'], ['kantin', 'Admin Kantin'],
  ];
  const nf = new Intl.NumberFormat('id-ID');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const callbacks = [];

  const M = {
    D, esc, store,
    period: () => store.get('period', D.periods[D.periods.length - 1].id),
    company: () => store.get('company', 'ALL'),
    ready: fn => callbacks.push(fn),

    /* formatting: Rp 1.234.567, 1.234,5, 24 Sep 2026 */
    rp: n => (n < 0 ? '−' : '') + 'Rp ' + nf.format(Math.round(Math.abs(n || 0))),
    n: (n, d = 0) => new Intl.NumberFormat('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n || 0),
    pct: (n, d = 0) => M.n((n || 0) * 100, d) + '%',
    date: iso => iso ? new Date(iso + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '–',
    /* "[CODE] Name" for pickers and lists; a code with no known name prints alone */
    name: code => D.people[code] || code,
    label: (code, name) => (name ?? D.people[code]) ? `[${code}] ${name ?? D.people[code]}` : code,
    chip: (text, kind = '') => `<span class="chip ${kind}">${esc(text)}</span>`,
    bar: share => `<div class="bar"><span style="width:${Math.max(0, Math.min(1, share)) * 100}%"></span></div>`,

    /* rows(DATA.hauling.tripCols, DATA.hauling.trips) -> [{date, truck, ...}] */
    rows: (cols, arrays) => {
      const keys = cols.split(',').map(c => c.match(/[A-Za-z]+/)[0]);
      return arrays.map(a => Object.fromEntries(keys.map((k, i) => [k, a[i]])));
    },

    toast: msg => {
      const t = Object.assign(document.createElement('div'), { className: 'toast', textContent: msg });
      document.body.append(t);
      setTimeout(() => t.remove(), 2600);
    },

    kpis: (el, list) => {
      el.classList.add('grid');
      el.innerHTML = list.map(([label, value, note]) =>
        `<div class="card kpi"><div class="label">${esc(label)}</div><div class="value">${value}</div>${note ? `<div class="note">${note}</div>` : ''}</div>`).join('');
    },

    /*
      table(el, {cols: [{key, label, num, fmt(v,row) -> html, total: true}], rows, search: true, sort: 'key'})
      Search matches any cell's text; a header click sorts; columns with `total` get a footer sum.
    */
    table: (el, opt) => {
      let rows = opt.rows.slice(), sortKey = opt.sort, dir = opt.desc ? -1 : 1, q = '';
      const cell = (c, r) => c.fmt ? c.fmt(r[c.key], r) : esc(r[c.key]);
      el.innerHTML = (opt.search === false ? '' : `<div class="toolbar"><input type="search" placeholder="Cari…" class="grow" aria-label="Cari">${opt.tools || ''}</div>`) +
        '<div class="table-wrap"><table><thead></thead><tbody></tbody><tfoot></tfoot></table></div>';
      const draw = () => {
        let list = rows.filter(r => !q || opt.cols.some(c => String(c.fmt ? c.fmt(r[c.key], r) : r[c.key]).replace(/<[^>]+>/g, '').toLowerCase().includes(q)));
        if (sortKey) list.sort((a, b) => (a[sortKey] > b[sortKey] ? 1 : a[sortKey] < b[sortKey] ? -1 : 0) * dir);
        el.querySelector('thead').innerHTML = '<tr>' + opt.cols.map(c => `<th data-sort="${c.key}" class="${c.num ? 'num' : ''}">${esc(c.label)}${sortKey === c.key ? (dir > 0 ? ' ↑' : ' ↓') : ''}</th>`).join('') + '</tr>';
        el.querySelector('tbody').innerHTML = list.map(r => `<tr${opt.rowAttr ? ' ' + opt.rowAttr(r) : ''}>` + opt.cols.map(c => `<td class="${c.num ? 'num' : ''}">${cell(c, r) ?? ''}</td>`).join('') + '</tr>').join('') ||
          `<tr><td colspan="${opt.cols.length}" class="muted">Tidak ada data.</td></tr>`;
        el.querySelector('tfoot').innerHTML = opt.cols.some(c => c.total) ? '<tr>' + opt.cols.map((c, i) => {
          if (!c.total) return `<td>${i === 0 ? 'Total' : ''}</td>`;
          const sum = list.reduce((s, r) => s + (+r[c.key] || 0), 0);
          return `<td class="num">${c.fmt ? c.fmt(sum, {}) : M.n(sum)}</td>`;
        }).join('') + '</tr>' : '';
      };
      el.addEventListener('click', e => {
        const th = e.target.closest('th[data-sort]');
        if (!th) return;
        dir = sortKey === th.dataset.sort ? -dir : 1;
        sortKey = th.dataset.sort;
        draw();
      });
      el.querySelector('input[type=search]')?.addEventListener('input', e => { q = e.target.value.toLowerCase(); draw(); });
      draw();
      return { set: r => { rows = r.slice(); draw(); } };
    },
  };

  /* shared business numbers, so the owner and the admins see the same figures */
  M.calc = {
    /* truck P&L for a period: income − driver − fuel − workshop − leasing; partner trucks also carry last period's loss */
    truckPL: periodId => {
      const H = D.hauling;
      const trucks = Object.fromEntries(M.rows(H.truckCols, H.trucks).map(t => [t.code, t]));
      const days = (p => (new Date(p.to) - new Date(p.from)) / 864e5 + 1)(D.periods.find(p => p.id === periodId));
      const all = M.rows(H.aggCols, H.byTruck);
      const one = pid => all.filter(r => r.period === pid).map(r => {
        const t = trucks[r.key] || {};
        const fuel = r.fuelPortL * H.fuelPrice.port + r.fuelWstaL * H.fuelPrice.wsta;
        const workshop = pid === '2026-09-P2' ? (H.partsSept[r.key] || 0) : 0;
        const leasing = t.leasingPerPeriod || 0;
        const profit = r.income - r.driverWage - fuel - workshop - leasing;
        return {
          truck: r.key, own: !!t.own, partner: t.partner, trips: r.trips, tonnes: r.kg / 1000,
          income: r.income, driverWage: r.driverWage, fuel, workshop, leasing, profit,
          activeDays: r.activeDays, occupancy: r.activeDays / days,
          fuelL: r.fuelPortL + r.fuelWstaL, expectedL: r.expectedL,
          fuelVar: r.expectedL ? (r.fuelPortL + r.fuelWstaL - r.expectedL) / r.expectedL : 0,
        };
      });
      const prev = D.periods[D.periods.findIndex(p => p.id === periodId) - 1];
      const prevLoss = prev ? Object.fromEntries(one(prev.id).filter(r => !r.own && r.profit < 0).map(r => [r.truck, r.profit])) : {};
      return one(periodId).map(r => ({ ...r, carried: prevLoss[r.truck] || 0, net: r.profit + (prevLoss[r.truck] || 0) }));
    },
  };

  /* the shell */
  document.addEventListener('DOMContentLoaded', () => {
    const nav = M.nav || { title: '', items: [] };
    const here = document.body.dataset.page || 'index.html';
    const perspective = location.pathname.split('/').slice(-2, -1)[0];
    const main = document.querySelector('main');
    const companies = nav.company ? D.companies.filter(c => c.id === nav.company) : [{ id: 'ALL', name: 'Semua perusahaan' }, ...D.companies];
    if (nav.company) store.set('company', nav.company);

    const links = nav.items.map(it => typeof it === 'string'
      ? `<div class="group">${esc(it)}</div>`
      : `<a href="${it[2] === 'todo' ? '#' : it[0]}" class="${it[0] === here ? 'active' : ''} ${it[2] === 'todo' ? 'todo' : ''}" ${it[2] === 'todo' ? `data-todo="${esc(it[1])}"` : ''}>${esc(it[1])}</a>`).join('');

    const shell = document.createElement('div');
    shell.className = 'shell';
    shell.innerHTML = `
      <aside class="side">
        <div class="brand">armada <small>mock · ${esc(nav.title)}</small></div>
        <select id="mk-company" aria-label="Perusahaan">${companies.map(c => `<option value="${c.id}" ${c.id === M.company() ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
        <nav class="nav">${links}</nav>
        <div class="foot">
          <label for="mk-persp">Lihat sebagai</label>
          <select id="mk-persp">${PERSPECTIVES.map(([id, l]) => `<option value="${id}" ${id === perspective ? 'selected' : ''}>${l}</option>`).join('')}</select>
          <a href="#" id="mk-theme">${theme === 'dark' ? 'Tema terang' : 'Tema gelap'}</a>
          <span>Data contoh dari Lark (Sep–Okt 2026), nama disamarkan.</span>
        </div>
      </aside>
      <div class="main">
        <div class="topbar">
          <h1>${esc(document.body.dataset.title || '')}</h1>
          <select id="mk-period" aria-label="Periode">${D.periods.map(p => `<option value="${p.id}" ${p.id === M.period() ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}</select>
        </div>
      </div>`;
    shell.querySelector('.main').append(main);
    document.body.prepend(shell);
    document.title = `${document.body.dataset.title || nav.title} · armada mock`;

    shell.querySelector('#mk-company').onchange = e => { store.set('company', e.target.value); location.reload(); };
    shell.querySelector('#mk-period').onchange = e => { store.set('period', e.target.value); location.reload(); };
    shell.querySelector('#mk-persp').onchange = e => { location.href = `../${e.target.value}/index.html`; };
    shell.querySelector('#mk-theme').onclick = e => { e.preventDefault(); store.set('theme', theme === 'dark' ? 'light' : 'dark'); location.reload(); };
    shell.querySelectorAll('[data-todo]').forEach(a => a.onclick = e => { e.preventDefault(); M.toast(`"${a.dataset.todo}" belum dibuat di mock.`); });

    callbacks.forEach(fn => fn());
  });

  return M;
})();
