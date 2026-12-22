"""
RCT Power Portal - FastAPI Backend (v2)
Basierend auf Hatz Power Portal for RCT (https://github.com/michael-hatz/hatz-power-portal-for-rct)

API-Endpunkte:
- GET /api/energy-flow          - Aktuelle Leistungswerte (PV, AC, Haus, Netz, Batterie, SOC)
- GET /api/overview             - Tages/Monat/Jahr/Gesamt-Energiewerte + CO2
- GET /api/day-chart            - Tagesverlauf (5-Minuten-Intervalle)
- GET /api/month-chart          - Monat/Jahr/Gesamt mit Vergleich
- GET /api/aggregations         - Aktuelle Aggregationen (alt, für Kompatibilität)
- GET /api/history/{field}      - Historische Daten für ein Feld (alt)
- POST /api/import/csv          - CSV Import
- GET /api/fields               - Verfügbare Felder
"""
import asyncio
import calendar
import json
import os
from datetime import datetime, timedelta, timezone
from typing import Optional, List, Dict, Any
from contextlib import asynccontextmanager
from zoneinfo import ZoneInfo

import pandas as pd
from fastapi import FastAPI, HTTPException, Query, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from influxdb_client import InfluxDBClient, Point, WritePrecision
from influxdb_client.client.write_api import SYNCHRONOUS
from pydantic import BaseModel

# ===== Konfiguration =====
INFLUX_URL = os.getenv("INFLUX_URL", "http://influxdb:8086")
INFLUX_TOKEN = os.getenv("INFLUX_TOKEN", "my-super-secret-token")
INFLUX_ORG = os.getenv("INFLUX_ORG", "rct_org")
INFLUX_BUCKET = os.getenv("INFLUX_BUCKET", "rct_data")

# Zeitzone des Anlagenstandorts (für Tagesgrenzen im Tagesverlauf)
LOCAL_TZ = ZoneInfo(os.getenv("LOCAL_TZ", "Europe/Berlin"))


def iso_utc(dt: datetime) -> str:
    """Formatiert einen datetime als UTC-ISO-String für Flux (lokale tz wird umgerechnet)."""
    if dt.tzinfo is not None:
        dt = dt.astimezone(timezone.utc)
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


# Forecast Cache Helper
def _parse_forecast_timestamp(ts_str: str) -> datetime:
    """Parst forecast.solar-Zeitstempel (lokale Anlagenzeit) als aware datetime."""
    dt = datetime.fromisoformat(str(ts_str).strip())
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=LOCAL_TZ)
    return dt


def _forecast_payload_has_date(payload: Dict[str, Any], date: str) -> bool:
    """Prüft, ob die gecachte forecast.solar-Antwort Daten für das Datum enthält."""
    whd = payload.get("watt_hours_day") or {}
    if date in whd:
        return True
    return any(str(ts).startswith(date) for ts in (payload.get("watts") or {}).keys())


def _build_forecast_day(watts: Dict[str, Any], date: str) -> List[Dict[str, Any]]:
    """
    Erzeugt ein 5-Minuten-Raster (UTC-Timestamps) für den lokalen Kalendertag.
    forecast.solar liefert stündliche Stützpunkte in lokaler Anlagenzeit; dazwischen
    wird linear interpoliert, außerhalb des Prognosefensters gilt 0 W.
    Werte sind bereits auf die übergebene kWp dimensioniert und werden in kW geliefert.
    """
    import bisect

    target = datetime.strptime(date, "%Y-%m-%d").replace(tzinfo=LOCAL_TZ)
    start_local = target.replace(hour=0, minute=0, second=0, microsecond=0)
    end_local = start_local + timedelta(days=1)
    start_utc = start_local.astimezone(timezone.utc)
    end_utc = end_local.astimezone(timezone.utc)

    points = []
    for ts_str, value in (watts or {}).items():
        try:
            dt_local = _parse_forecast_timestamp(str(ts_str))
            points.append((dt_local.astimezone(timezone.utc), float(value)))
        except (ValueError, TypeError):
            continue
    points.sort(key=lambda p: p[0])
    times = [p[0] for p in points]
    values = [p[1] for p in points]

    def power_at(t: datetime) -> float:
        if not points:
            return 0.0
        i = bisect.bisect_left(times, t)
        if i < len(times) and times[i] == t:
            return values[i]
        if i == 0 or i >= len(times):
            return 0.0
        t0, t1 = times[i - 1], times[i]
        span = (t1 - t0).total_seconds()
        if span <= 0:
            return values[i]
        frac = (t - t0).total_seconds() / span
        return values[i - 1] + (values[i] - values[i - 1]) * frac

    result = []
    current = start_utc
    while current < end_utc:
        pv_kw = power_at(current) / 1000.0
        result.append({
            "time": current.strftime("%Y-%m-%dT%H:%M:%S+00:00"),
            "pv_forecast": round(pv_kw, 4),
        })
        current += timedelta(minutes=5)
    return result


_forecast_cache_lock = asyncio.Lock()
_forecast_api_blocked_until: Optional[datetime] = None


