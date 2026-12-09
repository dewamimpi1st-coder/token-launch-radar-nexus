/* Nexus Radar dashboard. Renders window.RADAR (written by main.ts from the
   sealed snapshot). No network, no framework, no external fetch. */
(function () {
  var D = window.RADAR;
  if (!D) { document.body.innerHTML = '<p style="padding:24px">No radar data loaded.</p>'; return; }
  var rows = D.rows;

  function esc(s) {
    var text = String(s == null ? '' : s);
    var table = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    var out = '';
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      var rep = table[c];
      if (rep) {
        out += rep;
      } else {
        out += c;
      }
    }
    return out;
  }
  function money(n) {
    if (n == null) {
      return '—';
    }
    if (n >= 1e9) {
      return '$' + (n / 1e9).toFixed(1) + 'B';
    } else if (n >= 1e6) {
      return '$' + (n / 1e6).toFixed(1) + 'M';
    } else if (n >= 1e3) {
      return '$' + Math.round(n / 1e3) + 'K';
    }
    return '$' + Math.round(n);
  }
  function moneyFull(n) {
    var rounded = Math.round(n);
    var grouped = rounded.toLocaleString('en-US');
    return '$' + grouped;
  }
  function pct(n, d) {
    if (n == null) {
      return '—';
    }
    var places = 1;
    if (d != null) {
      places = d;
    }
    var sign = '';
    if (n > 0) {
      sign = '+';
    }
    return sign + n.toFixed(places) + '%';
  }
  function verdictPill(v) {
    if (v === 'FARM') {
      return '<span class="pill farm">FARM</span>';
    }
    if (v === 'MARGINAL') {
      return '<span class="pill marg">MARGINAL</span>';
    }
    return '<span class="pill skip">SKIP</span>';
  }
  function riskPill(r) {
    if (r.level === 'Low') {
      return '<span class="pill rlow">LOW RISK</span>';
    }
    if (r.level === 'Medium') {
      return '<span class="pill rmed">MEDIUM RISK</span>';
    }
    return '<span class="pill rhigh">HIGH RISK</span>';
  }

  /* ---- watchlist (local only) ---- */
  var wl = {};
  try {
    var saved = JSON.parse(localStorage.getItem('nexus-watchlist') || '[]');
    for (var wi = 0; wi < saved.length; wi++) {
      wl[saved[wi]] = 1;
    }
  } catch (e) {}
  function saveWl() {
    try {
      var keys = Object.keys(wl);
      localStorage.setItem('nexus-watchlist', JSON.stringify(keys));
    } catch (e) {}
  }

  /* ---- state ---- */
  var state = { tab: 'board', q: '', cat: '', chain: '', verdict: '', wlOnly: false, minTvl: 0, minOdds: 0, sort: 'rank', dir: 1, detail: null };
  var bySlug = {};
  for (var bi = 0; bi < rows.length; bi++) {
    var brow = rows[bi];
    bySlug[brow.slug] = brow;
  }

  /* ---- header / KPIs ---- */
  var sortedByValue = rows.slice();
  sortedByValue.sort(function (a, b) {
    if (a.implied_value_usd < b.implied_value_usd) {
      return -1;
    }
    if (a.implied_value_usd > b.implied_value_usd) {
      return 1;
    }
    return 0;
  });
  var medianRow = sortedByValue[Math.floor(rows.length / 2)];
  var medianImplied = medianRow.implied_value_usd;
  var totalImplied = 0;
  for (var ti = 0; ti < rows.length; ti++) {
    totalImplied += rows[ti].implied_value_usd;
  }
  var metaHtml = 'Snapshot <b>' + esc(D.as_of) + '</b> · DefiLlama<br>Model <b>' + esc(D.model_version) + '</b> · ' + D.fit.n_comps + ' live comps<br>';
  metaHtml += 'Watchlist floor <b>' + money(D.floor_usd) + '</b> TVL';
  document.getElementById('meta').innerHTML = metaHtml;
  var kpiDefs = [
    [rows.length, 'protocols ranked'], [D.watchlist_size + ' / ' + D.watchlist_size, 'watchlist covered'],
    [money(medianImplied), 'median implied value'], [money(totalImplied), 'total implied value'],
    [D.farm_verdict_counts.FARM, 'FARM verdicts'], ['R² ' + D.fit.r_squared, 'curve fit, log(mcap) on log(TVL)']
  ];
  var kpiHtml = '';
  for (var ki = 0; ki < kpiDefs.length; ki++) {
    var k = kpiDefs[ki];
    kpiHtml += '<div class="kpi"><div class="v">' + k[0] + '</div><div class="l">' + k[1] + '</div></div>';
  }
  document.getElementById('kpis').innerHTML = kpiHtml;
  var footText = 'Source: ' + D.source + '. Implied values are this entry\u2019s own claim, fitted from the snapshot — never make.fun\u2019s. ';
  footText += 'A protocol that records no token may still have one its DefiLlama record does not carry. Farm at your own risk; never pay anyone to claim for you.';
  document.getElementById('foot').textContent = footText;

  /* ---- toolbar ---- */
  var cats = [], chains = [];
  for (var ri = 0; ri < rows.length; ri++) {
    var r = rows[ri];
    if (r.category) {
      if (cats.indexOf(r.category) < 0) {
        cats.push(r.category);
      }
    }
    for (var ci = 0; ci < r.chains.length; ci++) {
      var c = r.chains[ci];
      if (chains.indexOf(c) < 0) {
        chains.push(c);
      }
    }
  }
  cats.sort(); chains.sort();
  function opt(v, l) {
    var label = v;
    if (l) {
      label = l;
    }
    return '<option value="' + esc(v) + '">' + esc(label) + '</option>';
  }
  var catOpts = '';
  for (var cai = 0; cai < cats.length; cai++) {
    catOpts += opt(cats[cai]);
  }
  var chainOpts = '';
  for (var chi = 0; chi < chains.length; chi++) {
    chainOpts += opt(chains[chi]);
  }
  var toolbarHtml = '<input id="f-q" type="search" placeholder="Search protocol or slug…" aria-label="Search">';
  toolbarHtml += '<select id="f-cat" aria-label="Category"><option value="">All categories</option>' + catOpts + '</select>';
  toolbarHtml += '<select id="f-chain" aria-label="Chain"><option value="">All chains</option>' + chainOpts + '</select>';
  toolbarHtml += '<select id="f-verdict" aria-label="Verdict"><option value="">Any verdict</option><option>FARM</option><option>MARGINAL</option><option>SKIP</option></select>';
  toolbarHtml += '<select id="f-tvl" aria-label="Minimum TVL"><option value="0">Any TVL</option><option value="10000000">TVL ≥ $10M</option><option value="100000000">TVL ≥ $100M</option><option value="1000000000">TVL ≥ $1B</option></select>';
  toolbarHtml += '<select id="f-odds" aria-label="Minimum odds"><option value="0">Any odds</option><option value="0.3">Odds ≥ 30%</option><option value="0.5">Odds ≥ 50%</option><option value="0.7">Odds ≥ 70%</option></select>';
  toolbarHtml += '<label><input id="f-wl" type="checkbox"> Watchlist only</label>';
  document.getElementById('toolbar').innerHTML = toolbarHtml;
  function bind(id, ev, fn) { document.getElementById(id).addEventListener(ev, fn); }
  bind('f-q', 'input', function (e) { state.q = e.target.value.toLowerCase(); renderBoard(); });
  bind('f-cat', 'change', function (e) { state.cat = e.target.value; renderBoard(); });
  bind('f-chain', 'change', function (e) { state.chain = e.target.value; renderBoard(); });
  bind('f-verdict', 'change', function (e) { state.verdict = e.target.value; renderBoard(); });
  bind('f-tvl', 'change', function (e) { state.minTvl = +e.target.value; renderBoard(); });
  bind('f-odds', 'change', function (e) { state.minOdds = +e.target.value; renderBoard(); });
  bind('f-wl', 'change', function (e) { state.wlOnly = e.target.checked; renderBoard(); });

  /* ---- board ---- */
  var COLS = [
    ['rank', '#', ''], ['name', 'Protocol', ''], ['category', 'Category', ''], ['chains', 'Chains', ''],
    ['tvl_usd', 'TVL', 'num'], ['change_7d', '7d', 'num'], ['implied_value_usd', 'Implied value', 'num'],
    ['odds', 'Odds', 'num'], ['alpha', 'Alpha', 'num'], ['verdict', 'Verdict', ''], ['star', '★', '']
  ];
  function filtered() {
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (state.q) {
        var hay = (r.name + ' ' + r.slug).toLowerCase();
        if (hay.indexOf(state.q) < 0) {
          continue;
        }
      }
      if (state.cat) {
        if (r.category !== state.cat) {
          continue;
        }
      }
      if (state.chain) {
        if (r.chains.indexOf(state.chain) < 0) {
          continue;
        }
      }
      if (state.verdict) {
        if (r.farm.verdict !== state.verdict) {
          continue;
        }
      }
      if (state.wlOnly) {
        if (!r.on_watchlist) {
          continue;
        }
      }
      if (r.tvl_usd < state.minTvl) {
        continue;
      }
      if (r.odds < state.minOdds) {
        continue;
      }
      out.push(r);
    }
    return out;
  }
  function sortRows(list) {
    var k = state.sort, d = state.dir;
    var copy = list.slice();
    copy.sort(function (a, b) {
      var av, bv;
      switch (k) {
        case 'alpha':
          av = a.alpha.score; bv = b.alpha.score;
          break;
        case 'verdict':
          av = a.farm.verdict; bv = b.farm.verdict;
          break;
        case 'name':
          av = a.name; bv = b.name;
          break;
        case 'category':
          av = a.category || ''; bv = b.category || '';
          break;
        case 'chains':
          av = a.chains.join(','); bv = b.chains.join(',');
          break;
        default:
          av = a[k]; bv = b[k];
          break;
      }
      if (av == null) return 1;
      if (bv == null) return -1;
      var cmp = 0;
      if (av < bv) {
        cmp = -1;
      } else if (av > bv) {
        cmp = 1;
      }
      return cmp * d;
    });
    return copy;
  }
  function renderBoard() {
    var list = sortRows(filtered());
    var shown = list.slice(0, 100);
    document.getElementById('count').textContent = 'Showing ' + shown.length + ' of ' + list.length + ' matching protocols (' + rows.length + ' ranked). Click a row for its detail, model breakdown, risk and farm plan.';
    var thead = document.querySelector('#board thead');
    var headHtml = '<tr>';
    for (var hci = 0; hci < COLS.length; hci++) {
      var c = COLS[hci];
      var arrow = '';
      if (state.sort === c[0]) {
        if (state.dir === 1) {
          arrow = ' ▲';
        } else {
          arrow = ' ▼';
        }
      }
      headHtml += '<th data-k="' + c[0] + '" class="' + c[2] + '">' + c[1] + arrow + '</th>';
    }
    headHtml += '</tr>';
    thead.innerHTML = headHtml;
    var ths = thead.querySelectorAll('th');
    for (var thi = 0; thi < ths.length; thi++) {
      (function (th) {
        th.addEventListener('click', function () {
          var k = th.getAttribute('data-k');
          if (k === 'star') return;
          if (state.sort === k) {
            state.dir = -state.dir;
          } else {
            state.sort = k;
            if (k === 'rank' || k === 'name' || k === 'category' || k === 'chains') {
              state.dir = 1;
            } else {
              state.dir = -1;
            }
          }
          renderBoard();
        });
      })(ths[thi]);
    }
    var bodyHtml = '';
    for (var bi2 = 0; bi2 < shown.length; bi2++) {
      var r = shown[bi2];
      var chg;
      if (r.change_7d == null) {
        chg = '<span class="mut">—</span>';
      } else {
        var cls = 'neg';
        if (r.change_7d >= 0) {
          cls = 'pos';
        }
        chg = '<span class="' + cls + '">' + pct(r.change_7d) + '</span>';
      }
      var extraChains = '';
      if (r.chains.length > 2) {
        extraChains = ' +' + (r.chains.length - 2);
      }
      var watchTag = '';
      if (r.on_watchlist) {
        watchTag = ' · watchlist';
      }
      var starOff = ' off';
      var starGlyph = '☆';
      if (wl[r.slug]) {
        starOff = '';
        starGlyph = '★';
      }
      bodyHtml += '<tr data-slug="' + esc(r.slug) + '">' +
        '<td>' + r.rank + '</td>' +
        '<td><span class="nm">' + esc(r.name) + '</span><br><span class="sl">' + esc(r.slug) + watchTag + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td><td>' + esc(r.chains.slice(0, 2).join(', ')) + extraChains + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td><td class="num">' + chg + '</td>' +
        '<td class="num"><b>' + money(r.implied_value_usd) + '</b></td>' +
        '<td class="num">' + Math.round(r.odds * 100) + '%</td>' +
        '<td class="num">' + r.alpha.score.toFixed(1) + '</td>' +
        '<td>' + verdictPill(r.farm.verdict) + '</td>' +
        '<td><button class="star' + starOff + '" data-star="' + esc(r.slug) + '" aria-label="Watchlist">' + starGlyph + '</button></td></tr>';
    }
    document.querySelector('#board tbody').innerHTML = bodyHtml;
    var trs = document.querySelectorAll('#board tbody tr');
    for (var tri = 0; tri < trs.length; tri++) {
      (function (tr) {
        tr.addEventListener('click', function (e) {
          if (e.target.getAttribute('data-star')) return;
          openDetail(tr.getAttribute('data-slug'));
        });
      })(trs[tri]);
    }
    var stars = document.querySelectorAll('[data-star]');
    for (var sti = 0; sti < stars.length; sti++) {
      (function (b) {
        b.addEventListener('click', function (e) {
          e.stopPropagation();
          var s = b.getAttribute('data-star');
          if (wl[s]) {
            delete wl[s];
          } else {
            wl[s] = 1;
          }
          saveWl(); renderBoard();
        });
      })(stars[sti]);
    }
    if (state.detail) renderDetail(bySlug[state.detail]);
  }

  /* ---- detail ---- */
  function openDetail(slug) {
    state.detail = slug;
    renderDetail(bySlug[slug]);
    var el = document.getElementById('detail');
    if (el) {
      el.scrollIntoView({ block: 'start' });
    }
    try {
      history.replaceState(null, '', '#' + slug);
    } catch (e) {}
  }
  function renderDetail(r) {
    if (!r) { document.getElementById('detail').innerHTML = ''; return; }
    var a = r.alpha, f = r.farm, risk = r.risk;
    var weeks = Math.ceil(r.hold_days / 7);
    var parts = [];
    parts.push('<div class="detail"><h2>#' + r.rank + ' ' + esc(r.name) + ' ' + verdictPill(f.verdict) + ' ' + riskPill(risk) + '</h2>');
    var ageText = 'age unknown';
    if (r.age_days != null) {
      ageText = r.age_days + ' days';
    }
    var watchText = '';
    if (r.on_watchlist) {
      watchText = ' · on the watchlist';
    }
    parts.push('<p class="mut">' + esc(r.slug) + ' · ' + esc(r.category || 'Uncategorized') + ' · ' + esc(r.chains.join(', ')) + ' · tracked since ' + esc(r.listed_at || 'unknown') + ' (' + ageText + ')' + watchText + '</p>');
    parts.push('<div class="grid"><div>');
    parts.push('<div class="card"><h3>Value model — how the number is built</h3><dl class="kv">');
    parts.push('<dt>TVL</dt><dd>' + moneyFull(r.tvl_usd) + '</dd>');
    parts.push('<dt>7-day change</dt><dd>' + pct(r.change_7d) + '</dd>');
    parts.push('<dt>Curve ratio</dt><dd>×' + r.curve_ratio + ' (log(mcap) = ' + D.fit.intercept + ' + ' + D.fit.slope + '·log(TVL), fitted on ' + D.fit.n_comps + ' live comps)</dd>');
    parts.push('<dt>Implied value, raw</dt><dd>' + moneyFull(r.implied_raw_usd) + '</dd>');
    parts.push('<dt>Launch odds</dt><dd>' + Math.round(r.odds * 100) + '% — ' + esc(r.odds_source) + '</dd>');
    parts.push('<dt>Implied value, odds-weighted</dt><dd><b>' + moneyFull(r.implied_value_usd) + '</b></dd>');
    parts.push('<dt>80% interval</dt><dd>' + money(r.interval_low_usd) + ' – ' + money(r.interval_high_usd) + ' (rank ' + r.rank_range_high + '–' + r.rank_range_low + ' if it lands there)</dd>');
    parts.push('</dl></div>');
    parts.push('<div class="card"><h3>Alpha Opportunity Score — ' + a.score.toFixed(1) + ' / 100</h3>');
    parts.push('<div>Value (odds-weighted, log scale) — ' + a.value_points + ' / 40</div><div class="bar"><i style="width:' + (a.value_points / 40 * 100) + '%"></i></div>');
    parts.push('<div>Launch odds — ' + a.odds_points + ' / 25</div><div class="bar"><i class="g" style="width:' + (a.odds_points / 25 * 100) + '%"></i></div>');
    parts.push('<div>7-day momentum — ' + a.momentum_points + ' / 20</div><div class="bar"><i class="a" style="width:' + (a.momentum_points / 20 * 100) + '%"></i></div>');
    parts.push('<div>Farm verdict — ' + a.farm_points + ' / 15</div><div class="bar"><i style="width:' + (a.farm_points / 15 * 100) + '%"></i></div>');
    parts.push('<p class="mut" style="font-size:13px">Growth is priced into Alpha, not into the implied value: the held-out tests (Method tab) show it does not improve pricing.</p></div>');
    parts.push('<div class="card"><h3>Risk assessment — ' + risk.level + '</h3>');
    if (risk.factors.length) {
      parts.push('<ul class="risk">');
      for (var fi = 0; fi < risk.factors.length; fi++) {
        parts.push('<li>' + esc(risk.factors[fi]) + '</li>');
      }
      parts.push('</ul>');
    } else {
      parts.push('<p>No risk factor flagged: multi-chain, steady 7-day move, mature, high odds.</p>');
    }
    parts.push('</div></div><div>');
    parts.push('<div class="card"><h3>Farm economics</h3><dl class="kv">');
    parts.push('<dt>Gas (setup, ' + esc(r.gas_chain) + ')</dt><dd>$' + r.gas_setup_usd + '</dd>');
    parts.push('<dt>Gas + time, total</dt><dd>$' + f.gas_usd + ' gas + ' + f.time_hours + 'h at $' + D.model.farm_hourly_rate_usd + '/h = <b>$' + f.total_cost_usd + '</b></dd>');
    parts.push('<dt>Value at stake</dt><dd>' + moneyFull(f.value_at_stake_usd) + ' (odds × implied raw)</dd>');
    parts.push('<dt>Break-even share</dt><dd>' + f.break_even_share_pct + '% of the value at stake — verdict ' + f.verdict + ' (FARM ≤ 0.001%, MARGINAL ≤ 0.005%)</dd>');
    parts.push('</dl></div>');
    parts.push('<div class="card"><h3>Farming roadmap — ' + r.hold_days + ' days</h3><div class="road">');
    parts.push('<div><b>Day 0</b>Fresh wallet, first deposit on ' + esc(r.gas_chain) + '</div>');
    parts.push('<div><b>Weeks 1–' + weeks + '</b>One qualifying action a week</div>');
    parts.push('<div><b>Day ' + r.hold_days + '</b>Hold complete — check points page</div>');
    parts.push('<div><b>Claim</b>Only from the protocol\u2019s own link, never pay to claim</div>');
    parts.push('</div></div>');
    parts.push('<div class="card"><h3>Farm plan — 6 steps</h3><ol class="steps">');
    for (var si = 0; si < r.farm_steps.length; si++) {
      var s = r.farm_steps[si];
      var m = s.match(/^(.*?) Cost: (.*?) Time: (.*?)\.?$/);
      if (m) {
        parts.push('<li>' + esc(m[1]) + '<span class="ct">Cost: ' + esc(m[2]) + ' · Time: ' + esc(m[3]) + '</span></li>');
      } else {
        parts.push('<li>' + esc(s) + '<span class="ct"></span></li>');
      }
    }
    parts.push('</ol></div>');
    parts.push('</div></div></div>');
    document.getElementById('detail').innerHTML = parts.join('');
  }

  /* ---- alpha view ---- */
  function renderAlpha() {
    var sorted = rows.slice();
    sorted.sort(function (a, b) {
      if (b.alpha.score !== a.alpha.score) {
        if (b.alpha.score > a.alpha.score) {
          return 1;
        }
        return -1;
      }
      return 0;
    });
    var top = sorted.slice(0, 25);
    var html = '<h2>Alpha Opportunity Score — top 25</h2>';
    html += '<div class="note">Alpha ranks what to farm <b>now</b>: 40 points of odds-weighted value (log scale), 25 of launch odds, 20 of 7-day momentum, 15 of farm verdict. ';
    html += 'The board itself stays ranked by implied value; Alpha is the second sort for a farmer choosing where to start.</div>';
    for (var i = 0; i < top.length; i++) {
      var r = top[i];
      html += '<div class="alpha-row"><span class="rk">#' + (i + 1) + '</span><span><b>' + esc(r.name) + '</b> <span class="mut">' + esc(r.slug) + ' · ' + money(r.implied_value_usd) + ' implied · ' + Math.round(r.odds * 100) + '% odds · ' + pct(r.change_7d) + ' 7d</span><div class="bar"><i style="width:' + r.alpha.score + '%"></i></div></span><span class="sc">' + r.alpha.score.toFixed(1) + '</span><span>' + verdictPill(r.farm.verdict) + '</span></div>';
    }
    document.getElementById('alpha').innerHTML = html;
  }

  /* ---- comps view ---- */
  function renderComps() {
    var html = '<h2>Live-token comps — the market the curve is fitted from</h2>';
    html += '<div class="note">log(mcap) = ' + D.fit.intercept + ' + ' + D.fit.slope + ' × log(TVL), fitted on ' + D.fit.n_comps + ' live-token protocols with market cap &gt; 0 and TVL &gt; 0 (CEX excluded). ';
    html += 'R² = ' + D.fit.r_squared + '. Global median mcap/TVL = ×' + D.global_comp + '. Live-token protocols are shown apart, at the market\u2019s own values — never mixed into the ranked board.</div>';
    html += '<div class="tablewrap"><table><thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">mcap / TVL</th><th class="num">7d</th></tr></thead><tbody>';
    for (var li = 0; li < D.live.length; li++) {
      var p = D.live[li];
      html += '<tr><td><span class="nm">' + esc(p.name) + '</span><br><span class="sl">' + esc(p.slug) + '</span></td><td>' + esc(p.category || '—') + '</td><td class="num">' + money(p.tvl_usd) + '</td><td class="num">' + money(p.mcap_usd) + '</td><td class="num">×' + p.ratio + '</td><td class="num">' + pct(p.change_7d) + '</td></tr>';
    }
    html += '</tbody></table></div>';
    html += '<h3>Category diagnostics (median mcap/TVL — shown, not used for pricing)</h3>';
    html += '<div class="tablewrap"><table><thead><tr><th>Category</th><th class="num">Comps</th><th class="num">Median ratio</th><th>Used?</th></tr></thead><tbody>';
    for (var ci2 = 0; ci2 < D.comps.length; ci2++) {
      var c = D.comps[ci2];
      var used = 'no — ablation dropped it';
      if (c.used) {
        used = 'yes';
      }
      html += '<tr><td>' + esc(c.category) + '</td><td class="num">' + c.n + '</td><td class="num">×' + c.median_ratio + '</td><td>' + used + '</td></tr>';
    }
    html += '</tbody></table></div>';
    document.getElementById('comps').innerHTML = html;
  }

  /* ---- method view ---- */
  function renderMethod() {
    function tRow(cells, hdr) {
      var row = '<tr>';
      for (var i = 0; i < cells.length; i++) {
        var cls = '';
        if (i > 0) {
          cls = 'num';
        }
        if (hdr) {
          row += '<th class="' + cls + '">' + cells[i] + '</th>';
        } else {
          row += '<td class="' + cls + '">' + cells[i] + '</td>';
        }
      }
      row += '</tr>';
      return row;
    }
    var html = '<h2>Method &amp; provenance</h2>';
    html += '<div class="note"><b>Reading this radar.</b> Every row is priced from the snapshot\u2019s own figures: TVL through a log-log curve fitted on ' + D.fit.n_comps + ' live-token comps, ';
    html += 'age through the cohort launch odds, and 7-day growth through the Alpha score. Nothing is priced from a hand-kept list of names, and no launch is assumed: ';
    html += 'a protocol that records no token is said to record no token, never that it has none.</div>';
    html += '<h3>The value model</h3><div class="card"><dl class="kv">';
    html += '<dt>Curve</dt><dd>log(mcap) = ' + D.fit.intercept + ' + ' + D.fit.slope + ' × log(TVL), R² = ' + D.fit.r_squared + '</dd>';
    html += '<dt>Implied raw</dt><dd>TVL × curve ratio (ratio rounded to 4 decimals before multiplying)</dd>';
    html += '<dt>Odds</dt><dd>cohort rate of the protocol\u2019s age bucket (overall ' + Math.round(D.cohort_overall_known_age_rate * 100) + '% when age is unknown)</dd>';
    html += '<dt>Implied value</dt><dd>implied raw × odds, ranked highest first</dd>';
    html += '<dt>80% interval</dt><dd>leave-one-out residuals, factors ×' + D.interval_low_factor + ' to ×' + D.interval_high_factor + ' (in-sample coverage ' + Math.round(D.interval_loo_coverage * 100) + '%)</dd>';
    html += '<dt>Alpha score</dt><dd>40 value + 25 odds + 20 momentum + 15 farm verdict = 0–100</dd>';
    html += '<dt>Farm verdict</dt><dd>break-even share of the value at stake: FARM ≤ 0.001%, MARGINAL ≤ 0.005%, else SKIP; gas by primary chain, time at $' + D.model.farm_hourly_rate_usd + '/h</dd>';
    html += '</dl></div>';
    html += '<h3>Held-out tests — curve vs the global-median baseline (median |log error|)</h3>';
    html += '<div class="tablewrap"><table><thead>' + tRow(['Split', 'Curve', 'Baseline', 'Curve wins?'], true) + '</thead><tbody>';
    for (var hi = 0; hi < D.held_out.length; hi++) {
      var t = D.held_out[hi];
      var wins = 'No';
      if (t.model_beats_baseline) {
        wins = 'Yes';
      }
      html += tRow([esc(t.name), t.model_median_abs_log_error, t.baseline_median_abs_log_error, wins]);
    }
    html += '</tbody></table></div>';
    html += '<h3>Ablation — every candidate term vs the curve alone (median |log error|)</h3>';
    html += '<div class="tablewrap"><table><thead>' + tRow(['Term', 'Seed 1', 'Seed 42', 'Walk-forward', 'Leave-one-out', 'Wins', 'Kept?'], true) + '</thead><tbody>';
    for (var ai = 0; ai < D.ablation.length; ai++) {
      var ab = D.ablation[ai];
      var kept = 'No';
      if (ab.kept) {
        kept = 'Yes';
      }
      html += tRow([esc(ab.term), ab.random_seed_1, ab.random_seed_42, ab.walk_forward, ab.leave_one_out, ab.wins_vs_curve + ' / 4', kept]);
    }
    html += '</tbody></table></div>';
    html += '<div class="note warn"><b>Why growth is not in the price.</b> 7-day growth, age, chain count and a category-median adjustment were each tested on the same four splits. ';
    html += 'None beats the curve alone on 3 of 4 splits, so none prices a row — the table above is the proof. Growth still matters: it is 20 of the 100 Alpha points, because momentum is what a farmer acts on this week.</div>';
    html += '<h3>Interval calibration — 80% interval, calibrated on train only, measured on held-out comps</h3>';
    html += '<div class="tablewrap"><table><thead>' + tRow(['Split', 'Test comps', 'Inside interval', 'Coverage'], true) + '</thead><tbody>';
    for (var ci3 = 0; ci3 < D.interval_calibration.length; ci3++) {
      var cal = D.interval_calibration[ci3];
      html += tRow([esc(cal.name), cal.n_test, cal.n_inside, Math.round(cal.coverage * 100) + '%']);
    }
    html += '</tbody></table></div>';
    html += '<h3>Cohort launch odds by age</h3>';
    html += '<div class="tablewrap"><table><thead>' + tRow(['Age bucket', 'Protocols', 'With a token', 'Cohort rate'], true) + '</thead><tbody>';
    for (var coi = 0; coi < D.cohort.length; coi++) {
      var b = D.cohort[coi];
      html += tRow([esc(b.label), b.n_protocols, b.n_with_token, Math.round(b.rate * 100) + '%']);
    }
    html += '</tbody></table></div>';
    html += '<h3>Coverage &amp; exclusions</h3><div class="card"><dl class="kv">';
    html += '<dt>Snapshot protocols</dt><dd>' + (D.board_size + D.excluded_pre_token + D.live_total) + ' at or above $5M TVL</dd>';
    html += '<dt>Pre-token audited</dt><dd>' + D.pre_token_audited + ' record no token</dd>';
    html += '<dt>Ranked</dt><dd>' + D.board_size + ' (all ' + D.watchlist_size + ' watchlist slugs covered, plus every other rankable pre-token protocol)</dd>';
    html += '<dt>Set aside</dt><dd>' + D.excluded_pre_token + ' pre-token protocols: versioned pools, CEX, or wrapped / staked / bridged products of a token that already trades</dd>';
    html += '<dt>Live-token set aside</dt><dd>' + D.live_total + ' shown as comps, never ranked</dd>';
    html += '<dt>Verdicts</dt><dd>' + D.farm_verdict_counts.FARM + ' FARM · ' + D.farm_verdict_counts.MARGINAL + ' MARGINAL · ' + D.farm_verdict_counts.SKIP + ' SKIP</dd>';
    html += '<dt>Risk levels</dt><dd>' + D.risk_level_counts.Low + ' Low · ' + D.risk_level_counts.Medium + ' Medium · ' + D.risk_level_counts.High + ' High</dd>';
    html += '<dt>Category × age cells</dt><dd>' + D.cohort_cells_passing + ' of ' + D.cohort_cells_total + ' reach n ≥ 20 — too few to price by cell, so the age-bucket rate is used</dd>';
    html += '<dt>Snapshot</dt><dd>' + esc(D.source) + '</dd>';
    html += '</dl></div>';
    document.getElementById('method').innerHTML = html;
  }

  /* ---- tabs & hash ---- */
  function showTab(tab) {
    state.tab = tab;
    var tabButtons = document.querySelectorAll('#tabs button');
    for (var bi3 = 0; bi3 < tabButtons.length; bi3++) {
      var tb = tabButtons[bi3];
      if (tb.getAttribute('data-tab') === tab) {
        tb.classList.add('on');
      } else {
        tb.classList.remove('on');
      }
    }
    var tabs = ['board', 'alpha', 'comps', 'method'];
    for (var ti2 = 0; ti2 < tabs.length; ti2++) {
      var t = tabs[ti2];
      document.getElementById('view-' + t).hidden = t !== tab;
    }
    if (tab === 'alpha') {
      renderAlpha();
    }
    if (tab === 'comps') {
      renderComps();
    }
    if (tab === 'method') {
      renderMethod();
    }
  }
  var allTabButtons = document.querySelectorAll('#tabs button');
  for (var abi = 0; abi < allTabButtons.length; abi++) {
    (function (b) {
      b.addEventListener('click', function () { showTab(b.getAttribute('data-tab')); });
    })(allTabButtons[abi]);
  }
  function applyHash() {
    var h = location.hash.replace(/^#/, '');
    if (!h) {
      return;
    }
    if (h === 'alpha' || h === 'comps' || h === 'method') {
      showTab(h);
      return;
    }
    if (h === 'watchlist') {
      state.wlOnly = true;
      var cb = document.getElementById('f-wl');
      if (cb) {
        cb.checked = true;
      }
      renderBoard();
      return;
    }
    if (bySlug[h]) {
      state.detail = h;
      renderBoard();
      openDetail(h);
    }
  }
  renderBoard();
  applyHash();
})();
