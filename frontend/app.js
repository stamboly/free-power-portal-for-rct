// Free Power Portal - Vanilla JS Frontend
// Basiert auf Hatz Power Portal für RCT (https://github.com/michael-hatz/hatz-power-portal-for-rct)

const RED = '#2f6fe0';
const RED_PV = '#e06666';
const GREEN = '#4cc22e';
const ORANGE = '#f0a12b';
const BLUE = '#33b2c5';
const PURPLE = '#5a2390';
const GREY = '#a5a5a5';

const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

const API_BASE = '';

const PV_SETTINGS_DEFAULTS = {
  peakPower: 10.0,
  tilt: 35.0,
  azimuth: 0.0,
  efficiency: 18.0,
  latitude: 51.1657,
  longitude: 10.4515
};

// Hilfsfunktionen
const de = (v, d = 2) => v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const ts = (s) => typeof s === 'number' ? s : Date.parse(s);
const pad = (n) => String(n).padStart(2, '0');
const fmtKW = (w) => (w / 1000).toFixed(2) + ' kW';
const fmtKWH = (wh) => (wh / 1000).toFixed(2) + ' kWh';
const fmtEnergy = (v) => v >= 1000 ? de(v / 1000) + ' MWh' : de(v) + ' kWh';

// MDI Icons (aus @mdi/svg)
const ICONS = {
  'mdi:solar-panel-large': '<path d="M3,6H6V3H3V6M8,3V6H11V3H8M13,3V6H16V3H13M18,3V6H21V3H18M21,8H18V11H21V8M21,13H18V16H21V13M16,16V13H13V16H16M11,16V13H8V16H11M6,16V13H3V16H6M3,11H6V8H3V11M13,8V11H16V8H13M8,8V11H11V8H8M3,1H21A2,2 0 0,1 23,3V16A2,2 0 0,1 21,18H15V21H18V23H13V18H11V23H6V21H9V18H3A2,2 0 0,1 1,16V3A2,2 0 0,1 3,1Z"/>',
  'mdi:home-lightning-bolt-outline': '<path d="M5 20V12H2L12 3L22 12H19V20H5M12 5.69L7 10.19V18H17V10.19L12 5.69M11.5 18V14H9L12.5 7V11H15L11.5 18Z"/>',
  'mdi:transmission-tower': '<path d="M8.28,5.45L6.5,4.55L7.76,2H16.23L17.5,4.55L15.72,5.44L15,4H9L8.28,5.45M18.62,8H14.09L13.3,5H10.7L9.91,8H5.38L4.1,10.55L5.89,11.44L6.62,10H17.38L18.1,11.45L19.89,10.56L18.62,8M17.77,22H15.7L15.46,21.1L12,15.9L8.53,21.1L8.3,22H6.23L9.12,11H11.19L10.83,12.35L12,14.1L13.16,12.35L12.81,11H14.88L17.77,22M11.4,15L10.5,13.65L9.32,18.13L11.4,15M14.68,18.12L13.5,13.64L12.6,15L14.68,18.12Z"/>',
  'mdi:battery-outline': '<path d="M16,20H8V6H16M16.67,4H15V2H9V4H7.33A1.33,1.33 0 0,0 6,5.33V20.67C6,21.4 6.6,22 7.33,22H16.67A1.33,1.33 0 0,0 18,20.67V5.33C18,4.6 17.4,4 16.67,4Z"/>',
  'mdi:battery-10': '<path d="M16,18H8V6H16M16.67,4H15V2H9V4H7.33A1.33,1.33 0 0,0 6,5.33V20.67C6,21.4 6.6,22 7.33,22H16.67A1.33,1.33 0 0,0 18,20.67V5.33C18,4.6 17.4,4 16.67,4Z"/>',
  'mdi:battery-20': '<path d="M16,17H8V6H16M16.67,4H15V2H9V4H7.33A1.33,1.33 0 0,0 6,5.33V20.67C6,21.4 6.6,22 7.33,22H16.67A1.33,1.33 0 0,0 18,20.67V5.33C18,4.6 17.4,4 16.67,4Z"/>',
  'mdi:battery-30': '<path d="M16,15H8V6H16M16.67,4H15V2H9V4H7.33A1.33,1.33 0 0,0 6,5.33V20.67C6,21.4 6.6,22 7.33,22H16.67A1.33,1.33 0 0,0 18,20.67V5.33C18,4.6 17.4,4 16.67,4Z"/>',
  'mdi:battery-40': '<path d="M16,14H8V6H16M16.67,4H15V2H9V4H7.33A1.33,1.33 0 0,0 6,5.33V20.67C6,21.4 6.6,22 7.33,22H16.67A1.33,1.33 0 0,0 18,20.67V5.33C18,4.6 17.4,4 16.67,4Z"/>',
  'mdi:battery-50': '<path d="M16,13H8V6H16M16.67,4H15V2H9V4H7.33A1.33,1.33 0 0,0 6,5.33V20.67C6,21.4 6.6,22 7.33,22H16.67A1.33,1.33 0 0,0 18,20.67V5.33C18,4.6 17.4,4 16.67,4Z"/>',
  'mdi:battery-60': '<path d="M16,12H8V6H16M16.67,4H15V2H9V4H7.33A1.33,1.33 0 0,0 6,5.33V20.67C6,21.4 6.6,22 7.33,22H16.67A1.33,1.33 0 0,0 18,20.67V5.33C18,4.6 17.4,4 16.67,4Z"/>',
  'mdi:battery-70': '<path d="M16,10H8V6H16M16.67,4H15V2H9V4H7.33A1.33,1.33 0 0,0 6,5.33V20.67C6,21.4 6.6,22 7.33,22H16.67A1.33,1.33 0 0,0 18,20.67V5.33C18,4.6 17.4,4 16.67,4Z"/>',
  'mdi:battery-80': '<path d="M16,9H8V6H16M16.67,4H15V2H9V4H7.33A1.33,1.33 0 0,0 6,5.33V20.67C6,21.4 6.6,22 7.33,22H16.67A1.33,1.33 0 0,0 18,20.67V5.33C18,4.6 17.4,4 16.67,4Z"/>',
  'mdi:battery-90': '<path d="M16,8H8V6H16M16.67,4H15V2H9V4H7.33A1.33,1.33 0 0,0 6,5.33V20.67C6,21.4 6.6,22 7.33,22H16.67A1.33,1.33 0 0,0 18,20.67V5.33C18,4.6 17.4,4 16.67,4Z"/>',
  'mdi:battery': '<path d="M16.67,4H15V2H9V4H7.33A1.33,1.33 0 0,0 6,5.33V20.67C6,21.4 6.6,22 7.33,22H16.67A1.33,1.33 0 0,0 18,20.67V5.33C18,4.6 17.4,4 16.67,4Z"/>',
  'mdi:chart-bar': '<path d="M22,21H2V3H4V19H6V10H10V19H12V6H16V19H18V14H22V21Z"/>',
  'mdi:leaf': '<path d="M12,2C12,2 9,7 12,8 15,7 12,2M12,2C12,2 15,7 12,8 9,7 12,2M12,8C10.08,12.88 9.5,16.54 12,22 14.5,16.54 13.92,12.88 12,8Z"/>',
  'mdi:transmission-tower-export': '<path d="m5.18 5.45l-1.78-.9L4.66 2h8.47l1.27 2.55l-1.78.89L11.9 4h-6l-.72 1.45M15.5 8H11l-.8-3H7.6l-.79 3H2.28L1 10.55l1.79.89L3.5 10h10.78l.72 1.45l1.79-.89L15.5 8m-.83 14H12.6l-.24-.9l-3.46-5.2l-3.47 5.2l-.23.9H3.13L6 11h2.09l-.36 1.35L8.9 14.1l1.16-1.75L9.71 11h2.07l2.89 11M8.3 15l-.9-1.35l-1.18 4.48L8.3 15m3.28 3.12l-1.18-4.48L9.5 15l2.08 3.12M23 16l-4-4v3h-4v2h4v3l4-4Z"/>',
  'mdi:transmission-tower-import': '<path d="m11.39 5.45l-1.78-.9L10.87 2h8.47l1.27 2.55l-1.78.89L18.11 4h-6l-.72 1.45M21.73 8H17.2l-.79-3h-2.6L13 8H8.5l-1.29 2.55l1.79.89l.73-1.44H20.5l.71 1.45l1.79-.89L21.73 8m-.85 14h-2.07l-.24-.9l-3.46-5.2l-3.47 5.2l-.23.9H9.34l2.89-11h2.07l-.36 1.35l1.17 1.75l1.16-1.75l-.35-1.35H18l2.88 11m-6.38-7l-.89-1.35l-1.18 4.48L14.5 15m3.29 3.12l-1.18-4.48l-.9 1.36l2.08 3.12M9 16l-4-4v3H1v2h4v3l4-4Z"/>',
};

function iconSvg(name, size = 16) {
  const path = ICONS[name] || ICONS['mdi:chart-bar'];
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24">${path}</svg>`;
}

// Batterie-Icon passend zum SOC (0% -> outline, 100% -> voll, sonst 10er-Stufen)
function batteryIconName(soc) {
  const s = Number(soc) || 0;
  if (s <= 0) return 'mdi:battery-outline';
  if (s >= 100) return 'mdi:battery';
  const level = Math.min(90, Math.max(10, Math.round(s / 10) * 10));
  return `mdi:battery-${level}`;
}

// API Client
async function apiGet(path, params = {}) {
  const url = new URL(API_BASE + path, window.location.origin);
  Object.entries(params).forEach(([k, v]) => url.searchParams.append(k, v));
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const localDateStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

async function fetchEnergyFlow() { return apiGet('/api/energy-flow'); }
async function fetchOverview(mode = 'heute') { return apiGet('/api/overview', { mode }); }
async function fetchDayChart(date) { return apiGet('/api/day-chart', { date }); }
async function fetchMonthChart(range = 'monat', compare = 'aus', ref = null) {
  const params = { range, compare };
  if (ref) params.ref = ref;
  return apiGet('/api/month-chart', params);
}

// PV-Prognose: nur den gewählten Tag anfragen (Parameter kommen aus der DB),
// mit kurzem Frontend-Cache (historische Tage unbegrenzt).
const _forecastCache = new Map();
async function fetchForecast(date, { maxAgeMs = 5 * 60 * 1000 } = {}) {
  const ttl = date < localDateStr() ? Infinity : maxAgeMs;
  const now = Date.now();
  const hit = _forecastCache.get(date);
  if (hit && hit.data && now - hit.at < ttl) return hit.data;
  if (hit && hit.pending) return hit.pending;
  const pending = apiGet('/api/forecast', { date }).then(data => {
    _forecastCache.set(date, { at: Date.now(), data });
    return data;
  }).catch(err => {
    if (_forecastCache.get(date)?.pending === pending) _forecastCache.delete(date);
    throw err;
  });
  _forecastCache.set(date, { at: hit?.at || 0, data: hit?.data || null, pending });
  return pending;
}

// ============================================================
// Basis-Klasse für Karten
// ============================================================
class RctCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._data = null;
  }

  connectedCallback() {
    if (this.isVisible()) this.load();
    this._interval = setInterval(() => {
      if (document.hidden || !this.isVisible()) return;
      this.load({ poll: true });
    }, 10000);
  }

  isVisible() {
    return this.isConnected && this.getClientRects().length > 0;
  }

  shouldPoll() { return true; }

  disconnectedCallback() {
    clearInterval(this._interval);
  }

  async load(opts = {}) {
    if (opts && opts.poll && !this.shouldPoll()) return;
    try {
      this._data = await this.fetchData();
      this.render();
    } catch (e) {
      console.error('Load error:', e);
      this.renderError(e.message);
    }
  }

  async fetchData() { return {}; }
  render() {}
  renderError(msg) {
    this.shadowRoot.innerHTML = `<style>${this.styles()}</style><ha-card class="rct-card"><div class="msg">${msg}</div></ha-card>`;
  }

  styles() {
    return `
      :host { display: block; }
      .rct-card {
        display: block;
        background: #fff;
        color: #444;
        border-radius: 20px;
        padding: 18px 20px 20px;
        position: relative;
        font-family: Roboto,'Noto Sans',sans-serif;
        border: 1px solid #e2e8f0;
        box-shadow: none;
        height: auto;
      }
      .card-title {
        color: ${RED};
        text-align: center;
        font-size: 23px;
        font-family: 'Roboto Condensed',Roboto,sans-serif;
        text-transform: uppercase;
        margin: 2px 0 10px;
        font-weight: 400;
      }
      .info-icon {
        position: absolute;
        left: 16px;
        top: 16px;
        width: 21px;
        height: 21px;
        border-radius: 50%;
        background: ${RED};
        color: #fff;
        font: italic bold 14px Georgia,serif;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: help;
      }
      .bar-icon {
        position: absolute;
        right: 16px;
        top: 16px;
        color: #94a3b8;
        border: 1px solid #ccc;
        border-radius: 4px;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 4px 8px;
        cursor: pointer;
      }
      .msg { color: #999; text-align: center; padding: 60px 0; font-size: 14px; }
      .selector {
        display: flex;
        align-items: center;
        gap: 14px;
        color: ${RED};
        font-size: 14px;
        margin: 4px 0 14px;
        text-transform: uppercase;
      }
      .selector:before,.selector:after { content:'';flex:1;height:2px;background:#ccc; }
      .legend {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 6px 16px;
        font-size: 13px;
        margin-bottom: 10px;
        user-select: none;
      }
      .legend span { cursor: pointer; display: flex; align-items: center; gap: 5px; }
      .legend i { width: 13px; height: 13px; border-radius: 50%; display: inline-block; }
      .legend .off { color: #aaa; }
      .legend .off i { opacity: .25; }
      .nav {
        display: flex;
        justify-content: center;
        align-items: center;
        gap: 10px;
        font-size: 14px;
        margin: -4px 0 10px;
        color: #555;
        flex-wrap: wrap;
      }
      .nav button {
        border: 1px solid #ccc;
        background: #fff;
        border-radius: 14px;
        padding: 2px 11px;
        cursor: pointer;
        color: #555;
        font-size: 14px;
      }
      .nav button:hover { border-color: ${RED}; color: ${RED}; }
      .nav input[type="date"] {
        border: 1px solid #ccc;
        border-radius: 14px;
        padding: 2px 8px;
        font-size: 13px;
        color: #555;
        background: #fff;
        font-family: inherit;
        cursor: pointer;
      }
      .nav input[type="date"]:hover, .nav input[type="date"]:focus { border-color: ${RED}; color: ${RED}; outline: none; }
      .nav input[type="date"]::-webkit-calendar-picker-indicator { cursor: pointer; }
      .seg { display: inline-flex; border: 1px solid #ccc; border-radius: 14px; overflow: hidden; }
      .seg button { border: none; border-radius: 0; padding: 2px 12px; background: #fff; color: #555; font-size: 14px; cursor: pointer; }
      .seg button.on { background: ${RED}; color: #fff; }
      .period-nav { display: inline-flex; align-items: center; gap: 10px; }
      .btn-nav { border: 1px solid #ccc; background: #fff; border-radius: 14px; padding: 2px 11px; cursor: pointer; color: #555; font-size: 14px; }
      .btn-nav:hover { border-color: ${RED}; color: ${RED}; }
      .cmp-select { border: 1px solid #ccc; border-radius: 14px; padding: 3px 8px; background: #fff; color: #555; font-size: 14px; cursor: pointer; }
      .tip { position: absolute; pointer-events: none; background: rgba(255,255,255,.96); border: 1px solid #ccc; border-radius: 4px; padding: 6px 9px; font-size: 12px; line-height: 1.5; white-space: nowrap; box-shadow: 0 2px 6px rgba(0,0,0,.15); display: none; z-index: 10; }
      .tip b { display: block; margin-bottom: 2px; }
      .sum { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px 22px; font-size: 13px; color: #555; margin-top: 6px; }
      .sum .h { width: 100%; text-align: center; color: #999; font-size: 12px; }
      .sum b { color: #333; }
      .up { color: #2e9d2e; }
      .down { color: ${RED}; }
      .co2 { text-align: center; margin-top: 16px; padding-top: 12px; border-top: 2px solid #ddd; color: #444; font-size: 15px; }
      .co2 b { font: 700 22px 'Roboto Condensed',Roboto,sans-serif; color: ${RED}; margin-right: 4px; }
      .co2 .src { font-size: 11px; color: #999; margin-top: 2px; }
    `;
  }
}

