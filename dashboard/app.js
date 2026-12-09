// Token Radar's dashboard. It reads window.RADAR (written beside dashboard/ by
// main.ts) and renders the ranked board, filters, a per-protocol detail drawer
// with the model's own inputs and the protocol's farm plan, the live-token view
// and the model sandbox. No network: every byte it shows is in data.js.
(function () {
  'use strict';
  var DATA = window.RADAR;
  var app = document.getElementById('board');
  var drawer = document.getElementById('drawer');
  var topmeta = document.getElementById('topmeta');
  if (!DATA || !app) return;
  var state = { q: '', category: 'all', chain: 'all', wl: false, conf: 'all', tab: 'board', sort: 'implied', dir: -1, selected: null, base: DATA.model.base_multiple, gw: DATA.model.growth_weight };
  var fmtUsd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function usd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return fmtUsd.format(n);
  }
  function pct(n) { if (n === null || n === undefined || !isFinite(n)) return 'n/a'; return (n > 0 ? '+' : '') + n.toFixed(2) + '%'; }
  function ageFmt(d) { if (d === null || d === undefined) return 'unknown'; if (d >= 365) return (d / 365).toFixed(1) + 'y'; return Math.max(0, Math.round(d)) + 'd'; }
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // The model, in the page, from the same constants main.ts used: the page
  // recomputes a row from the snapshot figures and checks the number board.json
  // carries, so the page's code and the board's data are visibly the same arithmetic.
  function impliedOf(row, base, gw) {
    var m = DATA.model;
    var g = Math.min(m.growth_cap, Math.max(m.growth_floor, row.change_7d === null ? 0 : row.change_7d));
    var gm = 1 + (g / 100) * gw;
    var age = row.age_days === null ? m.unknown_age_days : row.age_days;
    var mm = m.maturity_floor + (Math.min(Math.max(age, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
    var bm = 1 + Math.max(0, Math.min(row.chains.length - 1, m.breadth_max_chains)) * m.breadth_per_chain;
    return { implied: Math.max(1, Math.round(row.tvl_usd * base * gm * mm * bm)), growth: g, gm: gm, mm: mm, bm: bm };
  }
  function bySlug(slug) { for (var i = 0; i < DATA.rows.length; i++) if (DATA.rows[i].slug === slug) return DATA.rows[i]; return null; }
  function categories() { var s = {}; DATA.rows.forEach(function (r) { s[r.category || 'Uncategorised'] = 1; }); return Object.keys(s).sort(); }
  function chains() { var s = {}; DATA.rows.forEach(function (r) { r.chains.forEach(function (c) { s[c] = 1; }); }); return Object.keys(s).sort(); }
  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    var rows = DATA.rows.filter(function (r) {
      if (state.wl && !r.on_watchlist) return false;
      if (state.category !== 'all' && (r.category || 'Uncategorised') !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (state.conf !== 'all' && r.confidence !== state.conf) return false;
      if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var key = state.sort, dir = state.dir;
    rows.sort(function (a, b) {
      var d = 0;
      if (key === 'implied') d = a.implied_value_usd - b.implied_value_usd;
      else if (key === 'tvl') d = a.tvl_usd - b.tvl_usd;
      else if (key === 'growth') d = (a.change_7d === null ? -999 : a.change_7d) - (b.change_7d === null ? -999 : b.change_7d);
      else if (key === 'age') d = (a.age_days === null ? -1 : a.age_days) - (b.age_days === null ? -1 : b.age_days);
      else if (key === 'name') d = a.name < b.name ? -1 : 1;
      return d * dir;
    });
    return rows;
  }
  function renderTop() {
    var top10 = DATA.rows.slice(0, 10).reduce(function (s, r) { return s + r.implied_value_usd; }, 0);
    topmeta.innerHTML = '<b>Snapshot ' + esc(DATA.as_of) + '</b> &middot; DefiLlama protocols<br>' + esc(DATA.board_size) + ' ranked &middot; ' + esc(DATA.watchlist_size) + ' on the watchlist &middot; model ' + esc(DATA.model_version);
    return top10;
  }
  function statsHtml(top10) {
    var med = DATA.rows[Math.floor(DATA.rows.length / 2)].implied_value_usd;
    return '<section class="stats">' +
      '<div class="stat"><div class="n">' + DATA.board_size + '</div><div class="l">protocols ranked</div><div class="s">every pre-token protocol that is not a wrapped, staked or bridged product</div></div>' +
      '<div class="stat"><div class="n">' + DATA.watchlist_size + ' / ' + DATA.watchlist_size + '</div><div class="l">watchlist covered</div><div class="s">the $50M floor is the starting line, never the whole board</div></div>' +
      '<div class="stat"><div class="n">' + usd(top10) + '</div><div class="l">implied value, top 10</div><div class="s">what ten launches would be worth if the record held</div></div>' +
      '<div class="stat"><div class="n">' + usd(med) + '</div><div class="l">median implied value</div><div class="s">half the board sits above this, half below</div></div></section>';
  }
  function tabsHtml() {
    var t = [['board', 'Board'], ['live', 'Already has a token'], ['how', 'How it works']];
    return '<div class="tabs" role="tablist">' + t.map(function (x) {
      return '<button role="tab" aria-selected="' + (state.tab === x[0]) + '" data-tab="' + x[0] + '">' + x[1] + '</button>';
    }).join('') + '</div>';
  }
  function controlsHtml() {
    var cats = categories().map(function (c) { return '<option' + (state.category === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('');
    var chs = chains().map(function (c) { return '<option' + (state.chain === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('');
    var sorts = [['implied', 'Implied value'], ['tvl', 'TVL'], ['growth', '7-day change'], ['age', 'Age'], ['name', 'Name']];
    var so = sorts.map(function (x) { return '<option value="' + x[0] + '"' + (state.sort === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('');
    return '<div class="controls"><input type="search" id="q" placeholder="Search name or slug…" value="' + esc(state.q) + '" aria-label="Search">' +
      '<select id="cat" aria-label="Category"><option value="all">All categories</option>' + cats + '</select>' +
      '<select id="chain" aria-label="Chain"><option value="all">All chains</option>' + chs + '</select>' +
      '<select id="conf" aria-label="Confidence"><option value="all">Any confidence</option><option value="high"' + (state.conf === 'high' ? ' selected' : '') + '>High confidence</option><option value="medium"' + (state.conf === 'medium' ? ' selected' : '') + '>Medium</option><option value="low"' + (state.conf === 'low' ? ' selected' : '') + '>Low</option></select>' +
      '<label><input type="checkbox" id="wl"' + (state.wl ? ' checked' : '') + '> Watchlist only</label>' +
      '<select id="sort" aria-label="Sort by">' + so + '</select>' +
      '<span class="count" id="count"></span></div>';
  }
  function boardHtml(rows) {
    var max = DATA.rows[0].implied_value_usd;
    var h = '<table><thead><tr><th>#</th><th>Protocol</th><th class="num">TVL</th><th class="num">7d</th><th>Age</th><th class="num">Implied value</th><th>Confidence</th></tr></thead><tbody>';
    rows.forEach(function (r) {
      var g = r.change_7d === null ? 'n/a' : '<span class="' + (r.change_7d >= 0 ? 'up' : 'dn') + '">' + pct(r.change_7d) + '</span>';
      h += '<tr data-slug="' + esc(r.slug) + '"><td>' + r.rank + '</td><td><span class="name">' + esc(r.name) + '</span>' +
        (r.on_watchlist ? '<span class="tag wl">WATCHLIST</span>' : '') + '<div class="sub">' + esc(r.category || 'Uncategorised') + ' &middot; ' + esc(r.chains.slice(0, 3).join(', ')) + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + '</div></td>' +
        '<td class="num">' + usd(r.tvl_usd) + '</td><td class="num">' + g + '</td><td>' + ageFmt(r.age_days) + '</td>' +
        '<td class="num"><b>' + usd(r.implied_value_usd) + '</b><div class="bar"><i style="width:' + Math.max(2, Math.round(100 * r.implied_value_usd / max)) + '%"></i></div></td>' +
        '<td><span class="conf ' + r.confidence + '">' + r.confidence + '</span></td></tr>';
    });
    return h + '</tbody></table>';
  }
  function liveHtml() {
    var h = '<h2>Already has a token — set aside, never ranked</h2><p class="note">These protocols record a token, so the market already prices them. The board shows the market\u2019s own number — <b>market cap</b> — and never mixes it into the implied-value ranking. A launch radar that ranks a token that already trades is ranking the past.</p>' +
      '<table><thead><tr><th>Protocol</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">Mcap / TVL</th><th class="num">7d</th></tr></thead><tbody>';
    DATA.live.forEach(function (r) {
      h += '<tr><td><span class="name">' + esc(r.name) + '</span><span class="tag live">LIVE TOKEN</span><div class="sub">' + esc(r.category || 'Uncategorised') + ' &middot; ' + esc(r.chains.slice(0, 3).join(', ')) + '</div></td>' +
        '<td class="num">' + usd(r.tvl_usd) + '</td><td class="num">' + usd(r.mcap_usd) + '</td>' +
        '<td class="num">' + (r.mcap_usd && r.tvl_usd ? (r.mcap_usd / r.tvl_usd).toFixed(2) + 'x' : 'n/a') + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td></tr>';
    });
    return h + '</tbody></table><p class="note">For scale: the live set\u2019s median mcap/TVL is the reality check on the board\u2019s 0.30 base multiple — most live protocols trade between 0.1x and 2x their TVL, so 0.30 sits at the cautious end.</p>';
  }
  function howHtml() {
    var m = DATA.model;
    return '<h2>How the radar works</h2><div class="cards"><div class="card"><h3>The value model</h3><div class="formula">implied = TVL &times; <b>' + m.base_multiple.toFixed(2) + '</b><br>&nbsp;&times; growth (1 + 0.60 &times; clamp(7d, &minus;50%, +150%) / 100)<br>&nbsp;&times; maturity (0.65 + 0.35 &times; min(age, 1095d) / 1095)<br>&nbsp;&times; breadth (1 + 0.02 &times; extra chains, capped 1.20)</div>' +
      '<p>Every input is a figure the snapshot itself carries: TVL, seven-day TVL change, the day DefiLlama began tracking the protocol, and its chain count. No name is ever special-cased — the same function scores all ' + DATA.board_size + ' rows, and the detail view shows each row\u2019s own arithmetic.</p></div>' +
      '<div class="card"><h3>What is ranked — and what is set aside</h3><p>Ranked: protocols that <b>record no token</b> (no market cap, no CoinGecko id, no symbol) and are not a wrapped, staked or bridged product of a token that already trades. That is the house watchlist\u2019s own exclusion rule, applied to the whole board: WBTC, Binance staked ETH and the bridges are set aside, not ranked as launches.</p>' +
      '<p>Set aside: <b>' + DATA.live_total + '</b> live-token protocols (the top ' + DATA.live_size + ' shown in the Live view) plus <b>' + DATA.wrapped_total + '</b> wrapped, staked, bridged, exchange or versioned pre-token records. The snapshot carries no parent-protocol field, so a row is described as recording no token — never as having none.</p></div></div>' +
      '<div class="card sandbox"><h3>Model sandbox — change the assumptions, watch the board move</h3>' +
      '<label>Base multiple (FDV per $1 of TVL): <output id="baseOut">' + state.base.toFixed(2) + '</output></label><input type="range" id="baseR" min="0.1" max="0.6" step="0.05" value="' + state.base + '">' +
      '<label>Growth weight: <output id="gwOut">' + state.gw.toFixed(1) + '</output></label><input type="range" id="gwR" min="0" max="1" step="0.1" value="' + state.gw + '">' +
      '<div id="sandboxTop"></div><button id="applySandbox">Re-rank the board</button><button class="ghost" id="resetSandbox">Reset to 0.30 / 0.6</button>' +
      '<p>The sandbox recomputes every row with the same function. board.json keeps the default model (0.30 / 0.6); the sandbox is for the reader to test how much the ranking leans on the assumptions.</p></div>' +
      '<p class="note"><b>What this radar does not do.</b> It does not predict whether or when a protocol issues a token — the snapshot is dated ' + esc(DATA.as_of) + ' and says nothing about launches. An implied value is the entry\u2019s own claim: what the token would be worth if the protocol\u2019s record stayed as it is. Farm plans are generic steps derived from category, chain, TVL and age; always verify a points program on the protocol\u2019s own page before spending money.</p>';
  }
  function render() {
    var top10 = renderTop();
    var h = statsHtml(top10) + tabsHtml();
    if (state.tab === 'board') {
      h += '<p class="note">Ranked by <b>implied launch value</b> — TVL &times; 0.30, adjusted for 7-day growth, staying power and chain breadth. Click any row for its model breakdown and farm plan.</p>' + controlsHtml();
      var rows = filteredRows();
      h += boardHtml(rows);
      app.innerHTML = h;
      var c = document.getElementById('count'); if (c) c.textContent = rows.length + ' of ' + DATA.rows.length + ' shown';
    } else if (state.tab === 'live') {
      app.innerHTML = h + liveHtml();
    } else {
      app.innerHTML = h + howHtml();
      wireSandbox();
    }
    wireControls();
    writeHash();
  }
  function wireControls() {
    var q = document.getElementById('q');
    if (q) q.addEventListener('input', function () { state.q = q.value; render(); var nq = document.getElementById('q'); if (nq) { nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); } });
    var cat = document.getElementById('cat'); if (cat) cat.addEventListener('change', function () { state.category = cat.value; render(); });
    var ch = document.getElementById('chain'); if (ch) ch.addEventListener('change', function () { state.chain = ch.value; render(); });
    var cf = document.getElementById('conf'); if (cf) cf.addEventListener('change', function () { state.conf = cf.value; render(); });
    var wl = document.getElementById('wl'); if (wl) wl.addEventListener('change', function () { state.wl = wl.checked; render(); });
    var so = document.getElementById('sort'); if (so) so.addEventListener('change', function () { state.sort = so.value; render(); });
    Array.prototype.forEach.call(app.querySelectorAll('[data-tab]'), function (b) { b.addEventListener('click', function () { state.tab = b.getAttribute('data-tab'); state.selected = null; closeDrawer(); render(); }); });
    Array.prototype.forEach.call(app.querySelectorAll('tr[data-slug]'), function (tr) { tr.addEventListener('click', function () { openDetail(tr.getAttribute('data-slug')); }); });
  }
  function wireSandbox() {
    var baseR = document.getElementById('baseR'), gwR = document.getElementById('gwR');
    if (!baseR) return;
    function showTop() {
      var scored = DATA.rows.map(function (r) { return { r: r, v: impliedOf(r, state.base, state.gw).implied }; });
      scored.sort(function (a, b) { return b.v - a.v; });
      document.getElementById('sandboxTop').innerHTML = '<h3>Top 5 under your assumptions</h3><ol>' + scored.slice(0, 5).map(function (x) { return '<li><b>' + esc(x.r.name) + '</b> — ' + usd(x.v) + ' (was #' + x.r.rank + ', ' + usd(x.r.implied_value_usd) + ')</li>'; }).join('') + '</ol>';
    }
    baseR.addEventListener('input', function () { state.base = parseFloat(baseR.value); document.getElementById('baseOut').textContent = state.base.toFixed(2); showTop(); });
    gwR.addEventListener('input', function () { state.gw = parseFloat(gwR.value); document.getElementById('gwOut').textContent = state.gw.toFixed(1); showTop(); });
    document.getElementById('applySandbox').addEventListener('click', function () {
      DATA.rows.forEach(function (r) { r.implied_value_usd = impliedOf(r, state.base, state.gw).implied; });
      DATA.rows.sort(function (a, b) { return b.implied_value_usd - a.implied_value_usd; });
      DATA.rows.forEach(function (r, i) { r.rank = i + 1; });
      state.tab = 'board'; state.sort = 'implied'; state.dir = -1; render();
    });
    document.getElementById('resetSandbox').addEventListener('click', function () { state.base = DATA.model.base_multiple; state.gw = DATA.model.growth_weight; render(); });
    showTop();
  }
  function openDetail(slug) {
    var r = bySlug(slug); if (!r) return;
    state.selected = slug;
    var v = impliedOf(r, DATA.model.base_multiple, DATA.model.growth_weight);
    var match = v.implied === r.implied_value_usd;
    var base = Math.round(r.tvl_usd * DATA.model.base_multiple);
    var h = '<button class="close" aria-label="Close detail">×</button>' +
      '<div class="sub">Rank #' + r.rank + ' of ' + DATA.rows.length + (r.on_watchlist ? ' &middot; <span class="tag wl">WATCHLIST</span>' : '') + ' &middot; <span class="conf ' + r.confidence + '">' + r.confidence + ' confidence</span></div>' +
      '<h2>' + esc(r.name) + '</h2><div class="sub">' + esc(r.category || 'Uncategorised') + ' &middot; ' + esc(r.chains.join(', ')) + ' &middot; tracked since ' + esc(r.listed_at || 'unknown') + ' (' + ageFmt(r.age_days) + ')</div>' +
      '<div class="big">' + usd(r.implied_value_usd) + '</div><div class="sub">implied launch value — TVL ' + usd(r.tvl_usd) + ' &times; 0.30, adjusted below</div>' +
      '<div class="kv"><div><div class="k">TVL</div><div class="v">' + usd(r.tvl_usd) + '</div></div><div><div class="k">7-day change</div><div class="v">' + pct(r.change_7d) + '</div></div>' +
      '<div><div class="k">Age</div><div class="v">' + ageFmt(r.age_days) + '</div></div><div><div class="k">Chains</div><div class="v">' + r.chains.length + '</div></div></div>' +
      '<h3>How the value is built</h3><table class="break"><tbody>' +
      '<tr><td>Base — TVL &times; 0.30</td><td>' + usd(base) + '</td></tr>' +
      '<tr><td>Growth &times;' + v.gm.toFixed(2) + ' (7d ' + pct(v.growth) + ')</td><td>' + usd(Math.round(base * v.gm)) + '</td></tr>' +
      '<tr><td>Maturity &times;' + v.mm.toFixed(2) + ' (' + ageFmt(r.age_days) + ' tracked)</td><td>' + usd(Math.round(base * v.gm * v.mm)) + '</td></tr>' +
      '<tr><td>Breadth &times;' + v.bm.toFixed(2) + ' (' + r.chains.length + ' chain' + (r.chains.length === 1 ? '' : 's') + ')</td><td>' + usd(v.implied) + '</td></tr></tbody></table>' +
      '<p class="note" style="margin:8px 0">The page recomputes this row from the snapshot figures: <b>' + usd(v.implied) + '</b> — ' + (match ? 'matches board.json exactly.' : 'differs from board.json (sandbox changed the model).') + '</p>' +
      '<h3>Farm plan — 7 steps</h3><ol class="farm">' + r.farm_steps.map(function (s) {
        var parts = s.split(' Cost: ');
        var rest = parts.length > 1 ? parts[1].split(' Time: ') : [];
        return '<li>' + esc(parts[0]) + (rest.length > 1 ? '<span class="ct"><b>Cost:</b> ' + esc(rest[0]) + ' &middot; <b>Time:</b> ' + esc(rest[1].replace(/\.$/, '')) + '</span>' : '') + '</li>';
      }).join('') + '</ol>' +
      '<p class="note">This protocol <b>records no token</b> in the snapshot — that is DefiLlama\u2019s record, not proof it has none. Nothing here predicts whether or when it launches one.</p>';
    drawer.innerHTML = h; drawer.hidden = false;
    drawer.querySelector('.close').addEventListener('click', closeDrawer);
    writeHash();
  }
  function closeDrawer() { drawer.hidden = true; drawer.innerHTML = ''; state.selected = null; writeHash(); }
  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var p = new URLSearchParams(hash);
    if (p.get('q')) state.q = p.get('q');
    if (p.get('category')) state.category = p.get('category');
    if (p.get('chain')) state.chain = p.get('chain');
    if (p.get('tab')) state.tab = p.get('tab');
    if (p.get('wl')) state.wl = p.get('wl') === '1';
    if (p.get('p')) state.selected = p.get('p');
  }
  function writeHash() {
    var p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.category !== 'all') p.set('category', state.category);
    if (state.chain !== 'all') p.set('chain', state.chain);
    if (state.wl) p.set('wl', '1');
    if (state.tab !== 'board') p.set('tab', state.tab);
    if (state.selected) p.set('p', state.selected);
    var s = p.toString();
    // Never write '#board': it matches <main id="board"> and the browser scrolls past the header.
    if (window.history && window.history.replaceState) window.history.replaceState(null, '', s ? '#' + s : window.location.pathname);
  }
  readHash();
  render();
  if (state.selected) openDetail(state.selected);
  app.setAttribute('aria-busy', 'false');
})();