async def _get_cached_forecast_impl(
    date: str,
    peak_power: float,
    tilt: float,
    azimuth: float,
    efficiency: float,
    lat: float = 51.1657,
    lon: float = 10.4515,
):
    """
    Holt die PV-Prognose von forecast.solar (öffentliche API) und cached die
    Rohdaten (watts + watt_hours_day) in InfluxDB. Der Cache wird nach 7 Minuten
    als veraltet betrachtet und automatisch aktualisiert.

    URL-Schema: /estimate/{lat}/{lon}/{tilt}/{azimuth}/{kwp}
    - kwp ist die installierte Nennleistung (peak_power), nicht der Wirkungsgrad.
    - watts enthält Zeitstempel in lokaler Anlagenzeit, watt_hours_day die
      Tageserträge in Wh pro Datum.
    """
    import urllib.error
    import urllib.request
    global _forecast_api_blocked_until

    cache_key = (
        f"v2_{round(peak_power, 3)}_{round(tilt, 1)}_{round(azimuth, 1)}"
        f"_{round(lat, 4)}_{round(lon, 4)}"
    )
    print(f"[Forecast Cache] Checking cache for key: {cache_key}, date: {date}")

    payload = None
    stale_payload = None
    try:
        query = f'''
from(bucket: "{INFLUX_BUCKET}")
  |> range(start: -7d)
  |> filter(fn: (r) => r._measurement == "forecast_cache")
  |> filter(fn: (r) => r.cache_key == "{cache_key}")
  |> filter(fn: (r) => r._field == "data_json")
  |> last()
'''
        df = query_dataframe(query)
        if not df.empty:
            cached = json.loads(df.iloc[-1]["_value"])
            stale_payload = cached
            fresh = False
            fetched_at_str = cached.get("fetched_at")
            if fetched_at_str:
                try:
                    fetched_at = datetime.fromisoformat(fetched_at_str)
                    if fetched_at.tzinfo is None:
                        fetched_at = fetched_at.replace(tzinfo=timezone.utc)
                    fresh = (datetime.now(timezone.utc) - fetched_at) < timedelta(minutes=7)
                except ValueError:
                    fresh = False
            if fresh and _forecast_payload_has_date(cached, date):
                print(f"[Forecast Cache] Cache HIT for {cache_key} ({date}, <7 min alt)")
                payload = cached
            else:
                print(f"[Forecast Cache] Cache STALE for {cache_key} ({date}), refreshing")
    except Exception as e:
        print(f"[Forecast Cache] Cache read error: {e}")

    if payload is None:
        now_utc = datetime.now(timezone.utc)
        if _forecast_api_blocked_until is not None and now_utc < _forecast_api_blocked_until:
            print(f"[Forecast Cache] API call blocked until {_forecast_api_blocked_until.isoformat()}, using cached data")
            if stale_payload and _forecast_payload_has_date(stale_payload, date):
                payload = stale_payload
            else:
                return {
                    "date": date,
                    "data": [],
                    "daily_total_kwh": 0.0,
                    "daily_total_wh": 0.0,
                }
        else:
            print(f"[Forecast Cache] Cache MISS for {cache_key}, calling forecast.solar API")
            try:
                url = (
                    "https://api.forecast.solar/estimate/"
                    f"{lat}/{lon}/{tilt}/{azimuth}/{peak_power}"
                )
                req = urllib.request.Request(url, headers={"User-Agent": "RCT-Power-Portal/2.0"})
                response = urllib.request.urlopen(req, timeout=15)
                fs_data = json.loads(response.read().decode())
                result_data = fs_data.get("result", {}) or {}
                if not result_data.get("watts"):
                    msg = fs_data.get("message", {}) or {}
                    raise RuntimeError(msg.get("text") or f"forecast.solar error code {msg.get('code')}")

                msg_info = (fs_data.get("message", {}) or {}).get("info", {}) or {}
                payload = {
                    "fetched_at": datetime.now(timezone.utc).isoformat(),
                    "timezone": msg_info.get("timezone", str(LOCAL_TZ)),
                    "watts": result_data.get("watts", {}) or {},
                    "watt_hours_day": result_data.get("watt_hours_day", {}) or {},
                }
                _forecast_api_blocked_until = None

                # In Cache speichern (InfluxDB)
                try:
                    total_wh = float(payload["watt_hours_day"].get(date, 0.0) or 0.0)
                    point = Point("forecast_cache") \
                        .tag("cache_key", cache_key) \
                        .field("data_json", json.dumps(payload)) \
                        .field("pv_forecast", total_wh) \
                        .time(datetime.now(timezone.utc), WritePrecision.NS)
                    write_api.write(bucket=INFLUX_BUCKET, record=point)
                    print(f"[Forecast Cache] Saved to cache: {cache_key}")
                except Exception as e:
                    print(f"[Forecast Cache] Write error: {e}")
            except urllib.error.HTTPError as e:
                retry_at = None
                try:
                    hdr = e.headers.get("x-ratelimit-retry-at") if e.headers else None
                    if hdr:
                        retry_at = datetime.fromisoformat(hdr)
                    else:
                        body_text = e.read().decode("utf-8", errors="replace")
                        err_json = json.loads(body_text)
                        ra = ((err_json.get("message") or {}).get("ratelimit") or {}).get("retry-at")
                        if ra:
                            retry_at = datetime.fromisoformat(ra)
                except Exception:
                    retry_at = None
                if retry_at is None:
                    retry_at = datetime.now(timezone.utc) + timedelta(seconds=60)
                elif retry_at.tzinfo is None:
                    retry_at = retry_at.replace(tzinfo=timezone.utc)
                else:
                    retry_at = retry_at.astimezone(timezone.utc)
                _forecast_api_blocked_until = retry_at
                print(f"[Forecast Cache] API HTTP {e.code} error, next retry at {retry_at.isoformat()}: {e}")
                if stale_payload and _forecast_payload_has_date(stale_payload, date):
                    print("[Forecast Cache] Using stale cache after API error")
                    payload = stale_payload
                else:
                    return {
                        "date": date,
                        "data": [],
                        "daily_total_kwh": 0.0,
                        "daily_total_wh": 0.0,
                    }
            except Exception as e:
                _forecast_api_blocked_until = datetime.now(timezone.utc) + timedelta(seconds=60)
                print(f"[Forecast Cache] API error: {e}")
                import traceback
                traceback.print_exc()
                if stale_payload and _forecast_payload_has_date(stale_payload, date):
                    print("[Forecast Cache] Using stale cache after API error")
                    payload = stale_payload
                else:
                    return {
                        "date": date,
                        "data": [],
                        "daily_total_kwh": 0.0,
                        "daily_total_wh": 0.0,
                    }

    if payload is None or not _forecast_payload_has_date(payload, date):
        print(f"[Forecast Cache] No forecast data for date {date}")
        return {
            "date": date,
            "data": [],
            "daily_total_kwh": 0.0,
            "daily_total_wh": 0.0,
        }

    data = _build_forecast_day(payload.get("watts", {}), date)
    total_wh = float((payload.get("watt_hours_day") or {}).get(date, 0.0) or 0.0)
    print(f"[Forecast Cache] Built {len(data)} points for {date}, daily_total={total_wh} Wh")
    return {
        "date": date,
        "data": data,
        "daily_total_kwh": round(total_wh / 1000.0, 3),
        "daily_total_wh": total_wh,
    }


async def get_cached_forecast(
    date: str,
    peak_power: float,
    tilt: float,
    azimuth: float,
    efficiency: float,
    lat: float = 51.1657,
    lon: float = 10.4515,
):
    """
    Serialisierte Fassung von _get_cached_forecast_impl: parallele Anfragen
    (z. B. Übersicht + Tagesverlauf) lösen nur einen einzigen API-Refresh aus.
    """
    async with _forecast_cache_lock:
        return await _get_cached_forecast_impl(
            date, peak_power, tilt, azimuth, efficiency, lat, lon
        )