// ============================================================
// ENERGIEFLUSS CARD
// ============================================================
class RctEnergieflussCard extends RctCard {
  static get observedAttributes() { return ['threshold', 'title']; }

  async fetchData() {
    return fetchEnergyFlow();
  }

  styles() {
    return super.styles() + `
      .energiefluss-card .flow { position: relative; max-width: 400px; margin: 0 auto; container-type: inline-size; }
      .energiefluss-card .flow svg { width: 100%; display: block; }
      .energiefluss-card .ic { position: absolute; transform: translate(-50%,-50%); --mdc-icon-size: 7.5cqw; color: #555; display: flex; }
      .energiefluss-card .ic.bat { margin-top: 1.8cqw; --mdc-icon-size: 6.5cqw; transform: translate(-50%,-50%) rotate(90deg); }
      .energiefluss-card .v { fill: ${RED}; font-size: 17px; font-weight: 700; text-anchor: middle; }
      .energiefluss-card .u { fill: #777; font-size: 11px; text-anchor: middle; }
      .energiefluss-card .dots { stroke: ${RED}; stroke-width: 5.5; stroke-linecap: round; stroke-dasharray: 0 13; fill: none; animation: fw 0.7s linear infinite; }
      .energiefluss-card .dots.rev { animation-name: bw; }
      @keyframes fw { to { stroke-dashoffset: -13; } }
      @keyframes bw { to { stroke-dashoffset: 13; } }
      .energiefluss-card .rows { max-width: 400px; margin: 6px auto 0; font-size: 13px; color: #555; }
      .energiefluss-card .row { display: flex; align-items: center; gap: 8px; border-bottom: 2px solid #ddd; padding: 4px 0; text-transform: uppercase; }
      .energiefluss-card .row:last-child { border-bottom: none; }
      .energiefluss-card .row svg { --mdc-icon-size: 16px; }
      .energiefluss-card .row span { flex: 1; }
      .energiefluss-card .pill { color: #fff; font-weight: 400; border-radius: 5px; width: 120px; text-align: center; padding: 2px 0; font-size: 13px; }
    `;
  }

  render() {
    const d = this._data || { pv: 0, ac: 0, house: 0, grid: 0, battery: 0, soc: 0 };
    const t = 0.02; // 20W Schwelle (wie im Original Hatz Power Portal)
    const pv = d.pv / 1000, house = d.house / 1000, grid = d.grid / 1000, battery = d.battery / 1000, soc = d.soc;

    const P = [74, 138], G = [326, 138], B = [200, 300], H = [200, 162];

    const paths = {
      pvHouse: { d: `M${P[0]} ${P[1]} L${H[0]} ${H[1]}`, on: pv > t && house > t },
      houseGrid: { d: `M${H[0]} ${H[1]} L${G[0]} ${G[1]}`, on: grid > t, rev: true },
      houseBat: { d: `M200 228 L${B[0]} ${B[1]}`, on: battery > t, rev: true },
      pvBat: { d: `M${P[0]} ${P[1]} A130 130 0 0 0 ${B[0]} ${B[1]}`, on: pv > t && battery < -t },
      gridBat: { d: `M${G[0]} ${G[1]} A130 130 0 0 1 ${B[0]} ${B[1]}`, on: (grid > t && battery < -t && pv <= t) || (battery > t && grid < -t), rev: battery > t && grid < -t },
      pvGrid: { d: `M${P[0]} ${P[1]} A130 130 0 0 1 ${G[0]} ${G[1]}`, on: pv > t && grid < -t },
    };

    const line = (p) => p.on
      ? `<path d="${p.d}" class="dots ${p.rev ? 'rev' : ''}"/>`
      : `<path d="${p.d}" stroke="#cfcfcf" stroke-width="2.5" fill="none"/>`;

    const val = (x, y, v) => `<rect x="${x - 26}" y="${y + 34}" width="52" height="34" fill="#fff"/><text x="${x}" y="${y + 50}" class="v">${v === 0 ? '0' : de(Math.abs(v))}</text><text x="${x}" y="${y + 64}" class="u">kW</text>`;
    const node = ([x, y]) => `<circle cx="${x}" cy="${y}" r="30" fill="#fff" stroke="#666" stroke-width="2.2"/>`;
    const pct = ([x, y]) => `left:${(x / 400) * 100}%;top:${(y / 372) * 100}%`;

    const batIcon = batteryIconName(soc);
    const pill = (txt, col) => `<b class="pill" style="background:${col}">${txt}</b>`;

    const st = [
      ['mdi:solar-panel-large', 'Erzeugung', pv > t ? pill('Erzeugung', GREEN) : pill('Keine Erzeugung', GREY)],
      ['mdi:home-lightning-bolt-outline', 'Verbrauch', grid > t ? pill('Netzbezug', ORANGE) : pill('Unabhängig', GREEN)],
      ['mdi:transmission-tower', 'Netz', grid > t ? pill('Bezug', ORANGE) : grid < -t ? pill('Einspeisung', GREEN) : pill('Unabhängig', GREY)],
      [batIcon, 'Batterie', battery < -t ? pill('Ladung', GREEN) : battery > t ? pill('Entladung', GREEN) : pill('Standby', GREY)],
    ];

    this.shadowRoot.innerHTML = `<style>${this.styles()}</style>
    <ha-card class="rct-card energiefluss-card">
      <div class="info-icon" id="ef-info-icon">i</div>
      <div class="bar-icon" id="ef-bar-icon" title="Energiestatistik">
        <svg width="20" height="20" viewBox="0 0 24 24"><path d="M22,21H2V3H4V19H6V10H10V19H12V6H16V19H18V14H22V21Z" fill="currentColor"/></svg>
      </div>
      <div class="card-title">Energiefluss</div>
      <div class="flow">
        <svg viewBox="0 0 400 372">
          ${Object.values(paths).filter(p => !p.on).map(line).join('')}
          ${Object.values(paths).filter(p => p.on).map(line).join('')}
          <text x="200" y="72" text-anchor="middle" font-size="27" font-weight="800" fill="#1c2b4a" font-family="'Helvetica Neue',Arial,sans-serif">Free</text>
          <text x="190" y="98" text-anchor="start" font-size="27" font-weight="300" fill="#2f6fe0" font-family="'Helvetica Neue',Arial,sans-serif">Power</text>
          ${[P, G, H, B].map(node).join('')}
          <text x="${B[0]}" y="${B[1] - 11}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#444">${Math.round(soc)}%</text>
          ${val(...P, pv)}${val(...G, grid)}${val(...H, house)}${val(...B, battery)}
        </svg>
        <div class="ic" style="${pct(P)}"><svg width="21" height="21" viewBox="0 0 24 24"><path fill="currentColor" d="M3,6H6V3H3V6M8,3V6H11V3H8M13,3V6H16V3H13M18,3V6H21V3H18M21,8H18V11H21V8M21,13H18V16H21V13M16,16V13H13V16H16M11,16V13H8V16H11M6,16V13H3V16H6M3,11H6V8H3V11M13,8V11H16V8H13M8,8V11H11V8H8M3,1H21A2,2 0 0,1 23,3V16A2,2 0 0,1 21,18H15V21H18V23H13V18H11V23H6V21H9V18H3A2,2 0 0,1 1,16V3A2,2 0 0,1 3,1Z"/></svg></div>
        <div class="ic" style="${pct(G)}"><svg width="21" height="21" viewBox="0 0 24 24"><path fill="currentColor" d="M8.28,5.45L6.5,4.55L7.76,2H16.23L17.5,4.55L15.72,5.44L15,4H9L8.28,5.45M18.62,8H14.09L13.3,5H10.7L9.91,8H5.38L4.1,10.55L5.89,11.44L6.62,10H17.38L18.1,11.45L19.89,10.56L18.62,8M17.77,22H15.7L15.46,21.1L12,15.9L8.53,21.1L8.3,22H6.23L9.12,11H11.19L10.83,12.35L12,14.1L13.16,12.35L12.81,11H14.88L17.77,22M11.4,15L10.5,13.65L9.32,18.13L11.4,15M14.68,18.12L13.5,13.64L12.6,15L14.68,18.12Z"/></svg></div>
        <div class="ic" style="${pct(H)}"><svg width="21" height="21" viewBox="0 0 24 24"><path fill="currentColor" d="M5 20V12H2L12 3L22 12H19V20H5M12 5.69L7 10.19V18H17V10.19L12 5.69M11.5 18V14H9L12.5 7V11H15L11.5 18Z"/></svg></div>
        <div class="ic bat" style="${pct(B)}"><svg width="21" height="21" viewBox="0 0 24 24">${ICONS[batIcon].replace('<path ', '<path fill="currentColor" ')}</svg></div>
      </div>
      <div class="rows">${st.map(([ic, l, p]) => `<div class="row">${iconSvg(ic)}<span>${l}</span>${p}</div>`).join('')}</div>
    </ha-card>`;

    // Event listeners - use global modal
    this.shadowRoot.querySelector('#ef-info-icon').onclick = () => {
      window.openModal('energiefluss-modal');
    };
    this.shadowRoot.querySelector('#ef-bar-icon').onclick = () => {
      window.openModal('energiestatistik-modal');
    };
  }
}

// Custom SVG for PV Prognose (from user request)
const ICON_PV_PROGNOSE = '<svg viewBox="0 0 24 24" fill="#000000"><path fill="#000000" d="M20 12H4L2 22h20l-2-10m-1.64 2l.4 2H13v-2h5.36M11 14v2H5.24l.4-2H11m-6.16 4H11v2H4.44l.4-2M13 20v-2h6.16l.4 2H13M11 8h2v3h-2V8m4.76-.79l1.42-1.42l2.12 2.12l-1.41 1.42l-2.13-2.12m-11.05.7l2.12-2.12l1.41 1.42l-2.12 2.12l-1.41-1.42M3 2h3v2H3V2m15 0h3v2h-3V2m-6 5c2.76 0 5-2.24 5-5h-2c0 1.65-1.35 3-3 3S9 3.65 9 2H7c0 2.76 2.24 5 5 5Z"/></svg>';

function iconSvgPvPrognose(size = 30) {
  return `<svg width="${size}" height="${size}"${ICON_PV_PROGNOSE.slice(4)}`;
}

class RctUebersichtCard extends RctCard {
  constructor() {
    super();
    this._mode = 'heute';
    this._modes = [
      { key: 'heute', label: 'Heute', period: 'day' },
      { key: 'monat', label: 'Monat', period: 'month' },
      { key: 'jahr', label: 'Jahr', period: 'year' },
      { key: 'gesamt', label: 'Insgesamt', period: 'total' },
    ];
    this._cache = {};
  }

  async fetchData() {
    const mode = this._mode;
    const forecastReq = mode === 'heute'
      ? fetchForecast(localDateStr()).catch(e => { console.warn('Forecast fetch failed in Übersicht:', e); return null; })
      : Promise.resolve(null);
    const [d, forecastData] = await Promise.all([fetchOverview(mode), forecastReq]);

    const entry = { key: mode, ...d };
    if (forecastData) {
      if (typeof forecastData.daily_total_kwh === 'number') {
        // Tagesertrag direkt aus forecast.solar watt_hours_day (Wh -> kWh)
        entry.forecast = forecastData.daily_total_kwh;
      } else if (Array.isArray(forecastData.data)) {
        // Fallback: 5-Minuten-Werte (kW) zu kWh aufsummieren
        entry.forecast = forecastData.data.reduce((sum, f) => sum + (f.pv_forecast || 0), 0) / 12;
      }
    }
    this._cache = { ...this._cache, [mode]: entry };
    return this._cache;
  }

