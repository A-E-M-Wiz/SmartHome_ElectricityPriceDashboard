/*
 * Hulen – Electricity price card
 * A self-contained Lovelace custom card (no external libraries, fonts or CDNs).
 *
 * The card only DISPLAYS values. All calculations (averages, cheapest/most expensive
 * windows, price levels, savings, recommendations) are made in Home Assistant by
 * template sensors – see ha_config/templates/electricity_price.yaml. The only data the
 * card draws by itself is raw price history (the grey "past" bars).
 *
 * Chart: wide cards show past 24 h | all known prices | next 24 forecast hours in one chart;
 * narrow cards show one part at a time (buttons). Too many bars -> the chart scrolls sideways.
 *
 * Install: via Marketplace/HACS ("Add from a GitHub link", type Dashboard), or copy to
 * /config/www/ and add the dashboard resource /local/hulen-electricity-card.js?v=<N> (JavaScript module).
 *
 * Configuration – every entity is required:
 *   type: custom:hulen-electricity-card
 *   area_label: DK2              # optional chip text
 *   decimal: ","                 # optional decimal separator
 *   wide_breakpoint: 900         # optional: card width (px) for the combined 48 h chart
 *   entities:
 *     current_price:        sensor.electricity_price_current_price_vat          # also used for the past 24 h (history)
 *     current_vs_average:   sensor.electricity_price_current_vs_today_average   # % above/below today's average
 *     level:                sensor.electricity_price_level                      # state + range_position/range_label
 *     outlook:              sensor.electricity_price_outlook                    # attributes "known" + "forecast" (chart bars)
 *     average:              sensor.electricity_price_today_average
 *     lowest:               sensor.electricity_price_next_24h_lowest            # attributes start, hours (how many are known)
 *     highest:              sensor.electricity_price_next_24h_highest
 *     cheap_period:         sensor.electricity_price_cheap_period               # state = start; attributes status, end, hours, average
 *     cheapest_3h_start:    sensor.electricity_price_cheapest_3h_start              # state = start; attributes status, end
 *     cheapest_3h_average:  sensor.electricity_price_cheapest_3h_average
 *     peak_period:          sensor.electricity_price_peak_period                # state = start; attributes status, end, hours, average, next_start, next_end
 *     dishwasher_best_start: sensor.dishwasher_best_start_time
 *     dishwasher_cost_now:  sensor.dishwasher_cost_if_started_now
 *     dishwasher_cost_best: sensor.dishwasher_cost_at_best_start
 *     dishwasher_saving:    sensor.dishwasher_saving_at_best_start             # attribute "recommendation"
 */

const CARD_VERSION = '1.2.0';
const HOUR = 3600000;
const WAITING = 'Waiting for tomorrow’s prices';

const REQUIRED_ENTITIES = [
  'current_price', 'current_vs_average', 'level', 'average', 'lowest', 'highest',
  'cheap_period', 'cheapest_3h_start', 'cheapest_3h_average', 'peak_period',
  'dishwasher_best_start', 'dishwasher_cost_now', 'dishwasher_cost_best', 'dishwasher_saving',
  'outlook',
];

const RANGE_TEXT = {
  low: ['Near the low', 'cheap'],
  mid: ['Mid-range', 'normal'],
  peak: ['Near the peak', 'expensive'],
};

const COLORS = {
  cheap: '#34e3b0',
  normal: '#9d8cff',
  expensive: '#ff8a5c',
  past: '#5d6a82',
};