# Globale Clients
influx_client = None
write_api = None
query_api = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global influx_client, write_api, query_api
    print("Starting up: Connecting to InfluxDB...")
    influx_client = InfluxDBClient(url=INFLUX_URL, token=INFLUX_TOKEN, org=INFLUX_ORG)
    write_api = influx_client.write_api(write_options=SYNCHRONOUS)
    query_api = influx_client.query_api()
    yield
    print("Shutting down...")
    if influx_client:
        influx_client.close()


app = FastAPI(title="RCT Power Portal API", version="2.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ===== Pydantic Models =====
class MetricPoint(BaseModel):
    time: datetime
    value: float


class EnergyFlow(BaseModel):
    pv: float = 0.0          # PV Erzeugung (W)
    ac: float = 0.0          # Inverter AC Power (W)
    house: float = 0.0       # Hausverbrauch (W)
    grid: float = 0.0        # Netz: +Bezug / -Einspeisung (W)
    battery: float = 0.0     # Batterie: +Entladen / -Laden (W)
    soc: float = 0.0         # SOC in %


class PvSettings(BaseModel):
    peak_power: float = 10.0    # Nennleistung kWp
    tilt: float = 35.0         # Neigungswinkel °
    azimuth: float = 0.0       # Ausrichtung ° (0=Süd)
    efficiency: float = 18.0   # Wirkungsgrad %
    latitude: float = 51.1657  # Breitengrad
    longitude: float = 10.4515 # Längengrad


class Overview(BaseModel):
    mode: str = "heute"      # heute, monat, jahr, gesamt
    gen: float = 0.0         # Erzeugung (kWh)
    self: float = 0.0        # Eigenverbrauch (kWh)
    feed: float = 0.0        # Einspeisung (kWh)
    grid: float = 0.0        # Netzbezug (kWh)
    co2: float = 0.0         # CO2 eingespart (t)


class PvSettingsResponse(BaseModel):
    success: bool
    message: str


class DayChartPoint(BaseModel):
    time: str                # ISO Timestamp
    pv: Optional[float] = None
    ac: Optional[float] = None
    house: Optional[float] = None
    grid: Optional[float] = None
    battery: Optional[float] = None
    soc: Optional[float] = None


class MonthChartPoint(BaseModel):
    label: str
    pv: Optional[float] = None
    feed: Optional[float] = None
    self: Optional[float] = None
    imp: Optional[float] = None
    # Vergleich
    pv_cmp: Optional[float] = None
    feed_cmp: Optional[float] = None


# ===== Hilfsfunktionen =====
def flux_query(bucket: str, measurement: str, start: str, stop: Optional[str] = None) -> str:
    q = f'from(bucket: "{bucket}") |> range(start: {start}'
    if stop:
        q += f', stop: {stop}'
    q += f') |> filter(fn: (r) => r._measurement == "{measurement}")'
    return q


def flux_field_filter(field: str) -> str:
    esc = field.replace("\\", "\\\\").replace('"', '\\"')
    return f' |> filter(fn: (r) => r._field == "{esc}")'


def query_dataframe(query: str) -> pd.DataFrame:
    try:
        result = query_api.query_data_frame(query)
        if isinstance(result, list):
            if not result:
                return pd.DataFrame()
            result = pd.concat(result, ignore_index=True)
        return result
    except Exception as e:
        print(f"Query error: {e}")
        return pd.DataFrame()


def get_latest_values(fields: List[str], window: str = "-5m") -> Dict[str, float]:
    """Holt die neuesten Werte für die angegebenen Felder."""
    query = flux_query(INFLUX_BUCKET, "rct_metrics", window)
    query += ' |> aggregateWindow(every: 10s, fn: last, column: "_value", createEmpty: false)'
    df = query_dataframe(query)
    if df.empty:
        return {f: 0.0 for f in fields}

    latest = {}
    for field in df["_field"].unique():
        field_df = df[df["_field"] == field].sort_values("_time")
        if not field_df.empty:
            latest[field] = float(field_df.iloc[-1]["_value"])

    result = {}
    for f in fields:
        result[f] = latest.get(f, 0.0)
    return result


def get_field_series(field: str, start: datetime, end: datetime, period: str = "5m", measurement: str = "rct_metrics") -> List[Dict[str, Any]]:
    """Holt Zeitreihendaten für ein Feld."""
    start_iso = iso_utc(start)
    end_iso = iso_utc(end)
    query = f'''
    from(bucket: "{INFLUX_BUCKET}")
      |> range(start: {start_iso}, stop: {end_iso})
      |> filter(fn: (r) => r._measurement == "{measurement}")
      |> filter(fn: (r) => r._field == "{field}")
      |> aggregateWindow(every: {period}, fn: mean, column: "_value", createEmpty: false)
    '''
    df = query_dataframe(query)
    if df.empty:
        return []

    result = []
    for _, row in df.iterrows():
        result.append({
            "time": row["_time"].isoformat() if hasattr(row["_time"], "isoformat") else str(row["_time"]),
            "value": float(row["_value"]) if pd.notna(row["_value"]) else None,
        })
    return result


def get_day_chart_series(field: str, start: datetime, end: datetime) -> List[Dict[str, Any]]:
    """Tagesverlauf: Importierte 5-Minuten-Werte bevorzugen, sonst Live-Daten."""
    live = {
        i["time"]: i["value"]
        for i in get_field_series(field, start, end, "5m", "rct_metrics")
        if i["value"] is not None
    }
    imported = {
        i["time"]: i["value"]
        for i in get_field_series(field, start, end, "5m", "rct_day_import")
        if i["value"] is not None
    }
    live.update(imported)
    return [{"time": t, "value": live[t]} for t in sorted(live)]


def get_field_stats(field: str, start: datetime, end: datetime, period: str = "month") -> List[Dict[str, Any]]:
    """Holt Statistik-Daten (change) für ein Feld für Balkendiagramme."""
    start_iso = iso_utc(start)
    end_iso = iso_utc(end)
    query = f'''
    from(bucket: "{INFLUX_BUCKET}")
      |> range(start: {start_iso}, stop: {end_iso})
      |> filter(fn: (r) => r._measurement == "rct_metrics")
      |> filter(fn: (r) => r._field == "{field}")
      |> aggregateWindow(every: {period}, fn: difference, column: "_value", createEmpty: false)
    '''
    df = query_dataframe(query)
    if df.empty:
        return []

    result = []
    for _, row in df.iterrows():
        result.append({
            "time": row["_time"].isoformat() if hasattr(row["_time"], "isoformat") else str(row["_time"]),
            "value": float(row["_value"]) if pd.notna(row["_value"]) else None,
        })
    return result


def _clamp_range_end(end: datetime) -> datetime:
    """Begrenzt das Zeitraum-Ende auf 'jetzt', damit keine Zukunftsdaten einfließen."""
    now = datetime.now(timezone.utc)
    return now if end > now else end


def _parse_time_value_series(df: pd.DataFrame) -> List[Dict[str, Any]]:
    """Wandelt eine InfluxDB-DataFrame mit _time/_value vektorisiert in eine Liste um."""
    if df.empty:
        return []
    times = pd.to_datetime(df["_time"], utc=True)
    values = pd.to_numeric(df["_value"], errors="coerce")
    mask = values.notna()
    out = []
    for t, v in zip(times[mask], values[mask]):
        dt = t.to_pydatetime()
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        out.append({"time": dt.astimezone(timezone.utc), "value": float(v)})
    out.sort(key=lambda x: x["time"])
    return out


def get_field_peak(field: str, start: datetime, end: datetime, negative: bool = False) -> float:
    """Holt den Extremwert eines Zählers im Zeitraum (negativ: Minimum, sonst Maximum).

    Die Periodenzähler des Wechselrichters werden nicht exakt um Mitternacht
    zurückgesetzt und liefern kurzzeitig 0. Der Extremwert im Zeitraum ist
    daher die tatsächliche Periodensumme. Zukünftige Zeitstempel werden
    ignoriert (stop = jetzt).
    """
    end = _clamp_range_end(end)
    if start >= end:
        return 0.0
    agg = "min" if negative else "max"
    query = f'''
    from(bucket: "{INFLUX_BUCKET}")
      |> range(start: {iso_utc(start)}, stop: {iso_utc(end)})
      |> filter(fn: (r) => r._measurement == "rct_metrics")
      |> filter(fn: (r) => r._field == "{field}")
      |> {agg}(column: "_value")
    '''
    df = query_dataframe(query)
    if df.empty or "_value" not in df.columns:
        return 0.0
    values = pd.to_numeric(df["_value"], errors="coerce").dropna()
    if values.empty:
        return 0.0
    return float(values.iloc[-1])


def get_raw_series(field: str, start: datetime, end: datetime) -> List[Dict[str, Any]]:
    """Holt Rohdaten (Zeitstempel, Wert) eines Feldes im Zeitraum, aufsteigend sortiert."""
    end = _clamp_range_end(end)
    if start >= end:
        return []
    query = f'''
    from(bucket: "{INFLUX_BUCKET}")
      |> range(start: {iso_utc(start)}, stop: {iso_utc(end)})
      |> filter(fn: (r) => r._measurement == "rct_metrics")
      |> filter(fn: (r) => r._field == "{field}")
      |> keep(columns: ["_time", "_value"])
    '''
    return _parse_time_value_series(query_dataframe(query))


def get_peak_series(field: str, start: datetime, end: datetime, negative: bool = False) -> List[Dict[str, Any]]:
    """Liefert stündliche Extremwerte eines Zählers (serverseitig aggregiert).

    Für die Peak-Auswertung pro lokaler Periode genügen Stunden-Maxima bzw.
    -Minima: UTC-Stundengrenzen entsprechen vollen lokalen Stunden, daher
    bleibt jeder Wert seiner lokalen Periode zugeordnet. Statt aller Rohwerte
    werden so nur noch ~24 Punkte pro Tag übertragen.
    """
    end = _clamp_range_end(end)
    if start >= end:
        return []
    agg = "min" if negative else "max"
    query = f'''
    from(bucket: "{INFLUX_BUCKET}")
      |> range(start: {iso_utc(start)}, stop: {iso_utc(end)})
      |> filter(fn: (r) => r._measurement == "rct_metrics")
      |> filter(fn: (r) => r._field == "{field}")
      |> aggregateWindow(every: 1h, fn: {agg}, column: "_value", createEmpty: false, timeSrc: "_start")
      |> keep(columns: ["_time", "_value"])
    '''
    return _parse_time_value_series(query_dataframe(query))


def bucket_peak_local(series: List[Dict[str, Any]], keyfunc) -> Dict[Any, float]:
    """Betragsgrößter Wert je lokaler Periode; keyfunc erhält den lokalen datetime.

    Die RCT-Energiezähler werden nicht exakt um Mitternacht, sondern nach der
    internen Wechselrichter-Uhr zurückgesetzt (beobachtet: einige Minuten vor
    bzw. nach 00:00 Ortszeit). Der Reset-Wert 0 darf deshalb nicht als
    Periodensumme verwendet werden. Der betragsgrößte Wert eines Tages/eines
    Monats/eines Jahres entspricht dem tatsächlichen Zählerendstand.
    """
    out: Dict[Any, float] = {}
    for item in series:
        key = keyfunc(item["time"].astimezone(LOCAL_TZ))
        value = item["value"]
        if key not in out or abs(value) > abs(out[key]):
            out[key] = value
    return out


# ===== API Endpoints =====

@app.get("/health")
async def health():
    return {"status": "ok", "timestamp": datetime.now(timezone.utc).isoformat()}


@app.get("/api/energy-flow", response_model=EnergyFlow)
async def get_energy_flow():
    """
    Aktuelle Leistungswerte für das Energiefluss-Dashboard.
    Schlüssel basierend auf Hatz Power Portal DEF:
    - pv: Summe beider PV-Generatoren (W)
    - ac: Inverter AC Power (W)
    - house: Hausverbrauch / Consumer Power (W)
    - grid: Netz: >0 = Bezug, <0 = Einspeisung (W)
    - battery: >0 = Entladen, <0 = Laden (W)
    - soc: SOC in %
    """
    fields = [
        "dc_conv.dc_conv_struct[0].p_dc",
        "dc_conv.dc_conv_struct[1].p_dc",
        "g_sync.p_ac_sum",
        "g_sync.p_ac_load_sum_lp",
        "g_sync.p_ac_grid_sum_lp",
        "g_sync.p_acc_lp",
        "battery.soc",
    ]
    latest = get_latest_values(fields, "-5m")

    raw_pv = [latest.get(f, 0.0) for f in [
        "dc_conv.dc_conv_struct[0].p_dc",
        "dc_conv.dc_conv_struct[1].p_dc",
    ] if latest.get(f, 0.0) > 0]
    pv = sum(raw_pv) if raw_pv else 0.0

    ac = latest.get("g_sync.p_ac_sum", 0.0)
    house = latest.get("g_sync.p_ac_load_sum_lp", 0.0)
    grid = latest.get("g_sync.p_ac_grid_sum_lp", 0.0)  # >0 = Bezug, <0 = Einspeisung
    battery = latest.get("g_sync.p_acc_lp", 0.0)       # >0 = Entladen, <0 = Laden

    soc_raw = latest.get("battery.soc", 0.0)
    if 0.0 <= soc_raw <= 1.0:
        soc = soc_raw * 100.0
    else:
        soc = soc_raw

    return EnergyFlow(
        pv=round(pv, 1),
        ac=round(ac, 1),
        house=round(max(0, house), 1),
        grid=round(grid, 1),
        battery=round(battery, 1),
        soc=round(soc, 1),
    )


@app.get("/api/overview", response_model=Overview)
async def get_overview(mode: str = Query("heute", description="heute, monat, jahr, gesamt")):
    """
    Übersicht: Erzeugung, Eigenverbrauch, Einspeisung für Heute/Monat/Jahr/Gesamt + CO2.
    Pro Periode wird der Extremwert des Periodenzählers gelesen (robust gegen
    Zähler-Resets kurz vor/nach Mitternacht und zukünftige fehlerhafte Punkte).
    """
    now_local = datetime.now(LOCAL_TZ)
    end = datetime.now(timezone.utc)

    # Feld-Mapping basierend auf Periode (Periodenbeginn in lokaler Zeit)
    if mode == "heute":
        pv_fields = ["energy.e_dc_day[0]", "energy.e_dc_day[1]"]
        feed_field = "energy.e_grid_feed_day"
        grid_load_field = "energy.e_grid_load_day"
        start = now_local.replace(hour=0, minute=0, second=0, microsecond=0)
    elif mode == "monat":
        pv_fields = ["energy.e_dc_month[0]", "energy.e_dc_month[1]"]
        feed_field = "energy.e_grid_feed_month"
        grid_load_field = "energy.e_grid_load_month"
        start = now_local.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    elif mode == "jahr":
        pv_fields = ["energy.e_dc_year[0]", "energy.e_dc_year[1]"]
        feed_field = "energy.e_grid_feed_year"
        grid_load_field = "energy.e_grid_load_year"
        start = now_local.replace(month=1, day=1, hour=0, minute=0, second=0, microsecond=0)
    else:  # gesamt
        pv_fields = ["energy.e_dc_total[0]", "energy.e_dc_total[1]"]
        feed_field = "energy.e_grid_feed_total"
        grid_load_field = "energy.e_grid_load_total"
        start = datetime(2000, 1, 1, tzinfo=timezone.utc)

    # Erzeugung (Summe beider Generatoren) - Periodenhöchststand lesen
    gen = 0.0
    for f in pv_fields:
        gen += get_field_peak(f, start, end)
    gen = gen / 1000.0  # Wh -> kWh

    # Einspeisung (negativer Zähler) - betragsmäßig größten Wert lesen
    feed = abs(get_field_peak(feed_field, start, end, negative=True))
    feed = feed / 1000.0  # Wh -> kWh

    # Eigenverbrauch = Erzeugung - Einspeisung
    self_cons = max(0, gen - feed)

    # Netzbezug (aus dem Zählerstand des Wechselrichters)
    grid_load = get_field_peak(grid_load_field, start, end)
    grid_load = grid_load / 1000.0  # Wh -> kWh

    # CO2-Ersparnis (344 g/kWh Strommix Deutschland)
    co2_factor = 344
    co2 = (gen * co2_factor) / 1e6  # t

    return Overview(
        mode=mode,
        gen=round(gen, 2),
        self=round(self_cons, 2),
        feed=round(feed, 2),
        grid=round(grid_load, 2),
        co2=round(co2, 2),
    )


@app.get("/api/day-chart")
async def get_day_chart(date: Optional[str] = Query(None, description="YYYY-MM-DD")):
    """
    Tagesverlauf: Leistungsverlauf eines Tages mit PV, AC, Verbrauch, Netz, Batterie, SOC.
    Daten im 5-Minuten-Takt.
    """
    if date:
        target = datetime.strptime(date, "%Y-%m-%d").replace(tzinfo=LOCAL_TZ)
    else:
        target = datetime.now(LOCAL_TZ)

    # Tagesgrenzen in lokaler Zeit (00:00 – 24:00 Ortszeit)
    start = target.replace(hour=0, minute=0, second=0, microsecond=0)
    end = start + timedelta(days=1)

    fields = {
        "pv": "dc_conv.dc_conv_struct[0].p_dc",
        "pv2": "dc_conv.dc_conv_struct[1].p_dc",
        "ac": "g_sync.p_ac_sum",
        "house": "g_sync.p_ac_load_sum_lp",
        "grid": "g_sync.p_ac_grid_sum_lp",
        "battery": "g_sync.p_acc_lp",
        "soc": "battery.soc",
    }

    # PV: Beide Generatoren zusammenfassen
    pv_data = {}
    for key, field in [("pv", "dc_conv.dc_conv_struct[0].p_dc"), ("pv2", "dc_conv.dc_conv_struct[1].p_dc")]:
        series = get_day_chart_series(field, start, end)
        for item in series:
            t = item["time"]
            v = item["value"] or 0.0
            pv_data[t] = pv_data.get(t, 0.0) + v

    series_map = {
        "pv": pv_data,
        "ac": {i["time"]: i["value"] or 0.0 for i in get_day_chart_series(fields["ac"], start, end)},
        "house": {i["time"]: i["value"] or 0.0 for i in get_day_chart_series(fields["house"], start, end)},
        "grid": {i["time"]: i["value"] or 0.0 for i in get_day_chart_series(fields["grid"], start, end)},
        "battery": {i["time"]: i["value"] or 0.0 for i in get_day_chart_series(fields["battery"], start, end)},
        "soc": {i["time"]: (i["value"] or 0.0) * 100 for i in get_day_chart_series(fields["soc"], start, end)},
    }

    # Alle Zeitstempel sammeln und sortieren
    all_times = sorted(set().union(*[set(d.keys()) for d in series_map.values()]))

    result = []
    for t in all_times:
        point = {"time": t}
        for key in ["pv", "ac", "house", "grid", "battery", "soc"]:
            point[key] = round(series_map[key].get(t, 0.0), 2)
        result.append(point)

    return {"date": start.strftime("%Y-%m-%d"), "data": result}


@app.get("/api/forecast")
async def get_forecast(
    date: str = Query(..., description="YYYY-MM-DD"),
    peak_power: Optional[float] = Query(None, description="Nennleistung in kWp"),
    tilt: Optional[float] = Query(None, description="Neigungswinkel in Grad"),
    azimuth: Optional[float] = Query(None, description="Ausrichtung in Grad (0=Süd)"),
    efficiency: Optional[float] = Query(None, description="Wirkungsgrad in Prozent (nur Info)"),
    lat: Optional[float] = Query(None, description="Breitengrad"),
    lon: Optional[float] = Query(None, description="Längengrad"),
):
    """
    PV-Ertragsprognose für einen Tag basierend auf forecast.solar API (öffentlich).
    Nutzt InfluxDB-Cache (TTL 7 Minuten) und aktualisiert bei älteren Einträgen automatisch.
    Fehlende Parameter werden aus den in der DB gespeicherten PV-Einstellungen geladen.
    Liefert Zeitreihen im UTC-Format passend zu day-chart (5-Minuten-Raster)
    sowie daily_total_kwh aus watt_hours_day der API-Antwort.
    """
    if None in (peak_power, tilt, azimuth, efficiency, lat, lon):
        try:
            stored = (await get_pv_settings()).get("settings", {}) or {}
        except Exception:
            stored = {}
        if peak_power is None:
            peak_power = float(stored.get("peak_power", 10.0))
        if tilt is None:
            tilt = float(stored.get("tilt", 35.0))
        if azimuth is None:
            azimuth = float(stored.get("azimuth", 0.0))
        if efficiency is None:
            efficiency = float(stored.get("efficiency", 18.0))
        if lat is None:
            lat = float(stored.get("latitude", 51.1657))
        if lon is None:
            lon = float(stored.get("longitude", 10.4515))

    # Nutze die Caching-Funktion
    return await get_cached_forecast(date, peak_power, tilt, azimuth, efficiency, lat, lon)





@app.get("/api/month-chart")
async def get_month_chart(

    time_range: str = Query("monat", description="monat, jahr, gesamt", alias="range"),
    compare: str = Query("aus", description="aus, vorperiode, vorjahr"),
    ref: Optional[str] = Query(None, description="Referenzdatum YYYY-MM-DD (Ortszeit)"),
):
    """
    Monat/Jahr/Gesamt Balkendiagramm mit optionaler Vergleichsperiode.
    Datenquelle: Energiezähler des Wechselrichters (Wh, Periodenzähler starten bei 0):
      - monat:  energy.e_dc_day[0/1],   energy.e_grid_feed_day,   energy.e_grid_load_day
      - jahr:   energy.e_dc_month[0/1], energy.e_grid_feed_month, energy.e_grid_load_month
      - gesamt: energy.e_dc_year[0/1],  energy.e_grid_feed_year,  energy.e_grid_load_year
    Pro lokaler Periode (Tag/Monat/Jahr) wird der betragsgrößte Zählerstand
    verwendet. Das ist robust gegen den Wechselrichter-Reset, der nicht exakt
    um Mitternacht erfolgt und sonst einen 0-Wert als Periodensumme liefern kann.
    """
    now_local = datetime.now(LOCAL_TZ)
    ref_dt = now_local
    if ref:
        try:
            ref_dt = datetime.strptime(ref, "%Y-%m-%d").replace(tzinfo=LOCAL_TZ)
        except ValueError:
            ref_dt = now_local

    if time_range == "monat":
        start = ref_dt.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        if start.month == 12:
            end = start.replace(year=start.year + 1, month=1)
        else:
            end = start.replace(month=start.month + 1)
        n_days = calendar.monthrange(start.year, start.month)[1]
        pv_fields = ["energy.e_dc_day[0]", "energy.e_dc_day[1]"]
        feed_field = "energy.e_grid_feed_day"
        imp_field = "energy.e_grid_load_day"
        keyfunc = lambda t: (t.year, t.month, t.day)
        slots = [
            ((start.year, start.month, d), f"{d:02d}.{start.month:02d}.{start.year}")
            for d in range(1, n_days + 1)
        ]
    elif time_range == "jahr":
        start = ref_dt.replace(month=1, day=1, hour=0, minute=0, second=0, microsecond=0)
        end = start.replace(year=start.year + 1)
        pv_fields = ["energy.e_dc_month[0]", "energy.e_dc_month[1]"]
        feed_field = "energy.e_grid_feed_month"
        imp_field = "energy.e_grid_load_month"
        keyfunc = lambda t: (t.year, t.month)
        monate = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun",
                  "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"]
        slots = [((start.year, m), monate[m - 1]) for m in range(1, 13)]
    else:  # gesamt: 10-Jahres-Fenster ab 2023 (bzw. ab ref-Jahr)
        start_year = max(2023, ref_dt.year) if ref else 2023
        start = datetime(start_year, 1, 1, tzinfo=LOCAL_TZ)
        end = datetime(start_year + 10, 1, 1, tzinfo=LOCAL_TZ)
        pv_fields = ["energy.e_dc_year[0]", "energy.e_dc_year[1]"]
        feed_field = "energy.e_grid_feed_year"
        imp_field = "energy.e_grid_load_year"
        keyfunc = lambda t: t.year
        slots = [(y, str(y)) for y in range(start_year, start_year + 10)]

    def collect(period_start: datetime, period_end: datetime, slot_defs) -> List[Dict[str, Any]]:
        # Betragsgrößten Zählerstand je lokaler Periode holen (robust gegen
        # UTC/lokale Tagesgrenzen und den nicht-mitternächtlichen Zähler-Reset).
        # Serverseitig auf Stunden-Extrema reduziert, um weniger Daten zu laden.
        pv_maps = [bucket_peak_local(get_peak_series(f, period_start, period_end), keyfunc) for f in pv_fields]
        feed_map = bucket_peak_local(get_peak_series(feed_field, period_start, period_end, negative=True), keyfunc)
        imp_map = bucket_peak_local(get_peak_series(imp_field, period_start, period_end), keyfunc)
        rows = []
        for key, label in slot_defs:
            pv_vals = [m[key] for m in pv_maps if key in m]
            pv = (sum(pv_vals) / 1000.0) if pv_vals else None  # Wh -> kWh
            feed = abs(feed_map[key]) / 1000.0 if key in feed_map else None  # Einspeisung negativ -> Betrag
            imp = imp_map[key] / 1000.0 if key in imp_map else None
            self_consumption = max(0.0, pv - (feed or 0.0)) if pv is not None else None
            if self_consumption is not None or imp is not None:
                cons = round(max(0.0, self_consumption or 0.0) + max(0.0, imp or 0.0), 2)
            else:
                cons = None
            rows.append({
                "label": label,
                "pv": round(pv, 2) if pv is not None else None,
                "feed": round(feed, 2) if feed is not None else None,
                "self": round(self_consumption, 2) if self_consumption is not None else None,
                "imp": round(imp, 2) if imp is not None else None,
                "cons": cons,
            })
        return rows

    result = collect(start, end, slots)

    # Vergleichsperiode
    if compare != "aus" and time_range != "gesamt":
        try:
            if time_range == "monat":
                if compare == "vorjahr":
                    cmp_ref = start.replace(year=start.year - 1)
                else:  # vorperiode = Vormonat
                    cmp_ref = (start - timedelta(days=1)).replace(day=1)
                n_cmp = calendar.monthrange(cmp_ref.year, cmp_ref.month)[1]
                if cmp_ref.month == 12:
                    cmp_end = cmp_ref.replace(year=cmp_ref.year + 1, month=1)
                else:
                    cmp_end = cmp_ref.replace(month=cmp_ref.month + 1)
                cmp_slots = [
                    ((cmp_ref.year, cmp_ref.month, d), f"{d:02d}.{cmp_ref.month:02d}.{cmp_ref.year}")
                    for d in range(1, n_cmp + 1)
                ]
            else:  # jahr -> Vorjahr
                cmp_ref = start.replace(year=start.year - 1)
                cmp_end = cmp_ref.replace(year=cmp_ref.year + 1)
                cmp_slots = [((cmp_ref.year, m), str(m)) for m in range(1, 13)]
            cmp_rows = collect(cmp_ref, cmp_end, cmp_slots)
            for i, row in enumerate(result):
                if i < len(cmp_rows):
                    row["pv_cmp"] = cmp_rows[i]["pv"]
                    row["feed_cmp"] = cmp_rows[i]["feed"]
                    row["cons_cmp"] = cmp_rows[i]["cons"]
        except ValueError:
            pass

    return {"range": time_range, "compare": compare, "ref": start.isoformat(), "data": result}