  styles() {
    return super.styles() + `
      .uebersicht-card .cols { display: flex; justify-content: space-around; text-align: center; margin: 48px 0 6px; }
      .uebersicht-card .n { font: 700 clamp(26px, 9cqw, 42px) 'Roboto Condensed',Roboto,sans-serif; color: #4a4a4a; letter-spacing: -.5px; }
      .uebersicht-card .k { color: ${RED}; font-size: 14px; margin-bottom: 18px; }
      .uebersicht-card .c svg { width: 30px; height: 30px; color: #555; }
      .uebersicht-card .l { font-size: 15px; margin-top: 4px; color: #444; }
      .uebersicht-card .sw { position: absolute; right: 16px; top: 14px; display: flex; align-items: center; gap: 8px; cursor: pointer; user-select: none; }
      .uebersicht-card .sw .tx { text-align: right; font-size: 13px; line-height: 20px; }
      .uebersicht-card .sw .on { color: ${RED}; }
      .uebersicht-card .sw .of { color: #555; }
      .uebersicht-card .tg { width: 22px; height: 80px; border-radius: 11px; background: ${RED}; position: relative; }
      .uebersicht-card .tg:after { content: ''; position: absolute; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: top .2s; top: var(--tg-top, 2px); }
    `;
  }

  render() {
    const data = this._data || {};
    const idx = this._modes.findIndex(m => m.key === this._mode);
    const m = this._modes[idx];
    const d = data[m.key] || { gen: 0, self: 0, feed: 0, grid: 0, co2: 0 };

    const col = (v, icon, label) => {
      const mw = v >= 1000;
      return `<div class="c"><div class="n">${de(mw ? v / 1000 : v)}</div><div class="k">${mw ? 'MWh' : 'kWh'}</div><div class="il">${icon}<div class="l">${label}</div></div></div>`;
    };

    // PV Prognose column (only show for 'heute' mode)
    const forecast = d.forecast ?? 0;
    const showForecast = this._mode === 'heute' && forecast > 0;
    const forecastCol = showForecast ? col(forecast, iconSvgPvPrognose(30), 'PV Prognose') : '';

    const co2d = (d.co2 ?? 0) < 1 ? 3 : (d.co2 ?? 0) < 100 ? 2 : 1;

    // Row 1: 3 columns (Erzeugt, Eigenverbrauch, Eingespeist)
    const row1 = `
      ${col(d.gen ?? 0, iconSvg('mdi:solar-panel-large', 30), 'Erzeugt')}
      ${col(d.self ?? 0, iconSvg('mdi:home-lightning-bolt-outline', 30), 'Eigenverbrauch')}
      ${col(d.feed ?? 0, iconSvg('mdi:transmission-tower-import', 30), 'Eingespeist')}
    `;

    // Row 2: 2 columns (Bezug, PV Prognose) or 1 column (Bezug) if no forecast
    const row2Class = showForecast ? 'row-2' : 'row-1';
    const row2 = `
      ${col(d.grid ?? 0, iconSvg('mdi:transmission-tower-export', 30), 'Bezug')}
      ${forecastCol}
    `;

    this.shadowRoot.innerHTML = `<style>${this.styles()}</style>
    <ha-card class="rct-card uebersicht-card">
      <div class="info-icon" id="ui-info-icon">i</div>
      <div class="sw">
        <div class="tx">${this._modes.map((mm, i) => `<div data-m="${mm.key}" class="${i === idx ? 'on' : 'of'}">${mm.label}</div>`).join('')}</div>
        <div class="tg" style="--tg-top: ${2 + idx * 20}px"></div>
      </div>
      <div class="card-title">Übersicht</div>
      <div class="rows-container">
        <div class="cols row-3">${row1}</div>
        <div class="cols ${row2Class}">${row2}</div>
      </div>
      <div class="co2"><b>${de(d.co2, co2d)} t</b> CO₂ eingespart<div class="src">Strommix Deutschland 2025 (UBA): 344 g/kWh</div></div>
    </ha-card>`;

    // Event listeners
    this.shadowRoot.querySelectorAll('.sw .tx div').forEach(el => {
      el.onclick = () => {
        if (this._mode === el.dataset.m) return;
        this._mode = el.dataset.m;
        this.render();
        // Nur die gewählte Ansicht nachladen (Prognose nur bei "Heute")
        this.load();
      };
    });
    this.shadowRoot.querySelector('#ui-info-icon').onclick = () => {
      window.openModal('uebersicht-modal');
    };
  }
}

// ============================================================
// TAGESVERLAUF CARD
// ============================================================
class RctTagesverlaufCard extends RctCard {
  constructor() {
    super();
    this.day = new Date();
    this.day.setHours(0, 0, 0, 0);
    this.series = [
      { name: 'PV', key: 'pv', color: RED_PV },
      { name: 'Verbrauch', key: 'house', color: '#555555' },
      { name: 'Netz', key: 'grid', color: BLUE },
      { name: 'Batterie', key: 'battery', color: GREEN },
      { name: 'SOC', key: 'soc', color: PURPLE, axis: 'soc' },
      { name: 'PV Prognose', key: 'pv_forecast', color: '#f0a12b', hidden: true }, // Gelb/Orange für Prognose
    ].map((s, i) => ({ ...s, hidden: false, idx: i }));
    this._data = null;
    this.zoom = null; // Intervall-Zoom: { t0, t1 } in ms oder null (ganzer Tag)
    this._pickerOpen = false;
    this._pickerYear = null;
    this._pickerMonth = null;
  }

  connectedCallback() {
    super.connectedCallback();
    if (!this._ro && typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(() => {
        if (this._data && this.shadowRoot.querySelector('.plot')) this.draw();
      });
      this._ro.observe(this);
    }
    this._onPickerReposition = () => { if (this._pickerOpen) this.positionPicker(); };
    window.addEventListener('resize', this._onPickerReposition);
    window.addEventListener('scroll', this._onPickerReposition, true);
    this._onPickerKey = (e) => {
      if (e.key === 'Escape' && this._pickerOpen) this.closePicker();
    };
    document.addEventListener('keydown', this._onPickerKey);
  }

  disconnectedCallback() {
    if (this._ro) { this._ro.disconnect(); this._ro = null; }
    if (this._onPickerReposition) {
      window.removeEventListener('resize', this._onPickerReposition);
      window.removeEventListener('scroll', this._onPickerReposition, true);
    }
    if (this._onPickerKey) document.removeEventListener('keydown', this._onPickerKey);
    super.disconnectedCallback();
  }

  dateStr() {
    // Local date as YYYY-MM-DD (toISOString would shift the date in CET)
    return localDateStr(this.day);
  }

  shouldPoll() {
    if (this._pickerOpen) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return this.day.getTime() === today.getTime();
  }

  async fetchData() {
    // Für den gewählten Tag nur Tagesverlauf und Prognose laden (parallel)
    const dateStr = this.dateStr();
    const [dayData, forecastData] = await Promise.all([
      fetchDayChart(dateStr),
      fetchForecast(dateStr).catch(e => {
        console.warn('Forecast fetch failed:', e);
        return null;
      })
    ]);

    // Return both day data AND full forecast data for full-day display
    return {
      ...dayData,
      forecast: forecastData?.data || null,
      forecastTotal: forecastData?.daily_total_kwh ?? null
    };
  }

  maxPickableDay() {
    const m = new Date();
    m.setDate(m.getDate() + 1);
    m.setHours(0, 0, 0, 0);
    return m;
  }

  openPicker() {
    this._pickerOpen = true;
    this._pickerYear = this.day.getFullYear();
    this._pickerMonth = this.day.getMonth();
    this.render();
  }

  closePicker() {
    this._pickerOpen = false;
    this._pickerYear = null;
    this._pickerMonth = null;
    const ov = this.shadowRoot.querySelector('#day-cal-overlay');
    const pop = this.shadowRoot.querySelector('#day-cal-pop');
    if (ov) ov.remove();
    if (pop) pop.remove();
    const label = this.shadowRoot.querySelector('#day-label');
    if (label) label.setAttribute('aria-expanded', 'false');
  }

  togglePicker() {
    if (this._pickerOpen) this.closePicker();
    else this.openPicker();
  }

  positionPicker() {
    const pop = this.shadowRoot.querySelector('#day-cal-pop');
    const label = this.shadowRoot.querySelector('#day-label');
    if (!pop || !label) return;
    const r = label.getBoundingClientRect();
    const pw = pop.offsetWidth;
    const ph = pop.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = r.left + r.width / 2 - pw / 2;
    left = Math.max(8, Math.min(left, vw - pw - 8));
    let top = r.bottom + 8;
    if (top + ph > vh - 8) top = Math.max(8, r.top - ph - 8);
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
  }

  pickerHtml() {
    if (!this._pickerOpen) return '';
    const maxDay = this.maxPickableDay();
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const y = this._pickerYear ?? this.day.getFullYear();
    const mo = this._pickerMonth ?? this.day.getMonth();
    const first = new Date(y, mo, 1);
    const nextMonth = new Date(y, mo + 1, 1);
    const daysInMonth = new Date(y, mo + 1, 0).getDate();
    const offset = (first.getDay() + 6) % 7; // Montag = 0
    const prevDisabled = y < 2000 || (y === 2000 && mo === 0);
    const nextDisabled = nextMonth > maxDay;
    const weekdays = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

    let cells = weekdays.map(w => `<span class="cal-wd">${w}</span>`).join('');
    for (let i = 0; i < offset; i++) cells += '<span class="cal-blank"></span>';
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(y, mo, d);
      dt.setHours(0, 0, 0, 0);
      const disabled = dt > maxDay;
      const sel = dt.getTime() === this.day.getTime();
      const today = dt.getTime() === now.getTime();
      const cls = ['cal-day', sel ? 'sel' : '', today ? 'today' : ''].filter(Boolean).join(' ');
      cells += `<button type="button" class="${cls}" data-date="${y}-${pad(mo + 1)}-${pad(d)}" ${disabled ? 'disabled' : ''}>${d}</button>`;
    }