const STYLE = `
:host { display: block; }
ha-card {
  position: relative;
  overflow: hidden;
  color: #e6edf7;
  border-radius: 22px;
  border: 1px solid rgba(110, 160, 255, 0.22);
  background:
    radial-gradient(90% 60% at 0% 0%, rgba(56, 110, 220, 0.28) 0%, rgba(56, 110, 220, 0) 60%),
    radial-gradient(70% 50% at 100% 100%, rgba(52, 227, 176, 0.10) 0%, rgba(52, 227, 176, 0) 60%),
    linear-gradient(180deg, #0d1730 0%, #080f20 100%);
  box-shadow: 0 20px 45px -20px rgba(0, 0, 0, 0.8), inset 0 1px 0 rgba(255, 255, 255, 0.06);
  font-family: Inter, "Segoe UI", Roboto, system-ui, sans-serif;
}
.wrap { container-type: inline-size; padding: 18px; display: flex; flex-direction: column; gap: 14px; }
.mono { font-family: "JetBrains Mono", "SF Mono", "Cascadia Mono", Consolas, ui-monospace, monospace; font-variant-numeric: tabular-nums; }
.lbl { font-size: 10.5px; letter-spacing: 0.14em; text-transform: uppercase; color: #8aa0c4; font-weight: 600; }

.top { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
.brand { display: flex; gap: 10px; align-items: center; font-size: 12px; letter-spacing: 0.2em; font-weight: 700; color: #d4e3ff; text-transform: uppercase; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: #4fd1ff; box-shadow: 0 0 10px #4fd1ff, 0 0 2px #fff; animation: pulse 2.4s ease-in-out infinite; }
@keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
.chips { display: flex; gap: 6px; flex-wrap: wrap; }
.chip { font-size: 10px; letter-spacing: 0.12em; text-transform: uppercase; padding: 4px 10px; border-radius: 999px;
  border: 1px solid rgba(140, 170, 230, 0.28); color: #a9bbdb; background: rgba(255, 255, 255, 0.03); font-weight: 600; }
.chip.ok { color: ${COLORS.cheap}; border-color: rgba(52, 227, 176, 0.45); }

.panel { position: relative; background: linear-gradient(180deg, rgba(255, 255, 255, 0.05), rgba(255, 255, 255, 0.015));
  border: 1px solid rgba(120, 165, 255, 0.16); border-radius: 16px; padding: 14px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05); }
.cheap { color: ${COLORS.cheap}; } .normal { color: ${COLORS.normal}; } .expensive { color: ${COLORS.expensive}; }

.hero { display: grid; grid-template-columns: 1.35fr 1fr; gap: 12px; }
.now { overflow: hidden; }
.now::before { content: ""; position: absolute; left: 0; top: 14px; bottom: 14px; width: 3px; border-radius: 3px;
  background: currentColor; box-shadow: 0 0 12px currentColor; }
.now .big { display: flex; align-items: baseline; margin: 8px 0 10px; color: #f3f7ff; }
.num { font-size: 54px; font-weight: 600; line-height: 1; letter-spacing: -0.02em; text-shadow: 0 0 24px rgba(120, 170, 255, 0.35); }
.unit { font-size: 14px; color: #8aa0c4; margin-left: 8px; }
.row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.lvl { display: inline-flex; align-items: center; padding: 5px 12px; border-radius: 999px; font-size: 11px; letter-spacing: 0.16em;
  font-weight: 700; border: 1px solid currentColor; background: rgba(0, 0, 0, 0.2);
  box-shadow: 0 0 16px -4px currentColor, inset 0 0 12px -6px currentColor; }
.delta { font-size: 13px; color: #b9c7e0; }
.mini { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
.m { display: flex; flex-direction: column; justify-content: space-between; gap: 8px; padding: 12px; }
.mv { font-size: 22px; font-weight: 600; color: #f3f7ff; }
.mv small { font-size: 11px; color: #8aa0c4; font-weight: 500; margin-left: 4px; }
.ms { font-size: 11px; color: #8aa0c4; }

.chart .ph { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; gap: 8px; flex-wrap: wrap; }
.phl { display: flex; flex-direction: column; gap: 5px; }
.avg { display: inline-flex; align-items: center; gap: 6px; font-size: 10px; letter-spacing: 0.12em; text-transform: uppercase; color: #8aa0c4; }
.avg i { display: inline-block; width: 16px; border-top: 1.5px dashed rgba(230, 237, 247, 0.55); }
.seg { display: inline-flex; border: 1px solid rgba(120, 165, 255, 0.25); border-radius: 999px; padding: 2px; background: rgba(0, 0, 0, 0.25); }
.seg button { all: unset; cursor: pointer; font-size: 10px; letter-spacing: 0.12em; padding: 5px 12px; border-radius: 999px;
  color: #8aa0c4; font-weight: 700; text-transform: uppercase; }
.seg button.on { background: linear-gradient(180deg, #2c4f96, #1b3266); color: #fff; box-shadow: 0 0 14px -3px rgba(79, 140, 255, 0.8); }
svg { display: block; width: 100%; height: auto; overflow: visible; }
.scroller { overflow-x: auto; overflow-y: hidden; scrollbar-width: thin; scrollbar-color: rgba(120,165,255,0.3) transparent; margin: 0 -4px; padding: 0 4px; }
.chip.fc { color: #c9b8ff; border-color: rgba(157,140,255,0.45); }
svg text { font-family: "JetBrains Mono", "SF Mono", "Cascadia Mono", Consolas, ui-monospace, monospace; }

.tiles { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
.tile { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.th { display: flex; align-items: center; gap: 8px; }
.th ha-icon { --mdc-icon-size: 18px; color: #6fb6ff; filter: drop-shadow(0 0 6px rgba(79, 160, 255, 0.6)); }
.tv { font-size: 26px; font-weight: 600; color: #f3f7ff; margin-top: 4px; white-space: nowrap; }
.ts { font-size: 12px; color: #b9c7e0; }
.tf { font-size: 11.5px; color: #8aa0c4; margin-top: auto; padding-top: 6px; border-top: 1px solid rgba(120, 165, 255, 0.12); }
.rnow { position: absolute; bottom: 19px; left: 2px; transform: translateX(-50%); white-space: nowrap; font-size: 10px; font-weight: 700;
  color: #fff; padding: 2px 7px; border-radius: 999px; background: #0b1428; border: 1px solid rgba(255, 255, 255, 0.7); }
.rnow.right { transform: translateX(-100%); } .rnow.left { transform: none; left: 0; }
.rends { display: flex; justify-content: space-between; font-size: 10.5px; }
.rng { position: relative; height: 6px; border-radius: 6px; margin: 30px 0 4px;
  background: linear-gradient(90deg, ${COLORS.cheap}, ${COLORS.normal}, ${COLORS.expensive}); opacity: 0.9; }
.rmark { position: absolute; top: -4px; width: 4px; height: 14px; margin-left: -2px; border-radius: 3px; background: #fff; box-shadow: 0 0 8px #fff; }
.alert { padding: 16px; color: #ffb38f; }
.tv.cheap, .mv.cheap { color: ${COLORS.cheap}; }
.tv.normal, .mv.normal { color: ${COLORS.normal}; }
.tv.expensive, .mv.expensive { color: ${COLORS.expensive}; }

@container (max-width: 760px) {
  .hero { grid-template-columns: 1fr; }
  .tiles { grid-template-columns: 1fr 1fr; }
}
@container (max-width: 420px) {
  .wrap { padding: 14px; gap: 12px; }
  .num { font-size: 46px; }
  .tv { font-size: 21px; }
  .mv { font-size: 18px; }
  .m { padding: 10px; }
  .tiles { gap: 10px; }
}
`;