# ===== Alte Endpunkte (für Kompatibilität) =====

@app.get("/api/aggregations")
async def get_aggregations():
    """Aktuelle Aggregationen (altes Format, für Kompatibilität)."""
    flow = await get_energy_flow()
    overview = await get_overview("heute")
    return [
        {
            "field": "g_sync.p_ac_sum",
            "unit": "W",
            "current": flow.ac,
            "today": {"sum": overview.gen},
            "yesterday": {"sum": 0.0},
            "this_month": {"sum": 0.0},
            "last_month": {"sum": 0.0},
        },
        {
            "field": "battery.soc",
            "unit": "%",
            "current": flow.soc,
            "today": {"sum": 0.0},
            "yesterday": {"sum": 0.0},
            "this_month": {"sum": 0.0},
            "last_month": {"sum": 0.0},
        },
    ]


@app.get("/api/history/{field}")
async def get_history(
    field: str,
    range: str = Query("-1d", description="Flux range z.B. -1d, -7d, -30d"),
    aggregate: Optional[str] = Query(None, description="Aggregation: 1m, 5m, 1h, 1d")
):
    """Historische Daten für ein Feld, optional aggregiert."""
    query = flux_query(INFLUX_BUCKET, "rct_metrics", range)
    query += flux_field_filter(field)

    if aggregate:
        query += f' |> aggregateWindow(every: {aggregate}, fn: mean, createEmpty: false)'

    df = query_dataframe(query)
    if df.empty:
        return {"field": field, "unit": "", "data": []}

    result = []
    for _, row in df.iterrows():
        result.append({
            "time": row["_time"].isoformat() if hasattr(row["_time"], "isoformat") else str(row["_time"]),
            "value": float(row["_value"]) if pd.notna(row["_value"]) else None,
        })

    unit = ""
    if field == "battery.soc":
        unit = "%"
    elif "p_dc" in field or "p_ac" in field:
        unit = "W"
    elif "energy" in field:
        unit = "Wh"

    return {"field": field, "unit": unit, "data": result}