    return `<div id="day-cal-overlay" class="cal-overlay"></div>
      <div id="day-cal-pop" class="cal-pop" role="dialog" aria-label="Datum auswählen">
        <div class="cal-head">
          <button type="button" id="day-cal-prev" title="Vorheriger Monat" ${prevDisabled ? 'disabled' : ''}>‹</button>
          <span class="cal-title">${MONATE[mo]} ${y}</span>
          <button type="button" id="day-cal-next" title="Nächster Monat" ${nextDisabled ? 'disabled' : ''}>›</button>
        </div>
        <div class="cal-grid days">${cells}</div>
        <div class="cal-hint">Bis morgen (Prognose) wählbar</div>
      </div>`;
  }

  bindPicker() {
    const overlay = this.shadowRoot.querySelector('#day-cal-overlay');
    if (overlay) overlay.onclick = () => this.closePicker();
    const pop = this.shadowRoot.querySelector('#day-cal-pop');
    if (!pop) return;
    const stepMonth = (delta) => {
      const d = new Date(
        this._pickerYear ?? this.day.getFullYear(),
        (this._pickerMonth ?? this.day.getMonth()) + delta,
        1
      );
      this._pickerYear = d.getFullYear();
      this._pickerMonth = d.getMonth();
      this.render();
    };
    const prev = pop.querySelector('#day-cal-prev');
    const next = pop.querySelector('#day-cal-next');
    if (prev) prev.onclick = () => stepMonth(-1);
    if (next) next.onclick = () => stepMonth(1);
    pop.querySelectorAll('[data-date]').forEach(btn => {
      btn.onclick = () => {
        const [yy, mm, dd] = btn.dataset.date.split('-').map(Number);
        this.closePicker();
        this.day = new Date(yy, mm - 1, dd);
        this.day.setHours(0, 0, 0, 0);
        this.zoom = null;
        this.load();
      };
    });
  }

  styles() {
    return super.styles() + `
      .tagesverlauf-card .plot { position: relative; width: 100%; height: 360px; }
      .tagesverlauf-card .wrap { position: relative; width: 100%; height: 100%; }
      .tagesverlauf-card svg { width: 100%; height: 100%; display: block; }
      .tagesverlauf-card .cur { stroke: #888; stroke-dasharray: 3 3; visibility: hidden; pointer-events: none; }
      .tagesverlauf-card .sel { pointer-events: none; }
      .tagesverlauf-card .hv { touch-action: none; cursor: crosshair; }
      .tagesverlauf-card .legend { margin-top: -10px; }
      .tagesverlauf-card .zoom-range { font-size: 13px; font-weight: 600; color: ${RED}; }
      .nav .day-label {
        display: inline-flex; align-items: center; gap: 6px;
        border: 1px solid #ccc; background: #fff; color: #333;
        border-radius: 14px; padding: 2px 10px; cursor: pointer;
        font-size: 14px; font-weight: 600; font-family: inherit;
      }
      .nav .day-label:hover, .nav .day-label[aria-expanded="true"] { border-color: ${RED}; color: ${RED}; }
      .nav .day-label svg { display: block; width: 14px; height: 14px; }
      .cal-overlay { position: fixed; inset: 0; background: rgba(15, 23, 42, .06); z-index: 999; }
      .cal-pop {
        position: fixed; z-index: 1000; width: 300px; max-width: calc(100vw - 16px);
        box-sizing: border-box; background: #fff; color: #333;
        border: 1px solid #d7dee8; border-radius: 14px;
        box-shadow: 0 12px 32px rgba(15, 23, 42, .18);
        padding: 12px; font-family: Roboto, 'Noto Sans', sans-serif;
      }
      .cal-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
      .cal-head button {
        width: 30px; height: 30px; flex: 0 0 auto; border: 1px solid #ccc; border-radius: 8px;
        background: #fff; color: #555; font-size: 18px; line-height: 1; cursor: pointer;
      }
      .cal-head button:hover:not(:disabled) { border-color: ${RED}; color: ${RED}; }
      .cal-head button:disabled { opacity: .35; cursor: default; }
      .cal-title { flex: 1; text-align: center; font-size: 15px; font-weight: 700; color: #333; }
      .cal-grid.days { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; }
      .cal-wd { text-align: center; font-size: 11px; font-weight: 600; color: #888; padding-bottom: 2px; }
      .cal-blank { display: block; }
      .cal-day {
        border: 1px solid transparent; background: #f5f7fa; border-radius: 8px;
        padding: 7px 0; font-size: 13px; color: #333; cursor: pointer;
        font-family: inherit; text-align: center; line-height: 1.2;
      }
      .cal-day:hover:not(:disabled) { background: #e8f0fe; border-color: ${RED}; color: ${RED}; }
      .cal-day.today { box-shadow: inset 0 0 0 1px ${RED}; color: ${RED}; font-weight: 700; }
      .cal-day.sel { background: ${RED}; border-color: ${RED}; color: #fff; font-weight: 600; box-shadow: none; }
      .cal-day:disabled { opacity: .32; cursor: default; }
      .cal-hint { margin-top: 8px; font-size: 11px; color: #888; text-align: center; }
    `;
  }

  render() {
    const dayStr = this.day.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
    const nav = `<button data-d="-1" title="Vorheriger Tag">‹</button>
      <button id="day-label" type="button" class="day-label" aria-haspopup="dialog" aria-expanded="${this._pickerOpen}" title="Datum auswählen">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2m0 16H5V10h14zm0-12H5V6h14z"/></svg>
        <span>${dayStr}</span>
      </button>
      <button data-d="1" title="Nächster Tag">›</button><button data-d="0">Heute</button><span class="zoom-range" style="${this.zoom ? '' : 'display:none'}"></span><button class="zoom-reset" style="${this.zoom ? '' : 'display:none'}" title="Zoom zurücksetzen">Zoom zurücksetzen</button>`;
    const legend = this.series.map((s, i) => `<span data-i="${i}" class="${s.hidden ? 'off' : ''}"><i style="background:${s.color}"></i>${s.name}</span>`).join('');

    this.shadowRoot.innerHTML = `<style>${this.styles()}</style>
    <ha-card class="rct-card tagesverlauf-card">
      <div class="selector">Tagesverlauf</div>
      <div class="legend">${legend}</div>
      <div class="nav">${nav}</div>
      <div class="wrap"><div class="plot"><div class="msg">Lade Daten …</div></div><div class="tip"></div></div>
    </ha-card>
    ${this.pickerHtml()}`;

    this.shadowRoot.querySelectorAll('.legend span').forEach(el => {
      el.onclick = () => { const s = this.series[el.dataset.i]; s.hidden = !s.hidden; this.render(); };
    });
    this.shadowRoot.querySelectorAll('.nav button[data-d]').forEach(btn => {
      btn.onclick = () => this.nav(btn.dataset.d);
    });
    const dayLabel = this.shadowRoot.querySelector('#day-label');
    if (dayLabel) dayLabel.onclick = () => this.togglePicker();
    this.bindPicker();
    const zoomReset = this.shadowRoot.querySelector('.zoom-reset');
    if (zoomReset) zoomReset.onclick = () => { this.zoom = null; this.draw(); };

    if (this._data) this.draw();
    if (this._pickerOpen) this.positionPicker();
  }

  nav(d) {
    if (d === '0') {
      this.day = new Date();
      this.day.setHours(0, 0, 0, 0);
    } else {
      const n = new Date(this.day);
      n.setDate(n.getDate() + +d);
      const maxDay = new Date();
      maxDay.setDate(maxDay.getDate() + 1);
      maxDay.setHours(0, 0, 0, 0);
      if (n > maxDay) return;
      this.day = n;
    }
    this.zoom = null;
    this.load();
  }

  async load(opts = {}) {
    if (opts && opts.poll && !this.shouldPoll()) return;
    try {
      const res = await this.fetchData();  // Use fetchData() which includes forecast
      this._data = res;
      this.render();
    } catch (e) {
      console.error('[Tagesverlauf] load error:', e);
      this.renderError(e.message);
    }
  }

  updateZoomUi() {
    const btn = this.shadowRoot.querySelector('.zoom-reset');
    const lbl = this.shadowRoot.querySelector('.zoom-range');
    const z = this.zoom;
    if (btn) btn.style.display = z ? '' : 'none';
    if (lbl) {
      if (z) {
        const f = (t) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
        lbl.textContent = `${f(Math.min(z.t0, z.t1))} – ${f(Math.max(z.t0, z.t1))}`;
        lbl.style.display = '';
      } else {
        lbl.style.display = 'none';
      }
    }
  }

  draw() {
    const plot = this.shadowRoot.querySelector('.plot');
    if (!plot || !this._data) {
      if (plot) plot.innerHTML = '<div class="msg">Keine Daten</div>';
      this.updateZoomUi();
      return;
    }

    if (plot.clientWidth === 0) return; // Zeichnen erfolgt, sobald das Widget sichtbar ist (ResizeObserver)

    // Full local day (00:00 – 24:00) as x-axis; backend delivers the local day in UTC timestamps
    const t0 = +this.day;
    const t1 = t0 + 86400000;

    // Convert W to kW for power values and keep only points inside the displayed day
    const rawDayData = Array.isArray(this._data.data) ? this._data.data : [];
    const data = rawDayData.map(d => ({
      ...d,
      pv: d.pv != null ? d.pv / 1000 : null,
      ac: d.ac != null ? d.ac / 1000 : null,
      house: d.house != null ? d.house / 1000 : null,
      grid: d.grid != null ? d.grid / 1000 : null,
      battery: d.battery != null ? d.battery / 1000 : null,
      soc: d.soc
    })).filter(d => ts(d.time) >= t0 && ts(d.time) <= t1);

    // Prepare forecast data as full-day series (from this._data.forecast)
    let forecastData = null;
    if (this._data.forecast && this._data.forecast.length > 0) {
      forecastData = this._data.forecast.map(f => ({
        time: f.time,
        pv_forecast: f.pv_forecast
      })).filter(f => ts(f.time) >= t0 && ts(f.time) <= t1);
    }

    // Forecast-only days (e.g. tomorrow without measured data) are allowed
    if (data.length === 0 && (!forecastData || forecastData.length === 0)) {
      plot.innerHTML = '<div class="msg">Keine Daten</div>';
      this.updateZoomUi();
      return;
    }

    // Sichtbarer Zeitbereich: Zoom-Intervall oder ganzer Tag
    let z0 = t0, z1 = t1;
    if (this.zoom) {
      z0 = Math.max(t0, Math.min(this.zoom.t0, this.zoom.t1));
      z1 = Math.min(t1, Math.max(this.zoom.t0, this.zoom.t1));
      if (z1 - z0 < 60000) { this.zoom = null; z0 = t0; z1 = t1; }
    }
    this.updateZoomUi();

    const W = Math.max(300, plot.clientWidth);
    const H = 360;
    const m = { l: 52, r: 52, t: 10, b: 30 };
    const pw = W - m.l - m.r;
    const ph = H - m.t - m.b;

    const vis = this.series.filter(s => {
      if (s.hidden) return false;
      if (s.key === 'pv_forecast') return forecastData && forecastData.some(f => f.pv_forecast != null);
      return data.some(d => d[s.key] != null);
    });
    // Y-Achse auf den sichtbaren Ausschnitt skalieren (include forecast data)
    const scaleData = data.filter(d => ts(d.time) >= z0 && ts(d.time) <= z1);
    const baseData = scaleData.length ? scaleData : data;
    let pow = vis.filter(x => x.axis !== 'soc').flatMap(x => baseData.map(d => d[x.key]).filter(v => v != null));
    // Add forecast values to Y-axis range
    if (vis.some(s => s.key === 'pv_forecast') && forecastData) {
      const fcVals = forecastData.filter(f => ts(f.time) >= z0 && ts(f.time) <= z1).map(f => f.pv_forecast).filter(v => v != null);
      pow = pow.concat(fcVals);
    }
    let lo = Math.min(0, ...pow), hi = Math.max(0.5, ...pow);
    const sp = (hi - lo) * 0.04;
    lo -= lo < 0 ? sp : 0;
    hi += sp;

    const X = (t) => m.l + ((t - z0) / (z1 - z0)) * pw;
    const Y = (v) => m.t + ((hi - v) / (hi - lo)) * ph;
    const S = (v) => m.t + ((100 - v) / 100) * ph;

    let g = '';
    // Grid
    this.ticks(lo, hi, 9).forEach(v => {
      g += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e8e8e8"/>`;
      g += `<text x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="#333">${v.toFixed(2)}</text>`;
    });
    for (let p = 0; p <= 100; p += 10) {
      g += `<text x="${W - m.r + 6}" y="${S(p) + 4}" font-size="11" fill="#333">${p}</text>`;
    }

    // X-Achse: sinnvolle Tick-Schritte je nach Zoom-Spanne
    const span = z1 - z0;
    const maxTicks = Math.max(2, Math.floor(pw / 68));
    const steps = [60000, 120000, 300000, 600000, 900000, 1800000, 3600000, 7200000, 10800000, 21600000, 43200000];
    let xstep = steps[steps.length - 1];
    for (const st of steps) { if (span / st <= maxTicks) { xstep = st; break; } }
    const fmtTime = (t) => { const dt = new Date(t); return `${pad(dt.getHours())}:${pad(dt.getMinutes())}`; };
    const k0 = Math.ceil((z0 - t0) / xstep);
    for (let k = k0; ; k++) {
      const tt = t0 + k * xstep;
      if (tt > z1) break;
      const xx = X(tt);
      g += `<line x1="${xx}" x2="${xx}" y1="${m.t}" y2="${m.t + ph}" stroke="#f1f1f1"/>`;
      g += `<text x="${xx}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#333">${fmtTime(tt)}</text>`;
    }
    g += `<line x1="${m.l}" x2="${W - m.r}" y1="${m.t + ph}" y2="${m.t + ph}" stroke="#ccc"/>`;
    g += `<text transform="translate(14 ${m.t + ph / 2}) rotate(-90)" text-anchor="middle" font-size="12" font-weight="700">kW</text>`;
    g += `<text transform="translate(${W - 10} ${m.t + ph / 2}) rotate(90)" text-anchor="middle" font-size="12" font-weight="700">SOC (%)</text>`;

    let sg = '';
    vis.forEach(({ key, color, axis }) => {
      // Use full forecast data for pv_forecast, regular data for others
      let pts;
      if (key === 'pv_forecast' && forecastData) {
        pts = forecastData.map(f => [X(ts(f.time)), f.pv_forecast]).filter(p => p[1] != null);
      } else if (key === 'cons') {
        // Consumption: use cons field from month data, fall back to house from day data
        pts = data.map(d => [X(ts(d.time)), (d.cons != null ? d.cons : d.house)]).filter(p => p[1] != null);
      } else {
        pts = data.map(d => [X(ts(d.time)), d[key]]).filter(p => p[1] != null);
      }
      if (pts.length === 0) return;
      if (axis === 'soc') {
        sg += `<polyline points="${pts.map(p => `${p[0]},${S(p[1])}`).join(' ')}" fill="none" stroke="${color}" stroke-width="2" opacity=".75"/>`;
        return;
      }
      if (key === 'pv_forecast') {
        // Forecast as dashed line
        const path = `M${pts[0][0]},${Y(pts[0][1])} L${pts.map(p => `${p[0]},${Y(p[1])}`).join(' L')}`;
        sg += `<path d="${path}" fill="none" stroke="${color}" stroke-width="2" stroke-dasharray="8,4" stroke-linecap="round" stroke-linejoin="round"/>`;
        return;
      }
      const path = `M${pts[0][0]},${Y(0)} L${pts.map(p => `${p[0]},${Y(p[1])}`).join(' L')} L${pts[pts.length-1][0]},${Y(0)} Z`;
      sg += `<path d="${path}" fill="${color}" fill-opacity=".6" stroke="${color}" stroke-width="1.6" stroke-linejoin="round"/>`;
    });

    const clipId = 'tv-clip';
    plot.innerHTML = `<svg width="${W}" height="${H}">
      <defs><clipPath id="${clipId}"><rect x="${m.l}" y="${m.t}" width="${pw}" height="${ph}"/></clipPath></defs>
      ${g}
      <g clip-path="url(#${clipId})">${sg}</g>
      <rect class="sel" x="${m.l}" y="${m.t}" width="0" height="${ph}" fill="${RED}" fill-opacity=".12" stroke="${RED}" stroke-width="1" visibility="hidden"/>
      <line class="cur" y1="${m.t}" y2="${m.t + ph}" stroke="#888" stroke-dasharray="3 3" visibility="hidden"/>
      <rect class="hv" x="${m.l}" y="${m.t}" width="${pw}" height="${ph}" fill="transparent"/>
    </svg>`;

    const cur = plot.querySelector('.cur');
    const rect = plot.querySelector('.hv');
    const sel = plot.querySelector('.sel');
    const tip = this.shadowRoot.querySelector('.tip');

    const bxOf = (ev) => ev.clientX - rect.ownerSVGElement.getBoundingClientRect().left;
    const clampX = (bx) => Math.max(m.l, Math.min(m.l + pw, bx));
    const timeAt = (bx) => z0 + ((clampX(bx) - m.l) / pw) * (z1 - z0);

    let drag = null;

    rect.onpointerdown = (ev) => {
      if (ev.button !== undefined && ev.button !== 0) return;
      const bx = clampX(bxOf(ev));
      drag = { x0: bx, x1: bx };
      try { rect.setPointerCapture(ev.pointerId); } catch (_) {}
      sel.setAttribute('x', bx);
      sel.setAttribute('width', 0);
      sel.setAttribute('visibility', 'visible');
      cur.setAttribute('visibility', 'hidden');
      tip.style.display = 'none';
      ev.preventDefault();
    };

    rect.onpointermove = (ev) => {
      const bx = bxOf(ev);
      if (drag) {
        drag.x1 = clampX(bx);
        sel.setAttribute('x', Math.min(drag.x0, drag.x1));
        sel.setAttribute('width', Math.abs(drag.x1 - drag.x0));
        return;
      }
      const cxb = clampX(bx);
      const t = timeAt(bx);
      cur.setAttribute('x1', cxb);
      cur.setAttribute('x2', cxb);
      cur.setAttribute('visibility', 'visible');

      const tm = new Date(t);
      const nearest = (arr) => arr.reduce((a, b) => Math.abs(ts(b.time) - t) < Math.abs(ts(a.time) - t) ? b : a);
      const bestDay = data.length ? nearest(data) : null;
      const bestFc = forecastData && forecastData.length ? nearest(forecastData) : null;
      const rows = vis.map(({ key, color, axis, name }) => {
        const val = key === 'pv_forecast' ? (bestFc ? bestFc.pv_forecast : null) : (bestDay ? bestDay[key] : null);
        if (val == null) return '';
        return `<div><span style="color:${color}">●</span> ${name}: <b>${axis === 'soc' ? de(val, 1) + ' %' : de(val) + ' kW'}</b></div>`;
      }).join('');
      tip.innerHTML = `<b>${pad(tm.getHours())}:${pad(tm.getMinutes())} Uhr</b>${rows}`;
      tip.style.display = 'block';
      tip.style.left = (cxb + 14 + tip.offsetWidth > W ? cxb - tip.offsetWidth - 14 : cxb + 14) + 'px';
      tip.style.top = '10px';
    };

    const endDrag = (ev, commit) => {
      if (!drag) return;
      const d = drag;
      drag = null;
      sel.setAttribute('visibility', 'hidden');
      try { rect.releasePointerCapture(ev.pointerId); } catch (_) {}
      if (!commit) return;
      const x0 = Math.min(d.x0, d.x1), x1 = Math.max(d.x0, d.x1);
      if (x1 - x0 >= 8) {
        const nt0 = timeAt(x0), nt1 = timeAt(x1);
        if (nt1 - nt0 >= 60000) {
          this.zoom = { t0: nt0, t1: nt1 };
          this.draw();
        }
      }
    };
    rect.onpointerup = (ev) => endDrag(ev, true);
    rect.onpointercancel = (ev) => endDrag(ev, false);
    rect.onpointerleave = () => { if (!drag) { cur.setAttribute('visibility', 'hidden'); tip.style.display = 'none'; } };
    rect.ondblclick = () => { if (this.zoom) { this.zoom = null; this.draw(); } };
  }

  ticks(min, max, n) {
    const r = [];
    for (let i = 0; i < n; i++) r.push(min + ((max - min) * i) / (n - 1));
    return r;
  }
}