class HulenElectricityCard extends HTMLElement {
  setConfig(config) {
    const ents = (config && config.entities) || {};
    const missing = REQUIRED_ENTITIES.filter((k) => !ents[k]);
    if (missing.length) {
      throw new Error(`hulen-electricity-card: missing entities in the card config: ${missing.join(', ')}`);
    }
    this._config = Object.assign({ area_label: '', decimal: ',', wide_breakpoint: 900 }, config);
    this._ents = ents;
    if (!this._view) this._view = 'next';
    if (!this.shadowRoot) {
      this.attachShadow({ mode: 'open' });
      this.shadowRoot.innerHTML = `<style>${STYLE}</style><ha-card><div class="wrap" id="root"></div></ha-card>`;
      this.shadowRoot.addEventListener('click', (ev) => {
        const btn = ev.target.closest('[data-view]');
        if (btn) {
          this._view = btn.dataset.view;
          this._render();
        }
      });
    }
    this._historyHour = null;
    this._render();
  }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    if (!this._ents) return;
    const ids = Object.values(this._ents);
    if (!old || ids.some((id) => old.states[id] !== hass.states[id])) this._render();
    this._fetchHistory();
  }

  connectedCallback() {
    this._timer = setInterval(() => {
      this._fetchHistory();
      this._render();
    }, 60000);
    this._resize = new ResizeObserver(() => {
      const w = Math.round(this.clientWidth);
      if (w && w !== this._width) {
        this._width = w;
        this._render();
      }
    });
    this._resize.observe(this);
  }

  disconnectedCallback() {
    clearInterval(this._timer);
    if (this._resize) this._resize.disconnect();
  }

  getCardSize() {
    return 10;
  }

  getGridOptions() {
    return { columns: 'full', rows: 'auto', min_columns: 6 };
  }

  /* ---------- entity access ---------- */

  _st(key) {
    return this._hass.states[this._ents[key]];
  }

  _num(key) {
    const s = this._st(key);
    const v = s ? parseFloat(s.state) : NaN;
    return Number.isFinite(v) ? v : NaN;
  }

  _time_of(key) {
    const s = this._st(key);
    const t = s ? Date.parse(s.state) : NaN;
    return Number.isFinite(t) ? t : NaN;
  }

  _attr(key, name) {
    const s = this._st(key);
    return s && s.attributes ? s.attributes[name] : undefined;
  }

  /* ---------- past 24 h: raw recorded prices (display only) ---------- */

  async _fetchHistory() {
    if (!this._hass || !this._ents || this._historyBusy) return;
    const hourNow = Math.floor(Date.now() / HOUR) * HOUR;
    if (this._historyHour === hourNow) return;
    this._historyBusy = true;
    const id = this._ents.current_price;
    try {
      const res = await this._hass.callWS({
        type: 'history/history_during_period',
        start_time: new Date(hourNow - 25 * HOUR).toISOString(),
        end_time: new Date(Date.now()).toISOString(),
        entity_ids: [id],
        minimal_response: true,
        no_attributes: true,
        significant_changes_only: false,
      });
      this._history = ((res && res[id]) || [])
        .map((p) => [(p.lu || p.lc || 0) * 1000, parseFloat(p.s)])
        .filter((p) => Number.isFinite(p[1]));
    } catch (err) {
      console.warn('hulen-electricity-card: history unavailable', err);
      this._history = this._history || [];
    }
    this._historyHour = hourNow;
    this._historyBusy = false;
    this._render();
  }

  // Time-weighted mean of the recorded price within one hour, for drawing a grey bar.
  _historyBar(hourStart) {
    const pts = this._history || [];
    let sum = 0;
    let dur = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = Math.max(pts[i][0], hourStart);
      const b = Math.min(i + 1 < pts.length ? pts[i + 1][0] : Date.now(), hourStart + HOUR);
      if (b > a) {
        sum += pts[i][1] * (b - a);
        dur += b - a;
      }
    }
    return dur >= HOUR * 0.25 ? sum / dur : null;
  }

  _bars(list, kind, now) {
    return (Array.isArray(list) ? list : [])
      .map((h) => ({ t: Date.parse(h.start), v: Number(h.price), kind, level: h.level, average: parseFloat(h.average) }))
      .filter((b) => Number.isFinite(b.t) && Number.isFinite(b.v) && b.t + HOUR > now);
  }

  _collect() {
    const now = Date.now();
    const nowHour = Math.floor(now / HOUR) * HOUR;
    // "known" = all published prices from now; "forecast" = the next 24 forecast hours after them
    const next = this._bars(this._attr('outlook', 'known'), 'known', now);
    const forecast = this._bars(this._attr('outlook', 'forecast'), 'forecast', now);
    if (!next.length) return null;
    const past = [];
    for (let i = 24; i >= 1; i--) {
      const h = nowHour - i * HOUR;
      past.push({ t: h, v: this._historyBar(h), kind: 'past' });
    }
    return { now, nowHour, next, forecast, past, avg: this._num('average'), knownEnd: this._time_of('outlook') };
  }

  /* ---------- formatting ---------- */

  _tz() {
    return (this._hass && this._hass.config && this._hass.config.time_zone) || undefined;
  }

  _fmt(opts) {
    const key = JSON.stringify(opts);
    this._fmts = this._fmts || {};
    if (!this._fmts[key]) this._fmts[key] = new Intl.DateTimeFormat('en-GB', Object.assign({ timeZone: this._tz() }, opts));
    return this._fmts[key];
  }

  _time(t) {
    return Number.isFinite(t) ? this._fmt({ hour: '2-digit', minute: '2-digit', hour12: false }).format(t) : '–';
  }

  _hh(t) {
    return this._fmt({ hour: '2-digit', hour12: false }).format(t).padStart(2, '0');
  }

  _day(t) {
    return this._fmt({ weekday: 'short', day: 'numeric' }).format(t).toUpperCase();
  }

  _n(v, d = 2) {
    return Number.isFinite(v) ? v.toFixed(d).replace('.', this._config.decimal) : '–';
  }

  _in(ms) {
    const m = Math.max(0, Math.round(ms / 60000));
    if (m < 1) return 'now';
    const h = Math.floor(m / 60);
    return h ? `in ${h} h ${String(m % 60).padStart(2, '0')} min` : `in ${m} min`;
  }

  /* ---------- chart ---------- */

  // visibleW = space in the panel. If the bars would get narrower than minStep the chart
  // gets wider than the panel and can be scrolled sideways.
  _chart(bars, visibleW, d, minStep) {
    const H = visibleW < 500 ? 250 : 270;
    const padL = 30;
    const padR = 6;
    const padT = 32;
    const padB = 24;
    const width = Math.round(Math.max(visibleW, padL + padR + bars.length * minStep));
    const plotW = width - padL - padR;
    const plotH = H - padT - padB;
    const n = bars.length;
    if (!n) return '';
    const step = plotW / n;
    const bw = Math.max(2, step * 0.72);
    const values = bars.flatMap((b) => [b.v, b.average]).filter(Number.isFinite);
    const vmax = Math.max(...values, 0.5);
    const ymax = vmax / 0.8; // leave head-room for the price labels
    const y = (v) => padT + (1 - v / ymax) * plotH;
    const t0 = bars[0].t;
    const xOf = (t) => padL + ((t - t0) / HOUR) * step;

    const tickStep = ymax > 6 ? 2 : ymax > 2.5 ? 1 : 0.5;
    const sizing = width > visibleW ? ` style="width:${width}px;max-width:none"` : '';
    let svg =`<svg viewBox="0 0 ${width} ${H}"${sizing} role="img" aria-label="Hourly electricity price">`;
    svg += '<defs>';
    for (const [k, col] of Object.entries(COLORS)) {
      const top = k === 'past' ? 0.75 : 1;
      svg += `<linearGradient id="g-${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity="${top}"/><stop offset="1" stop-color="${col}" stop-opacity="0.28"/></linearGradient>`;
    }
    svg += '<filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>';
    svg += '</defs>';

    // grid + y axis
    for (let v = tickStep; v < ymax; v += tickStep) {
      const yy = y(v).toFixed(1);
      svg += `<line x1="${padL}" x2="${width - padR}" y1="${yy}" y2="${yy}" stroke="rgba(140,170,230,0.10)" stroke-dasharray="2 4"/>`;
      svg += `<text x="${padL - 6}" y="${yy}" fill="#5f7398" font-size="9.5" text-anchor="end" dominant-baseline="middle">${this._n(v, tickStep < 1 ? 1 : 0)}</text>`;
    }
    svg += `<line x1="${padL}" x2="${width - padR}" y1="${padT + plotH}" y2="${padT + plotH}" stroke="rgba(140,170,230,0.25)"/>`;

    // average line: one piece per day, because every hour is compared with the average of its own day
    for (let i = 0, from = 0; i < n; i++) {
      if (i + 1 < n && bars[i + 1].average === bars[from].average) continue;
      if (Number.isFinite(bars[from].average)) {
        const ya = y(bars[from].average).toFixed(1);
        svg += `<line x1="${(padL + step * from).toFixed(1)}" x2="${(padL + step * (i + 1)).toFixed(1)}" y1="${ya}" y2="${ya}" stroke="rgba(230,237,247,0.35)" stroke-dasharray="5 4"/>`;
      }
      from = i + 1;
    }

    // NOW marker (drawn behind the bars and labels)
    this._lastNowX = null;
    if (d.now >= t0 && d.now <= t0 + n * HOUR) {
      this._lastNowX = xOf(d.now);
      const xn = xOf(d.now).toFixed(1);
      svg += `<line x1="${xn}" x2="${xn}" y1="${padT - 4}" y2="${padT + plotH}" stroke="#ffffff" stroke-opacity="0.45" stroke-width="1"/>`;
      svg += `<rect x="${+xn - 17}" y="${padT - 18}" width="34" height="14" rx="7" fill="#0b1428" stroke="#ffffff" stroke-opacity="0.75"/>`;
      svg += `<text x="${xn}" y="${padT - 10.5}" fill="#fff" font-size="8.5" font-weight="700" text-anchor="middle" dominant-baseline="middle" letter-spacing="1">NOW</text>`;
    }

    const labelFont = Math.max(8, Math.min(11, step * 0.72));
    const vertical = step < 34;
    const hourEvery = step >= 17 ? 1 : step >= 9 ? 2 : 3;

    bars.forEach((b, i) => {
      const cx = padL + step * i + step / 2;
      const x = cx - bw / 2;
      const isNow = b.t === d.nowHour;
      const hh = this._hh(b.t);

      // separators: midnight (day label) and the start of the forecast
      const fcStart = b.kind === 'forecast' && i > 0 && bars[i - 1].kind !== 'forecast';
      if ((hh === '00' && i > 0) || fcStart) {
        const xs = (padL + step * i).toFixed(1);
        const label = [hh === '00' ? this._day(b.t) : '', fcStart ? 'FORECAST' : ''].filter(Boolean).join(' · ');
        svg += `<line x1="${xs}" x2="${xs}" y1="4" y2="${padT + plotH}" stroke="rgba(140,170,230,0.28)" stroke-dasharray="3 3"/>`;
        svg += `<text x="${+xs + 5}" y="10" fill="#8aa0c4" font-size="9.5" letter-spacing="1.2">${label}</text>`;
      }

      // hour label
      if (i % hourEvery === 0 || isNow) {
        svg += `<text x="${cx.toFixed(1)}" y="${H - 7}" fill="${isNow ? '#ffffff' : '#6d80a3'}" font-size="${isNow ? 10.5 : 9.5}" font-weight="${isNow ? 700 : 400}" text-anchor="middle">${hh}</text>`;
      }

      if (!Number.isFinite(b.v)) return;
      const key = b.kind === 'past' ? 'past' : COLORS[b.level] ? b.level : 'normal';
      const col = COLORS[key];
      const yt = y(b.v);
      const yb = padT + plotH;
      const r = Math.min(4, bw / 2, yb - yt);
      const path = `M${x.toFixed(1)},${yb} V${(yt + r).toFixed(1)} Q${x.toFixed(1)},${yt.toFixed(1)} ${(x + r).toFixed(1)},${yt.toFixed(1)} H${(x + bw - r).toFixed(1)} Q${(x + bw).toFixed(1)},${yt.toFixed(1)} ${(x + bw).toFixed(1)},${(yt + r).toFixed(1)} V${yb} Z`;
      if (b.kind === 'forecast') {
        svg += `<path d="${path}" fill="url(#g-${key})" fill-opacity="0.28" stroke="${col}" stroke-opacity="0.85" stroke-width="1.2" stroke-dasharray="3 2"/>`;
      } else {
        svg += `<path d="${path}" fill="url(#g-${key})"${isNow ? ' filter="url(#glow)"' : ''}/>`;
        if (b.kind !== 'past') svg += `<rect x="${x.toFixed(1)}" y="${yt.toFixed(1)}" width="${bw.toFixed(1)}" height="1.6" rx="0.8" fill="${col}" opacity="0.95"/>`;
      }

      // price label
      const txtCol = b.kind === 'past' ? '#8794ab' : col;
      const op = b.kind === 'forecast' ? 0.75 : 1;
      const txt = this._n(b.v);
      // dark outline so lines behind the number (e.g. the average line) do not cut through it
      const halo = ' stroke="#0c1630" stroke-width="3" stroke-linejoin="round" paint-order="stroke"';
      if (vertical) {
        svg += `<text transform="translate(${cx.toFixed(1)},${(yt - 5).toFixed(1)}) rotate(-90)" fill="${txtCol}" fill-opacity="${op}" font-size="${labelFont.toFixed(1)}" font-weight="${isNow ? 700 : 500}" dominant-baseline="central"${halo}>${txt}</text>`;
      } else {
        svg += `<text x="${cx.toFixed(1)}" y="${(yt - 6).toFixed(1)}" fill="${txtCol}" fill-opacity="${op}" font-size="${labelFont.toFixed(1)}" font-weight="${isNow ? 700 : 500}" text-anchor="middle"${halo}>${txt}</text>`;
      }
    });

    return svg + '</svg>';
  }

  /* ---------- render ---------- */

  _render() {
    const root = this.shadowRoot && this.shadowRoot.getElementById('root');
    if (!root || !this._hass || !this._config) return;
    const c = this._config;

    const brand = `<div class="brand"><span class="dot"></span>Electricity price</div>`;
    const missing = REQUIRED_ENTITIES.filter((k) => !this._st(k)).map((k) => `${k}: ${this._ents[k]}`);
    if (missing.length) {
      root.innerHTML = `<div class="top">${brand}</div>
        <div class="panel alert">Entity not found – check the card configuration:<br>${missing.join('<br>')}</div>`;
      return;
    }
    const d = this._collect();
    if (!d || !d.next.length) {
      root.innerHTML = `<div class="top">${brand}</div>
        <div class="panel alert">Price data is unavailable right now.</div>`;
      return;
    }
    const width = this._width || this.clientWidth || 400;
    const wide = width >= c.wide_breakpoint;

    // ----- hero -----
    const current = this._num('current_price');
    const lvl = this._st('level').state;
    const lvlClass = ['cheap', 'normal', 'expensive'].includes(lvl) ? lvl : '';
    const pct = this._num('current_vs_average');
    const nextHour = d.next[1];
    const lowT = Date.parse(this._attr('lowest', 'start'));
    const highT = Date.parse(this._attr('highest', 'start'));
    // fewer than 24 hours are known until tomorrow's prices are published
    const span = `${Number(this._attr('lowest', 'hours')) || 24} h`;
    const hero = `
      <div class="hero">
        <div class="panel now ${lvlClass}">
          <div class="lbl">Now · ${this._time(d.nowHour)}–${this._time(d.nowHour + HOUR)}</div>
          <div class="big"><span class="num mono">${this._n(current)}</span><span class="unit">kr/kWh</span></div>
          <div class="row">${lvlClass ? `<span class="lvl ${lvlClass}">${lvl.toUpperCase()}</span>` : ''}
            <span class="delta">${Number.isFinite(pct) ? `${pct > 0 ? '+' : ''}${Math.round(pct)} % vs. today’s average` : ''}</span></div>
        </div>
        <div class="mini">
          <div class="panel m"><div class="lbl">Next hour</div>
            <div class="mv mono ${nextHour ? nextHour.level : ''}">${nextHour ? this._n(nextHour.v) : '–'}</div>
            <div class="ms">${nextHour ? this._time(nextHour.t) : ''}</div></div>
          <div class="panel m"><div class="lbl">${span} low</div>
            <div class="mv mono cheap">${this._n(this._num('lowest'))}</div>
            <div class="ms">${this._time(lowT)}</div></div>
          <div class="panel m"><div class="lbl">${span} high</div>
            <div class="mv mono expensive">${this._n(this._num('highest'))}</div>
            <div class="ms">${this._time(highT)}</div></div>
        </div>
      </div>`;

    // ----- chart -----
    const chartW = Math.max(260, width - 2 * (width <= 420 ? 14 : 18) - 30);
    // Wide: past | known | forecast in one chart. Narrow: one part at a time, chosen with buttons.
    let bars;
    let seg = '';
    const view = this._view === 'forecast' && !d.forecast.length ? 'next' : this._view;
    if (wide) {
      bars = [...d.past, ...d.next, ...d.forecast];
    } else {
      bars = view === 'past' ? d.past : view === 'forecast' ? d.forecast : d.next;
      const btn = (v, text) => `<button data-view="${v}" class="${view === v ? 'on' : ''}">${text}</button>`;
      seg = `<div class="seg">${btn('past', 'Past 24 h')}${btn('next', `Next ${d.next.length} h`)}${d.forecast.length ? btn('forecast', 'Forecast') : ''}</div>`;
    }
    const title = !wide && view === 'forecast' ? 'Forecast · kr/kWh · may change' : 'Hourly price · kr/kWh';
    const chart = `
      <div class="panel chart">
        <div class="ph"><div class="phl"><span class="lbl">${title}</span>
          <span class="avg"><i></i>Day average · today ${this._n(d.avg)}</span></div>${seg}</div>
        <div class="scroller">${this._chart(bars, chartW, d, wide ? 12 : 14)}</div>
      </div>`;
    this._scrollKey = `${wide}-${view}`;

    // ----- fact tiles (all values from sensors) -----
    // Built in this order: dishwasher, cheap period, peak period, now vs. next hours.
    // Shown as: cheap period, peak period (most important, right under the chart), dishwasher, now vs.
    const tiles = [];

    const startNow = this._attr('dishwasher_saving', 'recommendation') === 'start_now';
    const best = this._time_of('dishwasher_best_start');
    const dwKnown = Number.isFinite(best); // unknown if the program does not fit within the published prices
    const costNow = this._num('dishwasher_cost_now');
    const costBest = this._num('dishwasher_cost_best');
    const saving = this._num('dishwasher_saving');
    tiles.push(`
      <div class="panel tile"><div class="th"><ha-icon icon="mdi:dishwasher"></ha-icon><span class="lbl">Dishwasher</span></div>
        <div class="tv mono ${startNow ? 'cheap' : ''}">${startNow ? 'Start now' : this._time(best)}</div>
        <div class="ts">${!dwKnown ? WAITING : startNow ? `${this._n(costNow)} kr per run` : `Best start · ${this._in(best - d.now)}`}</div>
        <div class="tf">${!dwKnown ? 'Too few known hours for a full run' : startNow ? `No cheaper time in the next ${span}`
          : `${this._n(costBest)} kr vs. ${this._n(costNow)} kr now · <span class="cheap">save ${this._n(saving)} kr</span>`}</div>
      </div>`);

    const cpStart = this._time_of('cheap_period');
    const cpEnd = Date.parse(this._attr('cheap_period', 'end'));
    const cpHours = Number(this._attr('cheap_period', 'hours'));
    const cpKnown = Number.isFinite(cpStart);
    const cpNow = cpKnown && cpStart <= d.now;
    const loStart = this._time_of('cheapest_3h_start');
    const loKnown = Number.isFinite(loStart);
    const cpNone = this._attr('cheap_period', 'status') === 'none';
    let cpText = WAITING;
    if (cpKnown) cpText = `Average ${this._n(Number(this._attr('cheap_period', 'average')))} kr/kWh${cpNow ? '' : ` · ${this._in(cpStart - d.now)}`}`;
    else if (cpNone) cpText = 'No cheap hours around Best 3 h';
    let loText = WAITING.toLowerCase();
    if (loKnown) {
      loText = `<span class="mono cheap">${loStart <= d.now ? 'Now' : this._time(loStart)}–${this._time(Date.parse(this._attr('cheapest_3h_start', 'end')))}</span> · ${this._n(this._num('cheapest_3h_average'))}`;
    }
    tiles.push(`
      <div class="panel tile"><div class="th"><ha-icon icon="mdi:leaf"></ha-icon><span class="lbl">Cheap period${cpKnown && cpHours > 0 ? ` · ${cpHours} h` : ''}</span></div>
        <div class="tv mono cheap">${cpKnown ? `${cpNow ? 'Now' : this._time(cpStart)}–${this._time(cpEnd)}` : cpNone ? 'None' : '–'}</div>
        <div class="ts">${cpText}</div>
        <div class="tf">${cpKnown || loKnown ? `Best 3 h: ${loText}` : 'Published around 13:00'}</div>
      </div>`);

    const hiStart = this._time_of('peak_period');
    const hiEnd = Date.parse(this._attr('peak_period', 'end'));
    const hiHours = Number(this._attr('peak_period', 'hours'));
    const hiKnown = Number.isFinite(hiStart);
    const hiNow = hiKnown && hiStart <= d.now;
    const nxStart = Date.parse(this._attr('peak_period', 'next_start'));
    const nxEnd = Date.parse(this._attr('peak_period', 'next_end'));
    const hiNone = this._attr('peak_period', 'status') === 'none';
    let hiFoot;
    if (!hiKnown) hiFoot = hiNone ? 'Prices are even' : 'Published around 13:00';
    else if (!hiNow) hiFoot = `Starts ${this._in(hiStart - d.now)}`;
    else if (Number.isFinite(nxStart)) hiFoot = `Next: <span class="mono expensive">${this._time(nxStart)}–${this._time(nxEnd)}</span> · ${this._in(nxStart - d.now)}`;
    else hiFoot = 'No next peak in the known prices yet';
    tiles.push(`
      <div class="panel tile"><div class="th"><ha-icon icon="mdi:alert-octagon-outline"></ha-icon><span class="lbl">Peak period${hiKnown && hiHours > 0 ? ` · ${hiHours} h` : ''}</span></div>
        <div class="tv mono expensive">${hiKnown ? `${hiNow ? 'Now' : this._time(hiStart)}–${this._time(hiEnd)}` : hiNone ? 'None' : '–'}</div>
        <div class="ts">${hiKnown ? `Average ${this._n(Number(this._attr('peak_period', 'average')))} kr/kWh` : hiNone ? 'No expensive hours in the known prices' : WAITING}</div>
        <div class="tf">${hiFoot}</div>
      </div>`);

    const pos = Math.min(100, Math.max(0, Number(this._attr('level', 'range_position'))));
    const verdict = RANGE_TEXT[this._attr('level', 'range_label')] || ['–', ''];
    const pill = pos > 80 ? 'right' : pos < 20 ? 'left' : '';
    tiles.push(`
      <div class="panel tile"><div class="th"><ha-icon icon="mdi:gauge"></ha-icon><span class="lbl">Now vs. next ${span}</span></div>
        <div class="tv ${verdict[1]}">${verdict[0]}</div>
        ${Number.isFinite(pos) ? `<div class="rng"><div class="rmark" style="left:${pos.toFixed(1)}%"><span class="rnow mono ${pill}">Now ${this._n(current)}</span></div></div>` : ''}
        <div class="rends mono"><span class="cheap">${this._n(this._num('lowest'))} · ${this._time(lowT)}</span><span class="expensive">${this._n(this._num('highest'))} · ${this._time(highT)}</span></div>
        <div class="tf">Cheapest hour left, most expensive right</div>
      </div>`);

    // Chip: how far the published prices reach (state of the outlook sensor)
    let chip = '';
    if (Number.isFinite(d.knownEnd)) {
      const last = d.knownEnd - 1;
      const midnight = this._time(d.knownEnd) === '00:00';
      const until = `${this._day(last)} ${midnight ? '24:00' : this._time(d.knownEnd)}`;
      const tomorrowKnown = this._day(last) !== this._day(d.now);
      chip = `<span class="chip ${tomorrowKnown ? 'ok' : ''}">Prices until ${until}</span>`;
    }

    // Keep the sideways scroll position between the once-a-minute re-renders.
    const oldScroller = root.querySelector('.scroller');
    const keepScroll = oldScroller && this._lastScrollKey === this._scrollKey ? oldScroller.scrollLeft : null;
    root.innerHTML = `
      <div class="top">
        ${brand}
        <div class="chips">${c.area_label ? `<span class="chip">${c.area_label}</span>` : ''}${chip}</div>
      </div>
      ${hero}
      ${chart}
      <div class="tiles">${[tiles[1], tiles[2], tiles[0], tiles[3]].join('')}</div>`;
    const scroller = root.querySelector('.scroller');
    if (scroller && scroller.scrollWidth > scroller.clientWidth) {
      if (keepScroll !== null) scroller.scrollLeft = keepScroll;
      else if (view === 'past' && !wide) scroller.scrollLeft = scroller.scrollWidth;
      else if (wide && Number.isFinite(this._lastNowX)) scroller.scrollLeft = Math.max(0, this._lastNowX - scroller.clientWidth * 0.25);
    }
    this._lastScrollKey = this._scrollKey;
  }
}

if (!customElements.get('hulen-electricity-card')) {
  customElements.define('hulen-electricity-card', HulenElectricityCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: 'hulen-electricity-card',
    name: 'Hulen electricity price',
    description: 'Displays the electricity price sensors as glowing hourly bars and fact tiles.',
  });
  console.info(`%c HULEN-ELECTRICITY-CARD %c ${CARD_VERSION} `, 'background:#1b3266;color:#fff', 'background:#34e3b0;color:#000');
}