# ===== PV Settings =====

@app.get("/api/pv-settings")
async def get_pv_settings():
    """Holt die PV-Anlage Einstellungen aus der InfluxDB Cache."""
    try:
        cache_key = "pv_settings"
        query = f'''
        from(bucket: "{INFLUX_BUCKET}")
          |> range(start: -30d)
          |> filter(fn: (r) => r._measurement == "pv_settings_cache")
          |> filter(fn: (r) => r.cache_key == "{cache_key}")
          |> filter(fn: (r) => r._field == "settings_json")
          |> last()
        '''
        df = query_dataframe(query)
        
        if not df.empty:
            import json
            if "_time" in df.columns:
                df = df.sort_values("_time")
            cached_json = None
            for raw_value in reversed(df["_value"].tolist()):
                try:
                    parsed = json.loads(raw_value)
                    if isinstance(parsed, dict):
                        cached_json = parsed
                        break
                except (TypeError, ValueError):
                    continue
            if cached_json is not None:
                return {"settings": cached_json}
        
        # Default settings if nothing in cache
        return {"settings": {
            "peak_power": 10.0,
            "tilt": 35.0,
            "azimuth": 0.0,
            "efficiency": 18.0,
            "latitude": 51.1657,
            "longitude": 10.4515
        }}
    except Exception as e:
        import traceback
        traceback.print_exc()
        return {"settings": {
            "peak_power": 10.0,
            "tilt": 35.0,
            "azimuth": 0.0,
            "efficiency": 18.0,
            "latitude": 51.1657,
            "longitude": 10.4515
        }}