// ============================================================
// MONAT CARD
// ============================================================

class RctMonatCard extends RctCard {
  constructor() {
    super();
    this.range = 'monat';
    this.cmp = 'aus';
    this.ref = new Date();
    this.ref.setDate(1);
    this.ref.setHours(0, 0, 0, 0);
    this.yearStart = 2023; // Gesamt-Ansicht: 10-Jahres-Fenster, scrollbar in 2er-Schritten
    this.series = [
      { key: 'pv', name: 'PV', stat: 'energy.e_dc_total[0]', color: '#e06666' },
      { key: 'feed', name: 'Einspeisung', stat: 'energy.e_grid_feed_total', color: '#22a422' },
      { key: 'self', name: 'Eigenverbrauch', calc: 'self', color: '#f1d96a', hidden: true },
      { key: 'imp', name: 'Bezug', stat: 'energy.e_grid_load_total', color: '#7cd3e2', hidden: true },
      { key: 'cons', name: 'Verbrauch', calc: 'cons', color: '#555555' },
    ].map(s => ({ ...s, hidden: false }));
    this._data = null;
    this._cache = new Map();
    this._cdata = null;
    this._sp = null;
    this._csp = null;
    this._ro = null;
    this._pickerOpen = false;
    this._pickerYear = null;
  }

  connectedCallback() {
    super.connectedCallback();
    if (!this._ro && typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(() => {
        if (this._data && this.shadowRoot.querySelector('.plot')) this.draw();
      });
      this._ro.observe(this);
    }
    this._onPickerReposition = () => { if (this._pickerOpen) this.positionPicker(); };
    window.addEventListener('resize', this._onPickerReposition);
    window.addEventListener('scroll', this._onPickerReposition, true);
    this._onPickerKey = (e) => {
      if (e.key === 'Escape' && this._pickerOpen) this.closePicker();
    };
    document.addEventListener('keydown', this._onPickerKey);
  }

  disconnectedCallback() {
    if (this._ro) { this._ro.disconnect(); this._ro = null; }
    if (this._onPickerReposition) {
      window.removeEventListener('resize', this._onPickerReposition);
      window.removeEventListener('scroll', this._onPickerReposition, true);
    }
    if (this._onPickerKey) document.removeEventListener('keydown', this._onPickerKey);
    super.disconnectedCallback();
  }

  shouldPoll() {
    if (this._pickerOpen) return false;
    const now = new Date();
    if (this.range === 'monat') {
      return this.ref.getFullYear() === now.getFullYear() && this.ref.getMonth() === now.getMonth();
    }
    if (this.range === 'jahr') return this.ref.getFullYear() === now.getFullYear();
    return false;
  }

  refStr() {
    return localDateStr(this.ref);
  }

  apiRef() {
    // Gesamt: 10-Jahres-Fenster beginnt bei yearStart; Monat/Jahr: aktuelles Referenzdatum
    if (this.range === 'gesamt') return `${this.yearStart}-01-01`;
    return this.refStr();
  }

  async fetchData() {
    return fetchMonthChart(this.range, this.cmp, this.apiRef());
  }

  openPicker() {
    this._pickerOpen = true;
    this._pickerYear = this.range === 'gesamt' ? this.yearStart : this.ref.getFullYear();
    this.render();
  }

  closePicker() {
    this._pickerOpen = false;
    this._pickerYear = null;
    const ov = this.shadowRoot.querySelector('#cal-overlay');
    const pop = this.shadowRoot.querySelector('#cal-pop');
    if (ov) ov.remove();
    if (pop) pop.remove();
    const label = this.shadowRoot.querySelector('#period-label');
    if (label) label.setAttribute('aria-expanded', 'false');
  }

  togglePicker() {
    if (this._pickerOpen) this.closePicker();
    else this.openPicker();
  }

  positionPicker() {
    const pop = this.shadowRoot.querySelector('#cal-pop');
    const label = this.shadowRoot.querySelector('#period-label');
    if (!pop || !label) return;
    const r = label.getBoundingClientRect();
    const pw = pop.offsetWidth;
    const ph = pop.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = r.left + r.width / 2 - pw / 2;
    left = Math.max(8, Math.min(left, vw - pw - 8));
    let top = r.bottom + 8;
    if (top + ph > vh - 8) top = Math.max(8, r.top - ph - 8);
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
  }

  pickerHtml() {
    if (!this._pickerOpen) return '';
    const now = new Date();
    const cy = now.getFullYear();
    const cm = now.getMonth();
    let title = '';
    let grid = '';
    let header = '';
    let hint = '';

    if (this.range === 'monat') {
      const y = this._pickerYear ?? this.ref.getFullYear();
      const names = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
      title = `${y}`;
      const prevDisabled = y <= 2000;
      const nextDisabled = y >= cy;
      header = `<div class="cal-head">
        <button type="button" id="cal-prev" title="Vorheriges Jahr" ${prevDisabled ? 'disabled' : ''}>‹</button>
        <span class="cal-title">${title}</span>
        <button type="button" id="cal-next" title="Nächstes Jahr" ${nextDisabled ? 'disabled' : ''}>›</button>
      </div>`;
      grid = `<div class="cal-grid months">${names.map((n, i) => {
        const disabled = y > cy || (y === cy && i > cm);
        const sel = this.ref.getFullYear() === y && this.ref.getMonth() === i;
        return `<button type="button" class="cal-cell ${sel ? 'sel' : ''}" data-month="${i}" ${disabled ? 'disabled' : ''}>${n}</button>`;
      }).join('')}</div>`;
    } else if (this.range === 'jahr') {
      const y = this._pickerYear ?? this.ref.getFullYear();
      const ds = Math.floor(y / 10) * 10;
      title = `${ds} – ${ds + 9}`;
      const prevDisabled = ds <= 2000;
      const nextDisabled = ds + 10 > cy;
      header = `<div class="cal-head">
        <button type="button" id="cal-prev" title="Vorheriges Jahrzehnt" ${prevDisabled ? 'disabled' : ''}>‹</button>
        <span class="cal-title">${title}</span>
        <button type="button" id="cal-next" title="Nächstes Jahrzehnt" ${nextDisabled ? 'disabled' : ''}>›</button>
      </div>`;
      const cells = [];
      for (let i = 0; i < 10; i++) {
        const yr = ds + i;
        const disabled = yr > cy;
        const sel = this.ref.getFullYear() === yr;
        cells.push(`<button type="button" class="cal-cell ${sel ? 'sel' : ''}" data-year="${yr}" ${disabled ? 'disabled' : ''}>${yr}</button>`);
      }
      grid = `<div class="cal-grid years">${cells.join('')}</div>`;
    } else {
      const maxY = Math.max(2023, cy);
      title = 'Startjahr';
      header = `<div class="cal-head"><span class="cal-title">${title}</span></div>`;
      const cells = [];
      for (let yr = 2023; yr <= maxY; yr++) {
        const sel = this.yearStart === yr;
        cells.push(`<button type="button" class="cal-cell ${sel ? 'sel' : ''}" data-start-year="${yr}">${yr}</button>`);
      }
      grid = `<div class="cal-grid years">${cells.join('')}</div>`;
      hint = `<div class="cal-hint">10-Jahres-Fenster ab Startjahr</div>`;
    }

    return `<div id="cal-overlay" class="cal-overlay"></div>
      <div id="cal-pop" class="cal-pop" role="dialog" aria-label="Intervall auswählen">
        ${header}
        ${grid}
        ${hint}
      </div>`;
  }

  bindPicker() {
    const overlay = this.shadowRoot.querySelector('#cal-overlay');
    if (overlay) overlay.onclick = () => this.closePicker();
    const pop = this.shadowRoot.querySelector('#cal-pop');
    if (!pop) return;
    const prev = pop.querySelector('#cal-prev');
    const next = pop.querySelector('#cal-next');
    if (prev) prev.onclick = () => {
      if (this.range === 'monat') this._pickerYear = (this._pickerYear ?? this.ref.getFullYear()) - 1;
      else if (this.range === 'jahr') {
        const ds = Math.floor((this._pickerYear ?? this.ref.getFullYear()) / 10) * 10;
        this._pickerYear = ds - 10;
      }
      this.render();
    };
    if (next) next.onclick = () => {
      if (this.range === 'monat') this._pickerYear = (this._pickerYear ?? this.ref.getFullYear()) + 1;
      else if (this.range === 'jahr') {
        const ds = Math.floor((this._pickerYear ?? this.ref.getFullYear()) / 10) * 10;
        this._pickerYear = ds + 10;
      }
      this.render();
    };
    pop.querySelectorAll('[data-month]').forEach(btn => {
      btn.onclick = () => {
        const y = this._pickerYear ?? this.ref.getFullYear();
        this.closePicker();
        this.ref = new Date(y, Number(btn.dataset.month), 1);
        this.load();
      };
    });
    pop.querySelectorAll('[data-year]').forEach(btn => {
      btn.onclick = () => {
        this.closePicker();
        this.ref = new Date(Number(btn.dataset.year), 0, 1);
        this.load();
      };
    });
    pop.querySelectorAll('[data-start-year]').forEach(btn => {
      btn.onclick = () => {
        this.closePicker();
        this.yearStart = Number(btn.dataset.startYear);
        this.load();
      };
    });
  }

