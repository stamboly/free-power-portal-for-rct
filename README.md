# Free Power Portal - Complete System Documentation

## Overview

Free Power Portal is a complete renewable energy monitoring system built with **FastAPI + InfluxDB + Vanilla JavaScript Widgets**. It collects, stores, and visualizes photovoltaic (PV) energy data from RCT (RCT Power) solar installations.

The system focuses on reliability, data integrity, and a clean user interface with specialized widgets for energy monitoring.

## Sources & Acknowledgements

Dieses Projekt basiert auf bzw. verwendet folgende Open-Source-Projekte:

- **[svalouch/python-rctclient](https://github.com/svalouch/python-rctclient)** – Python-Bibliothek für das RCT Power Serial Communication Protocol; wird vom Collector (`scripts/rct_collector.py`, `vendor/rctclient`) verwendet.
- **[michael-hatz/hatz-power-portal-for-rct](https://github.com/michael-hatz/hatz-power-portal-for-rct)** – Inspirationsquelle für das Portal-Design, die Widget-Struktur (Energiefluss, Übersicht, Tagesverlauf, Monatswerte) und die Darstellung.

## Architecture

```
                 Browser
                    │  HTTP :3000
                    ▼
        ┌───────────────────────┐
        │  Frontend (nginx)     │  app.js / index.html / styles.css
        └───────────┬───────────┘
                    │  /api/*  (HTTP :8000)
                    ▼
        ┌───────────────────────┐
        │  Backend (FastAPI)    │  main.py
        └───────────┬───────────┘
                    │  Flux / HTTP :8086
                    ▼
        ┌───────────────────────┐
        │  InfluxDB 2.7         │  bucket: rct_data
        └───────────▲───────────┘
                    │  write :8086
        ┌───────────┴───────────┐
        │  Collector (Python)   │  TCP-Server :8899
        └───────────▲───────────┘
                    │  RCT Serial Protocol (TCP)
        ┌───────────┴───────────┐
        │  RCT Power Inverter   │
        └───────────────────────┘
```


## Features

### ✅ Core Features
- **Energieflow Widget**: Real-time power flow visualization with battery status
- **Übersicht Card**: Overview of generation, consumption, and grid interaction
- **Tagesverlauf Card**: Daily performance chart with calendar date picker
- **Monatswerte Card**: Monthly/Yearly/Total statistics with calendar navigation
- **Energiestatistik Modal**: Detailed statistics accessed via bar icon

### ✅ Data Collection
- **Collector**: TCP-Server auf Port 8899 (RCT Serial Protocol), READ-Abfragen alle 5 Sekunden
- **CSV Import**: Supports 5-minute and daily CSV exports
- **5.405 data points** from CSV exports (including off-grid timestamps)
- **Automatic timestamp handling** with DST awareness

### ✅ PV Forecast
- **Only forecast.solar API** (no OpenWeather, no local models)
- **Cache in InfluxDB** with 7-minute TTL
- **Automatic refresh** when cache expires
- **429-Cooldown** via retry mechanism
- URL: `https://api.forecast.solar/estimate/{lat}/{lon}/{tilt}/{azimuth}/{peak_power}`

### ✅ Data Integrity
- **Field-level deletion not supported** by InfluxDB → uses separate measurements
- **OR predicates not supported** → backend prioritization logic
- **Data backup** to host filesystem and external directories
- **5.405 points** in `rct_day_import` measurement (11.12.2026 off-grid timestamps handled)

### ✅ UI/UX
- **German labels** throughout
- **Responsive design** (mobile-friendly)
- **Modal dialogs** for statistics
- **Calendar popups** for date selection
- **Color scheme**: Primary blue `#2f6fe0`, PV `#e06666`, Prognose `#f0a12b`

## Installation

### Prerequisites

```bash
# Install Docker and Docker Compose
sudo apt-get update
sudo apt-get install -y docker.io docker-compose

# Optional: For development
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
```

### 1. Repository Setup

Das Verzeichnis **`rct-portal/`** ist das Hauptverzeichnis des Projekts und
enthält die `docker-compose.yml`, das Backend, das Frontend und die Skripte.

```bash
cd /opt or /home/your-user
git clone https://github.com/stamboly/free-power-portal-for-rct.git free-power-portal-for-rct
cd free-power-portal-for-rct/rct-portal
```

### 2. Directory Structure

```bash
# Im Hauptverzeichnis rct-portal/
mkdir -p influxdb-data
mkdir -p influxdb-backup-external  # Optional: for backups
```

### 3. Configuration

#### docker-compose.yml

Die `docker-compose.yml` liegt im Hauptverzeichnis `rct-portal/` und wird direkt
von dort verwendet.

**Important settings in docker-compose.yml:**

```yaml
services:
  backend:
    environment:
      - INFLUX_URL=http://influxdb:8086
      - INFLUX_TOKEN=my-super-secret-token
      - INFLUX_ORG=rct_org
      - INFLUX_BUCKET=rct_data
      # OPENWEATHER_API_KEY removed - only forecast.solar used!

  influxdb:
    volumes:
      - ./influxdb-data:/var/lib/influxdb2
    environment:
      - DOCKER_INFLUXDB_INIT_MODE=setup
      - DOCKER_INFLUXDB_INIT_USERNAME=rctadmin
      - DOCKER_INFLUXDB_INIT_PASSWORD=rctpassword123
      - DOCKER_INFLUXDB_INIT_ORG=rct_org
      - DOCKER_INFLUXDB_INIT_BUCKET=rct_data
      - DOCKER_INFLUXDB_INIT_ADMIN_TOKEN=my-super-secret-token
```

#### PV Settings (in main.py)

```python
# Edit these values for your specific PV installation
PV_SETTINGS_DEFAULTS = {
    "peakPower": 10.0,     # kWp der Anlage
    "tilt": 35.0,          # Neigungswinkel in Grad
    "azimuth": 0.0,        # Ausrichtung (0=Süd)
    "efficiency": 18.0,    # Wirkungsgrad in %
    "latitude": 51.1657,   # Breitengrad (Standard: Berlin)
    "longitude": 10.4515   # Längengrad (Standard: Berlin)
}
```

### 4. Start the System

```bash
cd rct-portal
docker compose up -d
```

### 5. Wait for Services

```bash
docker compose ps
# Wait until all services show "Up" status
# InfluxDB should show "healthy"
```

### 6. First Data Import

```bash
cd rct-portal

# Import 5-Minuten-Export (5.405 Punkte von 01.12. bis 19.12.2026)
python3 scripts/import_5export.py data/5-export_2026_12.csv

# Optional: Also import the 18-day CSV
python3 scripts/import_day_csv.py data/1day-export_2026_18.csv
```

Weitere Import-Skripte und Formate siehe Abschnitt **CSV-Import-Skripte**.

### 7. Initial Access

```bash
# Open the portal
open http://localhost:3000

# Test the APIs
open http://localhost:3000/api/month-chart?range=monat
open http://localhost:3000/api/day-chart?date=2026-12-19
open http://localhost:3000/api/forecast?date=2026-12-19
open http://localhost:3000/api/overview?mode=monat
```

## Widget Descriptions

### 1. Energieflow (`rct-energiefluss-card`)

**Position**: Linker Bereich (30% Breite)

Anzeige der aktuellen Leistungsdaten:
- PV-Erzeugung (Solarpanel-Icon)
- Hausverbrauch (Home-Icon)
- Netzbezug/Netzeinspeisung (Übertragungsturm-Icon)
- Batterie SOC (Batterie-Icon)

**Farben**:
- Blau `#2f6fe0` für Netz/Grid
- Rot `#e06666` für PV
- Gelb `#f0a12b` für Prognose

**Battery Icon**: Updated from `mdi:battery-outline` to `mdi:battery` (filled battery)

### 2. Übersicht (`rct-uebersicht-card`)

**Position**: Linker Bereich (30% Breite)

Kompaktes Übersichts-Menü mit Modus-Umschalter:

**Modi**:
- **Heute** - Tageswerte mit PV-Prognose
- **Monat** - Monatssummen
- **Jahr** - Jahresgesamtwerte
- **Gesamt** - Kumulierte Werte seit Beginn

**Anzeigewerte**:
- Erzeugt: Gesamt-Erzeugung der PV-Anlage
- Eigenverbrauch: Eigenverbrauch der Anlage
- Eingespeist: Überschüssiger Strom ins Netz
- Bezug: Netzbezug aus dem Grid (aus InfluxDB rct_metrics) ✨ *neu dokumentiert*
- PV Prognose: Tagesertrags-Prognose (nur bei Modus "Heute")
- CO₂-Einsparung: Einsparung in Tonnen (× 344 g/kWh)

**Info Modal**: Öffnen via "i"-Icon oben rechts. Dokumentiert alle Anzeigewerte.

### 3. Tagesverlauf (`rct-tagesverlauf-card`)

**Position**: Rechter Bereich (70% Breite)

Tagesleistungsverlauf mit:

- Kalender-Popup für Datumsauswahl
- Wochenansicht Mo-So mit heutemarker
- Zukünftige Tage deaktiviert
- 5-Minuten-Intervall Raster
- Alle Series: PV, Verbrauch, Netz, Batterie, SOC, PV-Prognose

### 4. Monatswerte (`rct-monat-card`)

**Position**: Rechter Bereich (70% Breite)

Monats/ Jahres/ Gesamt-Ansichten mit:

- Intervallname `#period-label` klickbar → Kalender öffnet
- Navigation `#btn-prev`/`#btn-next`
- Range-Buttons `.seg-btn[data-r=monat|jahr|gesamt]`
- Vergleich `.cmp-select`
- Verbrauchswert `cons` in Balkendiagramm ✨ *neu hinzugefügt*
- Titel ".selector" "Monatswerte"

**Calendar Popup Features**:
- Klick auf Intervallname öffnet Popup mit Monat/Jahr/Gesamt-Auswahl
- Schließen per Klick oder Escape-Taste
- Positionierung behält bei Scroll/Resize bei

## API Endpoints

| Endpoint | Beschreibung |
|----------|-------------|
| `GET /api/energy-flow` | Aktuelle Leistungswerte |
| `GET /api/overview?mode=heute|monat|jahr|gesamt` | Übersichtswerte + CO2 |
| `GET /api/day-chart?date=YYYY-MM-DD` | Tagesverlauf (5-Minuten-Intervalle) |
| `GET /api/month-chart?range=monat|jahr|gesamt` | Monat/Jahr/Gesamt Balken |
| `GET /api/forecast?date=YYYY-MM-DD` | PV-Prognose (forecast.solar) |
| `GET /api/pv-settings` | PV Parameter aus DB |
| `GET /api/fields` | Verfügbare Felder |

## System Paths

- **Frontend**: `http://localhost:3000`
- **Backend API**: `http://localhost:8000`
- **InfluxDB**: `http://localhost:8086`
- **Collector (TCP-Server für Wechselrichter)**: Port `8899`
- **Org**: `rct_org`, **Bucket**: `rct_data`
- **Token**: `my-super-secret-token`

### Docker-Projekt / Container-Namen

Das Compose-Projekt heißt **`free-power-portal`** (`name:` in `docker-compose.yml`).
Daraus ergeben sich die Container-Namen:

```
free-power-portal-frontend-1
free-power-portal-backend-1
free-power-portal-collector-1
free-power-portal-influxdb-1
```

Das Netzwerk heißt entsprechend `free-power-portal_default`.

### Collector-Konfiguration (docker-compose.yml)

| Variable | Wert | Bedeutung |
|----------|------|-----------|
| `INFLUX_URL` | `http://localhost:8086` | InfluxDB (Host-Netzwerk) |
| `TOKEN` | `my-super-secret-token` | InfluxDB API-Token |
| `ORG` | `rct_org` | InfluxDB Organisation |
| `BUCKET` | `rct_data` | InfluxDB Bucket |
| `HOST` | `0.0.0.0` | Lauschen auf allen Interfaces |
| `PORT` | `8899` | Port, auf dem der Wechselrichter verbindet |

### Data Directory (Host)

```
./influxdb-data/          # Persistente InfluxDB-Daten
./influxdb-backup-external/ # Externe Backup-Verzeichnis (optional)
```

### Backup

```bash
# InfluxDB-Daten liegen per Bind-Mount im Hauptverzeichnis rct-portal/
cp -a /opt/free-power-portal-for-rct/rct-portal/influxdb-data/* /pfad/zum/backup/

# Oder als Archiv
tar czf /pfad/zum/backup/influxdb_backup.tar.gz -C /opt/free-power-portal-for-rct/rct-portal/influxdb-data .
```

## Updates & Maintenance

### System aktualisieren

```bash
docker compose pull
docker compose up -d
```

### Logs überwachen

```bash
docker compose logs -f        # Alle Services
docker compose logs -f backend   # Nur Backend
docker compose logs -f frontend  # Nur Frontend
```

## CSV-Import-Skripte

Im Verzeichnis `rct-portal/scripts/` liegen eigenständige Python-Skripte, um CSV-Exporte des RCT Power Wechselrichters nach InfluxDB zu importieren. Sie laufen auf dem Host (nicht im Container) und schreiben direkt über die InfluxDB-HTTP-API.

### Voraussetzungen

- Python 3 mit dem Paket `requests` (`pip install requests`)
- Laufende InfluxDB unter `http://localhost:8086`
- Standardwerte in den Skripten (oben als Konstanten):
  - `INFLUX_URL = "http://localhost:8086"`
  - `TOKEN = "my-super-secret-token"`
  - `ORG = "rct_org"`, `BUCKET = "rct_data"`
  - `LOCAL_TZ = ZoneInfo("Europe/Berlin")`
- Bei abweichender Konfiguration diese Konstanten in den Skripten anpassen.
- CSV-Format der RCT-Exporte: Semikolon als Trennzeichen, Komma als Dezimaltrenner, deutsches Datumsformat.
- Die Befehle werden aus dem Projektverzeichnis `rct-portal/` ausgeführt. Gleiche Zeitstempel werden bei erneutem Import überschrieben, ein Wiederholungslauf ist daher unkritisch.

### Übersicht der Import-Skripte

| Skript | Eingabe (CSV) | Geschriebene Daten | Verwendung |
|--------|---------------|--------------------|------------|
| `import_5export.py` | 5-Minuten-Export (`DD.MM.YYYY HH:MM`, Leistung in W) | Measurement `rct_day_import`: `dc_conv.dc_conv_struct[0/1].p_dc`, `g_sync.p_ac_sum`, `g_sync.p_ac_load_sum_lp`, `g_sync.p_ac_grid_sum_lp`, `g_sync.p_acc_lp`, `battery.soc` (0..1) | Tagesverlauf (`/api/day-chart`) |
| `import_csv.py` | 5-Minuten-Export (`DD.MM.YYYY HH:MM`, Leistung in W) | Measurement `rct_metrics`: Tages-, Monats- und Jahres-Energiezähler in Wh (`energy.e_dc_day/month/year[0/1]`, `energy.e_grid_feed_*`, `energy.e_grid_load_*`) | Monatswerte / Energiestatistik |
| `import_day_csv.py` | Tages-Export (`DD.MM.YYYY`, Energie in Wh) | Measurement `rct_metrics`: Tageszähler sowie daraus summierte Monats-/Jahreszähler in Wh | Monatswerte / Energiestatistik |
| `import_month_csv.py` | Monats-Export (`MM.YYYY`, Energie in kWh) | Measurement `rct_metrics`: Monatszähler in Wh (umgerechnet) | Monatswerte / Energiestatistik |
| `import_year_csv.py` | Jahres-Export (`YYYY`, Energie in kWh) | Measurement `rct_metrics`: Jahreszähler in Wh (umgerechnet) | Energiestatistik |

Die Zähler werden jeweils am Periodenende (23:55 Ortszeit) geschrieben.

### Nutzung

```bash
cd rct-portal

# 5-Minuten-Exporte importieren (für Tagesverlauf)
python3 scripts/import_5export.py data/5-export_2026_12.csv
# Mehrere Dateien oder ohne Argument (alle 5-export_*.csv im aktuellen Verzeichnis):
python3 scripts/import_5export.py data/5-export_2026_10.csv data/5-export_2026_11.csv
python3 scripts/import_5export.py

# 5-Minuten-Export aggregiert als Tages-/Monats-/Jahreszähler importieren
python3 scripts/import_csv.py data/5-export_2026_12.csv

# Tages-Export (aggregierte Tageswerte) importieren
python3 scripts/import_day_csv.py data/1day-export_2026_18.csv

# Monats-Export importieren
python3 scripts/import_month_csv.py data/month-export.csv

# Jahres-Export importieren
python3 scripts/import_year_csv.py data/year-export.csv
```

### Weitere Skripte in `scripts/`

| Skript | Zweck |
|--------|-------|
| `rct_collector.py` | Produktiver Collector: TCP-Server auf Port 8899, liest Messwerte vom Wechselrichter und schreibt sie nach InfluxDB (Konfiguration über Umgebungsvariablen in `docker-compose.yml`) |
| `rct_client.py` | Diagnose-Client: verbindet sich mit dem Wechselrichter und liest testweise eine OID (IP/Port oben im Skript anpassen) |
| `rct_server.py` | Diagnose-Server: lauscht auf Port 8899 und gibt empfangene Frames/decodierte Werte auf der Konsole aus |

## Security

- **InfluxDB Token**: In docker-compose.yml environment variables
- **No external API keys required** (forecast.solar is public API)
- **Docker Compose** ohne `sudo` ausführbar (User-Rechte anpassen falls nötig)
- **Datenverzeichnis**: `influxdb-data/` auf Host-Festplatte sichern

## Known Issues & Workarounds

1. **Field-Delete nicht möglich**: InfluxDB löscht keine einzelnen Felder
   - Workaround: Separate Measurement + Backend-Priorisierung

2. **OR in Predicates nicht unterstützt**: Causes 400 errors
   - Workaround: Backend logik filtert nach Measurement

3. **Zweistündige Off-Grid-Zeitstempel**: CSV enthält `11.12.2026 16:32` und `16:49`
   - Workaround: `rct_day_import` bevorzugt CSV-Daten, Live-Fallback außerhalb Zeitraum

4. **Frontend nach Code-Änderung neu bauen**:
   ```bash
   docker compose build frontend && docker compose up -d frontend
   ```

## Developer Notes

### Frontend Development

```bash
# Changes to app.js require rebuild
docker compose build frontend && docker compose up -d frontend
```

### Backend Development

```bash
# Changes to main.py require restart
docker compose restart backend
```

### Collector

Der Collector läuft im Host-Netzwerkmodus und ist ein TCP-Server auf Port **8899**.
Der Wechselrichter verbindet sich aktiv dorthin und streamt seine Daten.

Die komplette Konfiguration erfolgt über `docker-compose.yml` (Abschnitt `collector`):

```yaml
  collector:
    build:
      context: .
      dockerfile: collector.Dockerfile
    network_mode: host
    restart: unless-stopped
    environment:
      - INFLUX_URL=http://localhost:8086
      - TOKEN=my-super-secret-token
      - ORG=rct_org
      - BUCKET=rct_data
      - HOST=0.0.0.0
      - PORT=8899
```

`rct_collector.py` liest diese Werte aus den Umgebungsvariablen; die Defaults im
Skript dienen nur als Fallback. Nach Änderungen:

```bash
docker compose up -d --build collector
```

Prüfen, ob die Variablen im Container ankommen:

```bash
docker compose exec collector env | grep -E "INFLUX_URL|TOKEN|ORG|BUCKET|HOST|PORT"
```

## Screenshots

### Hauptoberfläche

![Free Power Portal Hauptseite](screenshots/main-page.png)

*Hauptartikel-Ansicht mit Energieflow-links und Tagesverlauf+Monatswerte rechts*

### Energieflow Widget

![Energieflow Widget](screenshots/energy-flow-widget.png)

*Echtzeit-Leistungsanzeige mit Batterie-Status*

### Übersicht Card

![Übersicht Card](screenshots/overview-card.png)

*Übersicht mit Modus-Umschalter und allen Anzeigewerten*

### Monatswerte mit Kalender

![Monatswerte Kalender](screenshots/month-values-calendar.png)

*Kalender-Popup bei Klick auf Intervallname*

### Tagesverlauf mit Datumswähler

![Tagesverlauf Kalender](screenshots/day-chart-calendar.png)

*Datumsauswahl mit Monatsnavigation und heutigen Marker*

### Info Modal

![Info Modal](screenshots/info-modal.png)

*Dokumentierte Werte: Erzeugt, Eigenverbrauch, Bezug, PV Prognose, CO2-Einsparung*

## Haftungsausschluss / Disclaimer

Die Nutzung dieser Software erfolgt auf eigene Gefahr.

Dieses Projekt ist ein inoffizielles, privates Open-Source-Projekt. Es steht in keiner Verbindung zur RCT Power GmbH oder deren Rechtsnachfolgern und wird von diesen weder unterstützt noch autorisiert.

Die Software wird ohne jegliche Gewährleistung bereitgestellt, weder ausdrücklich noch stillschweigend. Dies umfasst insbesondere die Gewährleistung der Funktionsfähigkeit, der Eignung für einen bestimmten Zweck sowie der Fehlerfreiheit.

Die Autoren und Mitwirkenden übernehmen keine Haftung für Schäden, die direkt oder indirekt aus der Nutzung dieser Software entstehen. Dazu zählen unter anderem:

- Schäden an Wechselrichter, Batteriespeicher oder anderer Hardware
- Datenverlust oder fehlerhafte Messwerte
- Verlust von Garantie- oder Gewährleistungsansprüchen gegenüber Hersteller, Installateur oder Netzbetreiber
- Ertragsausfälle oder sonstige Folgeschäden

Eingriffe in die Konfiguration deines Wechselrichters und deiner App nimmst du auf eigenes Risiko vor. Notiere dir vor jeder Änderung die bisherigen Einstellungen, damit du sie bei Bedarf wiederherstellen kannst. Bei Unsicherheit wende dich an eine Elektrofachkraft.