@app.post("/api/pv-settings")
async def save_pv_settings(settings: PvSettings):
    """Speichert die PV-Anlage Einstellungen in der InfluxDB."""
    import json
    from datetime import datetime, timezone
    
    cache_key = "pv_settings"
    data_json = json.dumps(settings.model_dump())
    
    try:
        point = Point("pv_settings_cache") \
            .tag("cache_key", cache_key) \
            .field("settings_json", data_json) \
            .time(datetime.now(timezone.utc), WritePrecision.NS)
        write_api.write(bucket=INFLUX_BUCKET, record=point)
        return {"success": True, "message": "Einstellungen in DB gespeichert"}
    except Exception as e:
        import traceback
        traceback.print_exc()
        return {"success": False, "message": f"Fehler: {str(e)}"}


# ===== CSV Import (unverändert, funktioniert bereits) =====

@app.post("/api/import/csv")
async def import_csv(
    file: UploadFile = File(...),
    timestamp_column: str = Form("Zeitpunkt"),
    measurement: str = Form("rct_metrics")
):
    """
    Importiert historische RCT-Daten aus CSV.
    Mapping basierend auf RCT Power Standard-Export:
    - Zeitpunkt → _time
    - PV Erzeugung A [W] → dc_conv.dc_conv_struct[0].p_dc
    - PV Erzeugung B [W] → dc_conv.dc_conv_struct[1].p_dc
    - Batterie [W] → g_sync.p_acc_lp (negativ = Laden, positiv = Entladen)
    - Verbrauch [W] → g_sync.p_ac_load_sum_lp (Hausverbrauch)
    - Netzeinspeisung [W] → g_sync.p_ac_grid_sum_lp (als NEGATIVER Wert gespeichert)
    - Netzbezug [W] → g_sync.p_ac_grid_sum_lp (als POSITIVER Wert gespeichert)
    - SoC [%] → battery.soc (Prozent durch 100 → 0-1 Bruch)
    """
    if not file.filename.endswith(".csv"):
        raise HTTPException(400, "Nur CSV-Dateien erlaubt")

    try:
        df = pd.read_csv(file.file, sep=None, engine='python')
    except Exception as e:
        raise HTTPException(400, f"CSV-Parsing fehlgeschlagen: {e}")

    # BOM entfernen falls vorhanden
    df.columns = [c.lstrip('\ufeff').strip() for c in df.columns]

    COLUMN_MAP = {
        "Zeitpunkt": "timestamp",
        "PV Erzeugung A [W]": "dc_conv.dc_conv_struct[0].p_dc",
        "PV Erzeugung B [W]": "dc_conv.dc_conv_struct[1].p_dc",
        "Batterie [W]": "g_sync.p_acc_lp",
        "Verbrauch [W]": "g_sync.p_ac_load_sum_lp",
        "Netzeinspeisung [W]": "grid_feed_raw",
        "Netzbezug [W]": "grid_import_raw",
        "SoC [%]": "battery.soc",
        "SoC": "battery.soc",
        "timestamp": "timestamp",
        "pv_a": "dc_conv.dc_conv_struct[0].p_dc",
        "pv_b": "dc_conv.dc_conv_struct[1].p_dc",
        "battery_power": "g_sync.p_acc_lp",
        "load": "g_sync.p_ac_load_sum_lp",
        "grid_feed": "g_sync.p_ac_grid_sum_lp",
        "grid_import": "g_sync.p_ac_grid_sum_lp",
        "soc": "battery.soc",
        # Export-Format (Englisch)
        "Date": "timestamp",
        "Pdc A [W]": "dc_conv.dc_conv_struct[0].p_dc",
        "Pdc B [W]": "dc_conv.dc_conv_struct[1].p_dc",
        "Pbat [W]": "g_sync.p_acc_lp",
        "SOC [%]": "battery.soc",
        "Pload [W]": "g_sync.p_ac_load_sum_lp",
        "Pgrid feed [W]": "grid_feed_raw",
        "Pgrid load [W]": "grid_import_raw",
    }

    df.columns = [c.strip() for c in df.columns]
    df = df.loc[:, df.columns != '']

    new_columns = []
    for c in df.columns:
        mapped = COLUMN_MAP.get(c.strip(), c.strip())
        new_columns.append(mapped)
    df.columns = new_columns

    ts_col = "timestamp" if "timestamp" in df.columns else timestamp_column
    if ts_col not in df.columns:
        raise HTTPException(400, f"Zeitspalte '{ts_col}' nicht gefunden. Verfügbar: {list(df.columns)}")

    df[ts_col] = pd.to_datetime(df[ts_col], utc=True)

    feed_col = "grid_feed_raw"
    import_col = "grid_import_raw"
    grid_col = "g_sync.p_ac_grid_sum_lp"

    if feed_col in df.columns or import_col in df.columns:
        if feed_col not in df.columns:
            df[feed_col] = 0.0
        if import_col not in df.columns:
            df[import_col] = 0.0

        df[grid_col] = df.apply(
            lambda row: -float(row[feed_col]) if pd.notna(row[feed_col]) and float(row[feed_col]) > 0
                        else float(row[import_col]) if pd.notna(row[import_col]) and float(row[import_col]) > 0
                        else 0.0,
            axis=1
        )
        df = df.drop(columns=[feed_col, import_col])

    if "battery.soc" in df.columns:
        df["battery.soc"] = df["battery.soc"].apply(
            lambda v: v / 100.0 if pd.notna(v) and v > 1 else v
        )

    value_cols = [c for c in df.columns if c != ts_col]
    df_long = df.melt(id_vars=[ts_col], value_vars=value_cols,
                      var_name="_field", value_name="_value")
    df_long = df_long.dropna(subset=["_value"])

    points = []
    for _, row in df_long.iterrows():
        point = Point(measurement) \
            .field(row["_field"], float(row["_value"])) \
            .time(row[ts_col], WritePrecision.NS)
        points.append(point)

    if points:
        write_api.write(bucket=INFLUX_BUCKET, record=points)

    return {
        "imported": len(points),
        "fields": value_cols,
        "mapped_columns": list(COLUMN_MAP.keys()),
        "note": "Netzeinspeisung wird als negativer, Netzbezug als positiver Wert in g_sync.p_ac_grid_sum_lp gespeichert. SoC wird von % (0-100) in Bruch (0-1) umgerechnet."
    }


@app.get("/api/fields")
async def list_fields():
    """Listet alle verfügbaren Felder in der Datenbank."""
    query = f'''
    import "influxdata/influxdb/schema"
    schema.measurementFieldKeys(bucket: "{INFLUX_BUCKET}", measurement: "rct_metrics")
    '''
    df = query_dataframe(query)
    if df.empty:
        return {"fields": []}
    fields = df["_value"].dropna().unique().tolist()
    fields = sorted([str(f) for f in fields])
    keep = [f for f in fields if any(f.startswith(p) for p in ("g_sync.", "dc_conv.", "battery.", "energy.", "rb485.", "iso_struct."))]
    return {"fields": keep if keep else fields}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