  styles() {
    return super.styles() + `
      .monat-card .plot { position: relative; width: 100%; height: 380px; }
      .monat-card .wrap { position: relative; width: 100%; height: 100%; }
      .monat-card svg { width: 100%; height: 100%; display: block; }
      .monat-card .hv { fill: transparent; }
      .nav { flex-wrap: wrap; }
      .seg { display: inline-flex; border: 1px solid #ccc; border-radius: 14px; overflow: hidden; }
      .seg button { border: none; border-radius: 0; padding: 2px 12px; background: #fff; color: #555; font-size: 14px; cursor: pointer; }
      .seg button.on { background: ${RED}; color: #fff; }
      .period-nav { display: inline-flex; align-items: center; gap: 8px; }
      .period-nav .period-label {
        display: inline-flex; align-items: center; gap: 6px;
        border: 1px solid #ccc; background: #fff; color: #333;
        border-radius: 14px; padding: 2px 10px; cursor: pointer;
        font-size: 14px; font-weight: 600; font-family: inherit;
      }
      .period-nav .period-label:hover, .period-nav .period-label[aria-expanded="true"] { border-color: ${RED}; color: ${RED}; }
      .period-nav .period-label svg { display: block; width: 14px; height: 14px; }
      .year-nav { display: flex; justify-content: center; align-items: center; gap: 12px; margin-top: 8px; font-size: 13px; color: #555; }
      .year-nav .year-range { font-weight: 600; color: #333; }
      .btn-nav:disabled { opacity: .35; cursor: default; }
      .cmp-select { border: 1px solid #ccc; border-radius: 14px; padding: 3px 8px; background: #fff; color: #555; font-size: 14px; cursor: pointer; }
      .cal-overlay { position: fixed; inset: 0; background: rgba(15, 23, 42, .06); z-index: 999; }
      .cal-pop {
        position: fixed; z-index: 1000; width: 278px; max-width: calc(100vw - 16px);
        box-sizing: border-box; background: #fff; color: #333;
        border: 1px solid #d7dee8; border-radius: 14px;
        box-shadow: 0 12px 32px rgba(15, 23, 42, .18);
        padding: 12px; font-family: Roboto, 'Noto Sans', sans-serif;
      }
      .cal-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
      .cal-head button {
        width: 30px; height: 30px; flex: 0 0 auto; border: 1px solid #ccc; border-radius: 8px;
        background: #fff; color: #555; font-size: 18px; line-height: 1; cursor: pointer;
      }
      .cal-head button:hover:not(:disabled) { border-color: ${RED}; color: ${RED}; }
      .cal-head button:disabled { opacity: .35; cursor: default; }
      .cal-title { flex: 1; text-align: center; font-size: 15px; font-weight: 700; color: #333; }
      .cal-grid { display: grid; gap: 6px; }
      .cal-grid.months { grid-template-columns: repeat(3, 1fr); }
      .cal-grid.years { grid-template-columns: repeat(5, 1fr); }
      .cal-cell {
        border: 1px solid transparent; background: #f5f7fa; border-radius: 8px;
        padding: 8px 2px; font-size: 13px; color: #333; cursor: pointer;
        font-family: inherit; text-align: center;
      }
      .cal-cell:hover:not(:disabled) { background: #e8f0fe; border-color: ${RED}; color: ${RED}; }
      .cal-cell.sel { background: ${RED}; border-color: ${RED}; color: #fff; font-weight: 600; }
      .cal-cell:disabled { opacity: .32; cursor: default; }
      .cal-hint { margin-top: 8px; font-size: 11px; color: #888; text-align: center; }
    `;
  }

  spec(base) {
    const y = base.getFullYear(), m = base.getMonth();
    if (this.range === 'jahr') return {
      s: new Date(y, 0, 1), e: new Date(y + 1, 0, 1), period: 'month', n: 12,
      idx: (t) => new Date(t).getMonth(), label: (i) => MONATE[i].slice(0, 3), long: (i) => `${MONATE[i]} ${y}`, title: `${y}`
    };
    if (this.range === 'gesamt') {
      const ys = this.yearStart;
      return {
        s: new Date(ys, 0, 1), e: new Date(ys + 10, 0, 1), period: 'year', n: 10,
        idx: (t) => new Date(t).getFullYear() - ys,
        label: (i) => `${ys + i}`, long: (i) => `${ys + i}`,
        title: `${ys} – ${ys + 9}`
      };
    }
    const e = new Date(y, m + 1, 1);
    const n = Math.round((e - new Date(y, m, 1)) / 86400000);
    return {
      s: new Date(y, m, 1), e, period: 'day', n,
      idx: (t) => new Date(t).getDate() - 1,
      label: (i) => `${pad(i + 1)}.${pad(m + 1)}.${y}`,
      long: (i) => `${pad(i + 1)}.${pad(m + 1)}.${y}`,
      title: `${MONATE[m]} ${y}`
    };
  }

  cmpBase() {
    if (this.range === 'gesamt' || this.cmp === 'aus') return null;
    const b = new Date(this.ref);
    if (this.cmp === 'vorjahr' || this.range === 'jahr') b.setFullYear(b.getFullYear() - 1);
    else b.setMonth(b.getMonth() - 1);
    return b;
  }

  render() {
    const sp = this.spec(this.ref);
    const cb = this.cmpBase();
    const csp = cb ? this.spec(cb) : null;

    const nav = `
      <span class="seg">
        <button data-r="monat" class="seg-btn ${this.range === 'monat' ? 'on' : ''}">Monat</button>
        <button data-r="jahr" class="seg-btn ${this.range === 'jahr' ? 'on' : ''}">Jahr</button>
        <button data-r="gesamt" class="seg-btn ${this.range === 'gesamt' ? 'on' : ''}">Gesamt</button>
      </span>
      <span class="period-nav">
        <button id="btn-prev" class="btn-nav" style="${this.range === 'gesamt' ? 'display:none' : ''}" title="Zurück">‹</button>
        <button id="period-label" type="button" class="period-label" aria-haspopup="dialog" aria-expanded="${this._pickerOpen}" title="Intervall auswählen">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2m0 16H5V10h14zm0-12H5V6h14z"/></svg>
          <span>${sp.title}</span>
        </button>
        <button id="btn-next" class="btn-nav" style="${this.range === 'gesamt' ? 'display:none' : ''}" title="Weiter">›</button>
      </span>
      <select class="cmp-select" style="${this.range === 'gesamt' ? 'display:none' : ''}">
        <option value="aus" ${this.cmp === 'aus' ? 'selected' : ''}>Kein Vergleich</option>
        <option value="vorperiode" ${this.cmp === 'vorperiode' ? 'selected' : ''} ${this.range === 'jahr' ? 'disabled' : ''}>Vorperiode</option>
        <option value="vorjahr" ${this.cmp === 'vorjahr' ? 'selected' : ''}>Vorjahr</option>
      </select>
    `;

    const legend = this.series.map((s, i) => `<span data-i="${i}" class="${s.hidden ? 'off' : ''}"><i style="background:${s.color}"></i>${s.name}</span>`).join('');

    // Gesamt-Ansicht: 10-Jahres-Fenster, Scrollen in 2-Jahres-Schritten
    const maxStart = Math.max(2023, new Date().getFullYear());
    const yearNav = this.range === 'gesamt' ? `<div class="year-nav">
      <button id="year-prev" class="btn-nav" ${this.yearStart > 2023 ? '' : 'disabled'} title="2 Jahre zurück">‹ 2 Jahre</button>
      <span class="year-range">${this.yearStart} – ${this.yearStart + 9}</span>
      <button id="year-next" class="btn-nav" ${this.yearStart + 2 <= maxStart ? '' : 'disabled'} title="2 Jahre vor">2 Jahre ›</button>
    </div>` : '';

    this.shadowRoot.innerHTML = `<style>${this.styles()}</style>
    <ha-card class="rct-card monat-card">
      <div class="selector">Monatswerte</div>
      <div class="legend">${legend}</div>
      <div class="nav">${nav}</div>
      <div class="wrap"><div class="plot"><div class="msg">Lade Daten …</div></div><div class="tip"></div></div>
      ${yearNav}
      <div class="sum"></div>
    </ha-card>
    ${this.pickerHtml()}`;

    this.shadowRoot.querySelectorAll('.seg-btn').forEach(btn => {
      btn.onclick = () => {
        this._pickerOpen = false;
        this._pickerYear = null;
        this.range = btn.dataset.r;
        this.load();
      };
    });
    const prevBtn = this.shadowRoot.querySelector('#btn-prev');
    if (prevBtn) prevBtn.onclick = () => this.nav(-1);
    const nextBtn = this.shadowRoot.querySelector('#btn-next');
    if (nextBtn) nextBtn.onclick = () => this.nav(1);
    const periodLabel = this.shadowRoot.querySelector('#period-label');
    if (periodLabel) periodLabel.onclick = () => this.togglePicker();
    this.bindPicker();
    const yp = this.shadowRoot.querySelector('#year-prev');
    if (yp) yp.onclick = () => {
      if (this.yearStart > 2023) {
        this.yearStart -= 2;
        this._pickerOpen = false;
        this._pickerYear = null;
        this.load();
      }
    };
    const yn = this.shadowRoot.querySelector('#year-next');
    if (yn) yn.onclick = () => {
      if (this.yearStart + 2 <= maxStart) {
        this.yearStart += 2;
        this._pickerOpen = false;
        this._pickerYear = null;
        this.load();
      }
    };
    this.shadowRoot.querySelector('.cmp-select').onchange = (e) => { this.cmp = e.target.value; this.load(); };
    this.shadowRoot.querySelectorAll('.legend span').forEach(el => {
      el.onclick = () => { const s = this.series[el.dataset.i]; s.hidden = !s.hidden; this.render(); };
    });

    if (this._data) this.draw();
    if (this._pickerOpen) this.positionPicker();
  }

  nav(d) {
    const n = new Date(this.ref);
    if (this.range === 'jahr') n.setFullYear(n.getFullYear() + d);
    else n.setMonth(n.getMonth() + d);
    if (n > new Date()) return;
    this.ref = n;
    this.load();
  }

  async load(opts = {}) {
    if (opts && opts.poll && !this.shouldPoll()) return;
    const key = `${this.range}|${this.cmp}|${this.apiRef()}`;
    const hit = this._cache.get(key);
    const ttl = this.shouldPoll() ? 8000 : 5 * 60 * 1000;
    if (hit && Date.now() - hit.at < ttl) {
      this._data = hit.data;
      this.render();
      return;
    }
    try {
      const res = await fetchMonthChart(this.range, this.cmp, this.apiRef());
      this._cache.set(key, { at: Date.now(), data: res });
      this._data = res;
      this.render();
    } catch (e) {
      this.renderError(e.message);
    }
  }

  draw() {
    const plot = this.shadowRoot.querySelector('.plot');
    const sum = this.shadowRoot.querySelector('.sum');
    if (!plot || !this._data || !this._data.data) {
      if (plot) plot.innerHTML = '<div class="msg">Keine Daten</div>';
      return;
    }
    if (plot.clientWidth === 0) return; // Zeichnen erfolgt, sobald das Widget sichtbar ist (ResizeObserver)

    const data = this._data.data;
    const sp = this.spec(this.ref);
    const n = sp.n;
    const W = Math.max(300, plot.clientWidth);
    const H = 380;
    const rot = this.range === 'monat';
    const m = { l: 56, r: 12, t: 10, b: rot ? 72 : 30 };
    const pw = W - m.l - m.r;
    const ph = H - m.t - m.b;

    const vis = this.series.filter(s => !s.hidden && data.some(d => d && (d[s.key] != null || d[s.key + '_cmp'] != null)));
    const mx = Math.max(1, ...vis.flatMap(x => data.flatMap(d => d ? [d[x.key], d[x.key + '_cmp']] : []).filter(v => v != null)));
    const step = mx > 2000 ? 500 : mx > 200 ? 50 : 5;
    const hi = Math.ceil((mx * 1.12) / step) * step;
    const Y = (v) => m.t + ((hi - v) / hi) * ph;

    const slots = vis.length;
    const gw = pw / n;
    const bw = (gw * 0.76) / Math.max(1, slots);

    let g = '';
    this.ticks(0, hi, 6).forEach(v => {
      g += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e8e8e8"/>`;
      g += `<text x="${m.l - 8}" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="#333">${hi >= 1000 ? de(v, 0) : v.toFixed(2)}</text>`;
    });
    g += `<text transform="translate(14 ${m.t + ph / 2}) rotate(-90)" text-anchor="middle" font-size="12" font-weight="700">kWh</text>`;

    const bar = (x, v, col, ghost) => v == null ? '' : `<rect x="${x}" y="${Y(Math.max(0, v))}" width="${Math.max(1, bw - 1)}" height="${Math.max(0, Y(0) - Y(Math.max(0, v)))}" fill="${col}" fill-opacity="${ghost ? 0.22 : 0.7}" stroke="${col}"${ghost ? ' stroke-dasharray="3 2"' : ''}/>`;

    for (let i = 0; i < n; i++) {
      const cx = m.l + gw * (i + 0.5);
      const row = data[i] || {};
      let x = cx - (bw * slots) / 2;
      vis.forEach(({ key, color }) => {
        if (row[key + '_cmp'] != null) g += bar(x, row[key + '_cmp'], color, true);
        g += bar(x, row[key], color, false);
        x += bw;
      });
      if (rot) {
        if (gw > 14 || i % 2 === 0) g += `<text transform="translate(${cx + 4} ${m.t + ph + 10}) rotate(-45)" text-anchor="end" font-size="11" fill="#333">${sp.label(i)}</text>`;
      } else {
        g += `<text x="${cx}" y="${m.t + ph + 18}" text-anchor="middle" font-size="12" fill="#333">${sp.label(i)}</text>`;
      }
      g += `<line x1="${cx}" x2="${cx}" y1="${m.t + ph}" y2="${m.t + ph + 4}" stroke="#ccc"/>`;
    }
    g += `<line x1="${m.l}" x2="${W - m.r}" y1="${m.t + ph}" y2="${m.t + ph}" stroke="#ccc"/>`;

    plot.innerHTML = `<svg width="${W}" height="${H}">${g}<rect class="hv" x="${m.l}" y="${m.t}" width="${pw}" height="${ph}" fill="transparent"/></svg>`;

    const e2 = (v) => v >= 1000 ? `${de(v / 1000)} MWh` : `${de(v)} kWh`;
    const delta = (a, b) => { if (!b) return ''; const p = ((a - b) / b) * 100; return ` <span class="${p >= 0 ? 'up' : 'down'}">${p >= 0 ? '+' : '−'}${de(Math.abs(p), 0)} %</span>`; };

    const hv = plot.querySelector('.hv');
    const tip = this.shadowRoot.querySelector('.tip');

    hv.onmousemove = (ev) => {
      const bx = ev.clientX - hv.ownerSVGElement.getBoundingClientRect().left;
      const i = Math.min(n - 1, Math.max(0, Math.floor((bx - m.l) / gw)));
      const row = data[i] || {};
      const rows = vis.map(({ key, color, name }) => {
        const cur = row[key], cmpv = row[key + '_cmp'];
        return `<div><span style="color:${color}">●</span> ${name}: <b>${cur == null ? '–' : e2(cur)}</b>${cmpv != null ? ` <span style="color:#999">(Vergleich: ${e2(cmpv)})</span>` : ''}</div>`;
      }).join('');
      tip.innerHTML = `<b>${sp.long(i)}</b>${rows}`;
      tip.style.display = 'block';
      tip.style.left = (bx + 14 + tip.offsetWidth > W ? bx - tip.offsetWidth - 14 : bx + 14) + 'px';
      tip.style.top = '10px';
    };
    hv.onmouseleave = () => tip.style.display = 'none';

    const tot = (a) => a.reduce((x, v) => x + (v || 0), 0);
    sum.innerHTML = vis.map(({ key, color, name }) => `<span><span style="color:${color}">●</span> ${name}: <b>${e2(tot(data.map(d => (d ? d[key] : 0) || 0)))}</b></span>`).join('');
  }

  ticks(min, max, n) {
    const r = [];
    for (let i = 0; i < n; i++) r.push(min + ((max - min) * i) / (n - 1));
    return r;
  }
}

// ============================================================
// Main App Initialization
// ============================================================
customElements.define('rct-energiefluss-card', RctEnergieflussCard);
customElements.define('rct-uebersicht-card', RctUebersichtCard);
customElements.define('rct-tagesverlauf-card', RctTagesverlaufCard);
customElements.define('rct-monat-card', RctMonatCard);
// ============================================================
// Energiestatistik Card
// ============================================================
class RctEnergiestatistikCard extends RctCard {
  constructor() {
    super();
    this._mode = 'heute';
    this._modes = [
      { key: 'heute', label: 'Heute', period: 'day' },
      { key: 'monat', label: 'Monat', period: 'month' },
      { key: 'jahr', label: 'Jahr', period: 'year' },
      { key: 'gesamt', label: 'Insgesamt', period: 'total' },
    ];
    this._selectedMode = 'heute';
  }

  async fetchData() {
    const d = await fetchOverview(this._selectedMode);
    const gen = Number(d?.gen) || 0;
    const self = Number(d?.self) || 0;
    const feed = Number(d?.feed) || 0;
    const grid = Number(d?.grid) || 0;
    const consumption = self + grid;
    const autarkie = consumption > 0 ? (self / consumption) * 100 : 0;
    const eigenverbrauchPct = gen > 0 ? (self / gen) * 100 : 0;

    return {
      gen,
      self,
      feed,
      grid,
      co2: Number(d?.co2) || 0,
      autarkie: Math.max(0, Math.min(100, autarkie)),
      eigenverbrauch: self,
      eigenverbrauchPct: Math.max(0, Math.min(100, eigenverbrauchPct))
    };
  }

  styles() {
    return super.styles() + `
      .energiestatistik-card { width: 100%; }
      .energiestatistik-card.rct-card { padding: 0; border: none; box-shadow: none; background: transparent; }
      .energiestatistik-card .quick-nav {
        display: flex;
        width: 100%;
        gap: 4px;
        background: #f1f5f9;
        border-radius: 10px;
        padding: 8px;
        margin-bottom: 12px;
        justify-content: center;
        flex-wrap: wrap;
      }
      .energiestatistik-card .quick-nav button {
        flex: 1 1 80px;
        border: none;
        border-radius: 6px;
        padding: 8px 16px;
        background: transparent;
        color: var(--text-muted);
        font-size: 13px;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.2s;
      }
      .energiestatistik-card .quick-nav button.active {
        background: var(--red);
        color: #fff;
      }
      .energiestatistik-card .calendar-controls {
        display: flex;
        gap: 8px;
        justify-content: center;
        margin: 16px 0;
        flex-wrap: wrap;
      }
      .energiestatistik-card .calendar-btn {
        width: 36px;
        height: 36px;
        border: 1px solid var(--border);
        border-radius: 8px;
        background: #fff;
        color: var(--text);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 14px;
        transition: all 0.2s;
      }
      .energiestatistik-card .calendar-btn:hover {
        border-color: var(--red);
        color: var(--red);
      }
      .energiestatistik-card .calendar-btn.active {
        background: var(--red);
        color: #fff;
      }
      .energiestatistik-card .calendar-date {
        padding: 8px 16px;
        background: #f8fafc;
        border: 1px solid var(--border);
        border-radius: 20px;
        font-size: 14px;
        color: var(--dark);
        min-width: 140px;
        text-align: center;
        margin: 0 8px;
      }
      .energiestatistik-card .chart-container {
        display: flex;
        width: 100%;
        justify-content: space-evenly;
        align-items: flex-start;
        gap: 16px;
        margin: 8px 0 0;
        flex-wrap: wrap;
      }
      .energiestatistik-card .chart {
        flex: 1 1 160px;
        min-width: 0;
        text-align: center;
      }
      .energiestatistik-card .chart-label {
        font-size: 13px;
        color: var(--text-muted);
        margin-bottom: 8px;
      }
      .energiestatistik-chart {
        width: min(80%, 150px);
        aspect-ratio: 1 / 1;
        height: auto;
        margin: 0 auto 12px;
        position: relative;
      }
      .energiestatistik-chart canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
      }
      .energiestatistik-card .chart-value {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        font-size: clamp(14px, 4.2vw, 21px);
        font-weight: 700;
        color: var(--red);
        white-space: nowrap;
      }
      .energiestatistik-card .pct {
        font-size: 13px;
        color: var(--text-muted);
        margin-top: 4px;
      }
      .energiestatistik-card .tip {
        position: absolute;
        pointer-events: none;
        background: rgba(255,255,255,.96);
        border: 1px solid #ccc;
        border-radius: 4px;
        padding: 6px 9px;
        font-size: 12px;
        line-height: 1.5;
        white-space: nowrap;
        box-shadow: 0 2px 6px rgba(0,0,0,.15);
        display: none;
        z-index: 10;
        background: var(--card-bg);
        color: var(--dark);
      }
    `;
  }

  render() {
    const data = this._data || { gen: 0, self: 0, feed: 0, grid: 0, autarkie: 0, eigenverbrauch: 0, eigenverbrauchPct: 0 };
    const eigenPct = Number(data.eigenverbrauchPct) || 0;

    this.shadowRoot.innerHTML = `<style>${this.styles()}</style>
    <ha-card class="rct-card energiestatistik-card">
      <div class="quick-nav">
        ${this._modes.map(m => `<button data-mode="${m.key}" class="${m.key === this._selectedMode ? 'active' : ''}">${m.label}</button>`).join('')}
      </div>
      <div class="chart-container">
        <div class="chart autarkie">
          <div class="chart-label">Autarkie</div>
          <div class="energiestatistik-chart">
            <canvas></canvas>
            <div class="chart-value">${Math.round(Number(data.autarkie) || 0)}%</div>
          </div>
          <div class="pct">Autarkie-Satz</div>
        </div>
        <div class="chart eigenverbrauch">
          <div class="chart-label">Eigenverbrauch</div>
          <div class="energiestatistik-chart">
            <canvas></canvas>
            <div class="chart-value">${Math.round(eigenPct)}%</div>
          </div>
          <div class="pct">Anteil der PV-Erzeugung</div>
        </div>
      </div>
    </ha-card>`;

    // Event listeners for quick navigation
    this.shadowRoot.querySelectorAll('.quick-nav button').forEach(el => {
      el.onclick = () => {
        if (this._selectedMode === el.dataset.mode) return;
        this._selectedMode = el.dataset.mode;
        this.load();
      };
    });

    // Draw gauges after render
    this.drawGauges(data);
  }

  drawGauges(data) {
    const autarkieCanvas = this.shadowRoot.querySelector('.chart.autarkie canvas');
    const eigenverbrauchCanvas = this.shadowRoot.querySelector('.chart.eigenverbrauch canvas');

    if (autarkieCanvas) this.drawGauge(autarkieCanvas, Number(data.autarkie) || 0, 100, '#2f6fe0', '%');
    if (eigenverbrauchCanvas) this.drawGauge(eigenverbrauchCanvas, Number(data.eigenverbrauchPct) || 0, 100, '#33b2c5', '%');
  }

  drawGauge(canvas, value, maxValue, color, unit) {
    const ctx = canvas.getContext('2d');
    const size = 120;
    const thickness = 12;
    const padding = 4;
    const radius = (size - thickness - padding * 2) / 2;
    const center = size / 2;
    
    // Set canvas size
    canvas.width = size;
    canvas.height = size;
    
    // Clear
    ctx.clearRect(0, 0, size, size);
    
    // Background circle
    ctx.beginPath();
    ctx.arc(center, center, radius, 0, 2 * Math.PI);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = thickness;
    ctx.stroke();
    
    // Progress arc
    const percentage = Math.min(value / maxValue, 1);
    const startAngle = -Math.PI / 2;
    const endAngle = startAngle + (2 * Math.PI * percentage);
    
    ctx.beginPath();
    ctx.arc(center, center, radius, startAngle, endAngle);
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

customElements.define('rct-energiestatistik-card', RctEnergiestatistikCard);

// ============================================================
// Global Modals (in main document, not shadow DOM)
// ============================================================
function createGlobalModals() {
  const modalHTML = `
    <div class="modal" id="uebersicht-modal" style="display:none;">
      <style>
        /* Modal Window */
        .modal {
          position: fixed;
          top: 50%; left: 50%;
          transform: translate(-50%, -50%);
          background: #fff;
          border: 2px solid var(--red);
          border-radius: 12px;
          padding: 24px;
          width: 90%;
          max-width: 480px;
          max-height: 70vh;
          overflow-y: auto;
          z-index: 1001;
          box-shadow: 0 8px 24px rgba(0,0,0,0.3);
          animation: modalIn 0.3s cubic-bezier(0.16,1,0.3,1);
        }
        @keyframes modalIn {
          from { opacity: 0; transform: translate(-50%, -40%) scale(0.9); }
          to { opacity: 1; transform: translate(-50%, -50%) scale(1); }
        }
        /* Modal Header */
        .modal-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-bottom: 16px;
          padding-bottom: 12px;
          border-bottom: 1px solid #e2e8f0;
        }
        .modal-title {
          font-size: 1.1rem;
          font-weight: 600;
          color: var(--red);
        }
        .modal-close {
          background: none;
          border: none;
          font-size: 1.5rem;
          font-weight: bold;
          color: #666;
          cursor: pointer;
          line-height: 1;
        }
        .modal-close:hover { color: var(--red); }
        /* Modal Body */
        .modal-body { line-height: 1.6; }
        .modal-body h3 { margin-top: 0; color: var(--red); }
        .modal-body ul { margin: 0 0 0 20px; }
        .modal-body li { margin-bottom: 8px; }
      </style>
      <div class="modal-content">
        <div class="modal-header">
          <span class="modal-title">Übersicht – Informationen</span>
          <button class="modal-close" onclick="closeModal('uebersicht-modal')">×</button>
        </div>
        <div class="modal-body">
          <h3>Funktion der Übersichtskarte</h3>
          <p>Die Übersichtskarte zeigt die aktuellen Leistungs- und Energiewerte der RCT Anlage in einer kompakten Übersicht.</p>
          <h4>Anzeigewerte:</h4>
          <ul>
            <li><strong>Erzeugt</strong>: Gesamt-Erzeugung der PV-Anlage</li>
            <li><strong>Eigenverbrauch</strong>: Eigenverbrauch der Anlage</li>
            <li><strong>Eingespeist</strong>: Überschüssiger Strom ins Netz</li>
            <li><strong>Bezug</strong>: Netzbezug aus dem Grid (aus InfluxDB rct_metrics)</li>
            <!-- PV Prognose nur im Modus "Heute" anzeigen -->
            <li><strong>PV Prognose</strong>: Tagesertrags-Prognose (nur bei Modus "Heute", falls verfügbar)</li>
            <li><strong>CO₂-Einsparung</strong>: Einsparung in Tonnen (× 344 g/kWh)</li>
          </ul>
          <h4>Darstellung:</h4>
          <ul>
            <li>Werte je nach Modus (Heute/Monat/Jahr/Insgesamt)</li>
            <li>Anzeige in kWh oder MWh je nach Größe</li>
            <li>Modus-Umschalter oben rechts</li>
          </ul>
          <h4>Datenbasis:</h4>
          <ul>
            <li>Alle Werte aus InfluxDB <code>rct_metrics</code></li>
            <li>Collector schreibt alle 5 Minuten die aktuellen Zählerstände</li>
            <li>Auswertung lokal in Europe/Berlin (DST-sicher)</li>
          </ul>
          <p>Stand: ${new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </div>
      </div>
    </div>

    <div class="modal" id="energiefluss-modal" style="display:none;">
      <style>
        /* Modal Window */
        .modal {
          position: fixed;
          top: 50%; left: 50%;
          transform: translate(-50%, -50%);
          background: #fff;
          border: 2px solid var(--red);
          border-radius: 12px;
          padding: 24px;
          width: 90%;
          max-width: 480px;
          max-height: 70vh;
          overflow-y: auto;
          z-index: 1001;
          box-shadow: 0 8px 24px rgba(0,0,0,0.3);
          animation: modalIn 0.3s cubic-bezier(0.16,1,0.3,1);
        }
        @keyframes modalIn {
          from { opacity: 0; transform: translate(-50%, -40%) scale(0.9); }
          to { opacity: 1; transform: translate(-50%, -50%) scale(1); }
        }
        /* Modal Header */
        .modal-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-bottom: 16px;
          padding-bottom: 12px;
          border-bottom: 1px solid #e2e8f0;
        }
        .modal-title {
          font-size: 1.1rem;
          font-weight: 600;
          color: var(--red);
        }
        .modal-close {
          background: none;
          border: none;
          font-size: 1.5rem;
          font-weight: bold;
          color: #666;
          cursor: pointer;
          line-height: 1;
        }
        .modal-close:hover { color: var(--red); }
        /* Modal Body */
        .modal-body { line-height: 1.6; }
        .modal-body h3 { margin-top: 0; color: var(--red); }
        .modal-body ul { margin: 0 0 0 20px; }
        .modal-body li { margin-bottom: 8px; }
      </style>
      <div class="modal-content">
        <div class="modal-header">
          <span class="modal-title">Energiefluss – Informationen</span>
          <button class="modal-close" onclick="closeModal('energiefluss-modal')">×</button>
        </div>
        <div class="modal-body">
          <h3>Funktion der Energiefluss-Anzeige</h3>
          <p>Die Energiefluss-Karte visualisiert die aktuellen Leistungsströme der RCT Anlage in Echtzeit.</p>
          <h4>Anzeigewerte (alle in kW):</h4>
          <ul>
            <li><strong>PV-Erzeugung</strong>: Aktuelle Leistung der Solarmodule</li>
            <li><strong>Hausverbrauch</strong>: Aktueller Gesamtverbrauch des Haushalts</li>
            <li><strong>Netzbezug / -einspeisung</strong>: Positiv = Bezug, Negativ = Einspeisung</li>
            <li><strong>Batterie</strong>: Positiv = Entladung, Negativ = Ladung</li>
            <li><strong>SOC</strong>: Ladezustand der Batterie in %</li>
          </ul>
          <h4>Darstellung:</h4>
          <ul>
            <li>Animierte Punkte zeigen aktive Fließrichtung</li>
            <li>Graue Linien = inaktive Pfade</li>
            <li>Farbiges Pille zeigt Status: Grün = aktiv/positiv, Orange = Netzbezug, Grau = Standby</li>
            <li>Zentral: "Free Power" Logo</li>
          </ul>
          <h4>Datenbasis:</h4>
          <ul>
            <li>Alle Werte aus InfluxDB <code>rct_metrics</code></li>
            <li>Collector schreibt alle 5 Minuten die aktuellen Zählerstände</li>
            <li>Leistungswerte in Watt, Umrechnung zu kW für Anzeige</li>
          </ul>
          <p>Stand: ${new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </div>
      </div>
    </div>

    <!-- Energiestatistik Modal (geöffnet über Balken-Icon im Energiefluss-Widget) -->
    <div class="modal" id="energiestatistik-modal" style="display:none;">
      <style>
        /* Modal Window */
        .modal {
          position: fixed;
          top: 50%; left: 50%;
          transform: translate(-50%, -50%);
          background: #fff;
          border: 2px solid var(--red);
          border-radius: 12px;
          padding: 24px;
          width: 90%;
          max-width: 520px;
          max-height: 70vh;
          overflow-y: auto;
          z-index: 1001;
          box-shadow: 0 8px 24px rgba(0,0,0,0.3);
          animation: modalIn 0.3s cubic-bezier(0.16,1,0.3,1);
        }
        @keyframes modalIn {
          from { opacity: 0; transform: translate(-50%, -40%) scale(0.9); }
          to { opacity: 1; transform: translate(-50%, -50%) scale(1); }
        }
        /* Modal Header */
        .modal-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-bottom: 16px;
          padding-bottom: 12px;
          border-bottom: 1px solid #e2e8f0;
        }
        .modal-title {
          font-size: 1.1rem;
          font-weight: 600;
          color: var(--red);
        }
        .modal-close {
          background: none;
          border: none;
          font-size: 1.5rem;
          font-weight: bold;
          color: #666;
          cursor: pointer;
          line-height: 1;
        }
        .modal-close:hover { color: var(--red); }
        /* Modal Body */
        .modal-body { line-height: 1.6; }
        #energiestatistik-modal .modal-body rct-energiestatistik-card {
          display: block;
        }
        #energiestatistik-modal {
          max-width: 560px;
          padding: 18px 22px 22px;
        }
        #energiestatistik-modal .modal-content {
          width: 100%;
        }
      </style>
      <div class="modal-content">
        <div class="modal-header">
          <span class="modal-title">Energiestatistik</span>
          <button class="modal-close" onclick="closeModal('energiestatistik-modal')">×</button>
        </div>
        <div class="modal-body">
          <rct-energiestatistik-card id="card-energiestatistik-modal"></rct-energiestatistik-card>
        </div>
      </div>
    </div>

    <!-- Settings Modal -->
    <div class="modal" id="settings-modal" style="display:none;">
      <style>
        /* Modal Window */
        .modal {
          position: fixed;
          top: 50%; left: 50%;
          transform: translate(-50%, -50%);
          background: #fff;
          border: 2px solid var(--red);
          border-radius: 12px;
          padding: 24px;
          width: 90%;
          max-width: 480px;
          max-height: 70vh;
          overflow-y: auto;
          z-index: 1001;
          box-shadow: 0 8px 24px rgba(0,0,0,0.3);
          animation: modalIn 0.3s cubic-bezier(0.16,1,0.3,1);
        }
        @keyframes modalIn {
          from { opacity: 0; transform: translate(-50%, -40%) scale(0.9); }
          to { opacity: 1; transform: translate(-50%, -50%) scale(1); }
        }
        /* Modal Header */
        .modal-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-bottom: 16px;
          padding-bottom: 12px;
          border-bottom: 1px solid #e2e8f0;
        }
        .modal-title {
          font-size: 1.1rem;
          font-weight: 600;
          color: var(--red);
        }
        .modal-close {
          background: none;
          border: none;
          font-size: 1.5rem;
          font-weight: bold;
          color: #666;
          cursor: pointer;
          line-height: 1;
        }
        .modal-close:hover { color: var(--red); }
        /* Modal Body */
        .modal-body { line-height: 1.6; }
        .modal-body h3 { margin-top: 0; color: var(--red); }
        .modal-body ul { margin: 0 0 0 20px; }
        .modal-body li { margin-bottom: 8px; }
        /* Settings Form */
        .settings-section { margin-bottom: 24px; }
        .settings-section h4 { color: var(--red); margin-bottom: 12px; font-size: 1rem; }
        .form-group { margin-bottom: 16px; }
        .form-group label { display: block; margin-bottom: 6px; font-weight: 500; color: #444; }
        .form-group input, .form-group select { width: 100%; padding: 10px 12px; border: 1px solid #ccc; border-radius: 8px; font-size: 14px; background: #fff; }
        .form-group input:focus, .form-group select:focus { outline: none; border-color: var(--red); box-shadow: 0 0 0 3px rgba(47, 111, 224, 0.15); }
        .form-row { display: flex; gap: 12px; }
        .form-row .form-group { flex: 1; }
        .btn-save { width: 100%; padding: 12px; background: var(--red); color: #fff; border: none; border-radius: 8px; font-size: 14px; font-weight: 600; cursor: pointer; transition: all 0.2s; }
        .btn-save:hover { background: var(--red-dark); }
      </style>
      <div class="modal-content">
        <div class="modal-header">
          <span class="modal-title">Einstellungen</span>
          <button class="modal-close" onclick="closeModal('settings-modal')">×</button>
        </div>
        <div class="modal-body">
          <h3>Solaranlage Einstellungen</h3>
          <p>Hier können Sie die Parameter Ihrer PV-Anlage für die Ertragsprognose konfigurieren.</p>
          
          <div class="settings-section">
            <h4>Anlagen-Parameter</h4>
            <div class="form-row">
              <div class="form-group">
                <label for="pv-peak-power">Nennleistung (kWp)</label>
                <input type="number" id="pv-peak-power" step="0.1" min="0.1" placeholder="z.B. 10.0">
              </div>
              <div class="form-group">
                <label for="pv-tilt">Neigungswinkel (°)</label>
                <input type="number" id="pv-tilt" min="0" max="90" step="1" placeholder="z.B. 35">
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label for="pv-azimuth">Ausrichtung (°)</label>
                <input type="number" id="pv-azimuth" min="-180" max="180" step="1" placeholder="0=Süd, -90=Ost, 90=West">
              </div>
              <div class="form-group">
                <label for="pv-efficiency">Wirkungsgrad (%)</label>
                <input type="number" id="pv-efficiency" min="5" max="25" step="1" placeholder="z.B. 18">
              </div>
            </div>
          </div>
          
          <div class="settings-section">
            <h4>Standort</h4>
            <div class="form-row">
              <div class="form-group">
                <label for="pv-latitude">Breitengrad</label>
                <input type="number" id="pv-latitude" step="0.0001" min="-90" max="90" placeholder="z.B. 51.1657">
              </div>
              <div class="form-group">
                <label for="pv-longitude">Längengrad</label>
                <input type="number" id="pv-longitude" step="0.0001" min="-180" max="180" placeholder="z.B. 10.4515">
              </div>
            </div>
          </div>
          
          <button class="btn-save" onclick="saveSettings()">Einstellungen speichern</button>
        </div>
      </div>
    </div>
  `;

  // Insert modals at end of body
  const div = document.createElement('div');
  div.innerHTML = modalHTML;
  document.body.appendChild(div);

}

// PV Settings management - DB via API, localStorage as fallback cache

// Normalize both snake_case (backend) and camelCase (localStorage) settings
function normalizePvSettings(raw = {}) {
  const num = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };
  return {
    peakPower: num(raw.peakPower ?? raw.peak_power, PV_SETTINGS_DEFAULTS.peakPower),
    tilt: num(raw.tilt, PV_SETTINGS_DEFAULTS.tilt),
    azimuth: num(raw.azimuth, PV_SETTINGS_DEFAULTS.azimuth),
    efficiency: num(raw.efficiency, PV_SETTINGS_DEFAULTS.efficiency),
    latitude: num(raw.latitude, PV_SETTINGS_DEFAULTS.latitude),
    longitude: num(raw.longitude, PV_SETTINGS_DEFAULTS.longitude)
  };
}

// Fetch PV settings from backend DB, fallback to localStorage, then defaults
async function getPvSettings() {
  try {
    const res = await fetch('/api/pv-settings');
    if (res.ok) {
      const data = await res.json();
      const s = normalizePvSettings(data.settings || {});
      try { localStorage.setItem('pv-settings', JSON.stringify(s)); } catch (_) {}
      return s;
    }
  } catch (e) {
    console.warn('Could not fetch PV settings from API:', e);
  }
  try {
    const raw = localStorage.getItem('pv-settings');
    if (raw) return normalizePvSettings(JSON.parse(raw));
  } catch (_) {}
  return normalizePvSettings(PV_SETTINGS_DEFAULTS);
}

// Backwards-compatible alias
async function fetchPvSettings() {
  return getPvSettings();
}

// Save PV settings to backend API (snake_case fields expected by the Pydantic model)
async function savePvSettings(settings) {
  try {
    const res = await fetch('/api/pv-settings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        peak_power: settings.peakPower,
        tilt: settings.tilt,
        azimuth: settings.azimuth,
        efficiency: settings.efficiency,
        latitude: settings.latitude,
        longitude: settings.longitude
      }),
    });
    if (res.ok) {
      const data = await res.json();
      return data.success || false;
    }
    return false;
  } catch (e) {
    console.warn('Could not save PV settings to API:', e);
    return false;
  }
}

// Save settings function
window.saveSettings = async function() {
  const settings = normalizePvSettings({
    peakPower: parseFloat(document.getElementById('pv-peak-power').value),
    tilt: parseFloat(document.getElementById('pv-tilt').value),
    azimuth: parseFloat(document.getElementById('pv-azimuth').value),
    efficiency: parseFloat(document.getElementById('pv-efficiency').value),
    latitude: parseFloat(document.getElementById('pv-latitude').value),
    longitude: parseFloat(document.getElementById('pv-longitude').value),
  });

  // Always keep localStorage in sync as fallback
  try { localStorage.setItem('pv-settings', JSON.stringify(settings)); } catch (_) {}

  // Save to backend database
  const saved = await savePvSettings(settings);
  if (saved) {
    alert('Einstellungen in Datenbank gespeichert! Die Prognose wird automatisch verwendet.');
  } else {
    alert('Speichern in DB fehlgeschlagen. Wurden lokal zwischengespeichert.');
  }
  closeModal('settings-modal');

  // Reload forecast data to pick up new settings
  window.location.reload();
};

// Load settings on startup - from backend API
async function loadSettingsFromApi() {
  const settings = await getPvSettings();
  const setValue = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.value = value ?? '';
  };
  setValue('pv-peak-power', settings.peakPower);
  setValue('pv-tilt', settings.tilt);
  setValue('pv-azimuth', settings.azimuth);
  setValue('pv-efficiency', settings.efficiency);
  setValue('pv-latitude', settings.latitude);
  setValue('pv-longitude', settings.longitude);
}

// Close modal on click outside
document.addEventListener('click', (e) => {
  if (e.target.classList.contains('modal')) {
    const modalId = e.target.id;
    if (modalId) closeModal(modalId);
  }
});

// Global modal functions
window.openModal = function(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.style.display = 'flex';
    document.body.classList.add('modal-open');
    // Karten in Modals erst beim Öffnen laden (statt unsichtbar zu pollen)
    const card = modal.querySelector('rct-energiestatistik-card');
    if (card && typeof card.load === 'function') card.load();
  }
};

window.closeModal = function(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.style.display = 'none';
    document.body.classList.remove('modal-open');
  }
};

// View switching
document.addEventListener('DOMContentLoaded', () => {
  // Create global modals
  createGlobalModals();
  
  // Load PV settings from backend API
  loadSettingsFromApi();
  
  // Logo click -> refresh settings from DB, then open settings modal
  document.getElementById('logo-settings').onclick = async () => {
    window.openModal('settings-modal');
    await loadSettingsFromApi();
  };

  const btnRefresh = document.getElementById('btn-refresh');
  const headerDate = document.getElementById('header-date');

  // Update date in header
  const today = new Date();
  headerDate.textContent = today.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  btnRefresh.onclick = () => {
    location.reload();
  };

  // Initial load
  console.log('Free Power initialized');
});
