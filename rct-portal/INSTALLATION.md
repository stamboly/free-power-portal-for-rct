# Free Power Portal - Installation Guide

## Quick Start (5 Minuten)

```bash
# 1. Repository klonen
git clone https://github.com/stamboly/free-power-portal-for-rct.git free-power-portal-for-rct
cd free-power-portal-for-rct

# 2. Docker Compose im Hauptverzeichnis rct-portal starten
cd rct-portal
docker compose up -d

# 3. Warten bis alle Services laufen
docker compose ps

# 4. Portal öffnen
# http://localhost:3000
```

## Detaillierte Installation

### Schritt 1: Voraussetzungen installieren

#### Docker und Docker Compose

**Ubuntu/Debian:**
```bash
sudo apt-get update
sudo apt-get install -y docker.io docker-compose
```

**macOS:**
```bash
brew install --cask docker
```

**Windows:**
- Docker Desktop herunterladen: https://www.docker.com/products/docker-desktop

#### Optional: Node.js für Entwicklung

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
```

### Schritt 2: Repository einrichten

Das Verzeichnis **`rct-portal/`** ist das Hauptverzeichnis des Projekts.

```bash
# Repository klonen
cd /opt  # oder /home/your-user
git clone https://github.com/stamboly/free-power-portal-for-rct.git free-power-portal-for-rct
cd free-power-portal-for-rct/rct-portal

# Verzeichnisstruktur im Hauptverzeichnis rct-portal/ erstellen
mkdir -p influxdb-data
mkdir -p influxdb-backup-external  # Optional für Backups
```

### Schritt 3: Konfiguration anpassen

#### PV-Anlagen-Parameter setzen

Bearbeiten Sie `rct-portal/main.py` und passen Sie die PV-Parameter an:

```python
# Zeile ~30 in main.py
PV_SETTINGS_DEFAULTS = {
    "peakPower": 10.0,     # Ihre kWp Leistung
    "tilt": 35.0,          # Ihre Neigung in Grad
    "azimuth": 0.0,        # Ihre Ausrichtung (0=Süd, -90=Ost, 90=West)
    "efficiency": 18.0,    # Wirkungsgrad in %
    "latitude": 51.1657,   # Ihr Breitengrad
    "longitude": 10.4515   # Ihr Längengrad
}
```

#### Docker Compose Umgebungsvariablen

Bearbeiten Sie `rct-portal/docker-compose.yml` falls nötig:

```yaml
name: free-power-portal   # Projektname = Container-Präfix

services:
  influxdb:
    environment:
      - DOCKER_INFLUXDB_INIT_USERNAME=rctadmin  # Benutzername ändern
      - DOCKER_INFLUXDB_INIT_PASSWORD=rctpassword123  # Passwort ändern
      - DOCKER_INFLUXDB_INIT_ADMIN_TOKEN=my-super-secret-token  # Token ändern

  collector:
    network_mode: host
    environment:
      - INFLUX_URL=http://localhost:8086
      - TOKEN=my-super-secret-token
      - ORG=rct_org
      - BUCKET=rct_data
      - HOST=0.0.0.0
      - PORT=8899
```

Der Collector (`scripts/rct_collector.py`) liest diese Werte aus den
Umgebungsvariablen. Er lauscht als TCP-Server auf Port `8899`; der
Wechselrichter verbindet sich aktiv dorthin.

### Schritt 4: System starten

```bash
cd rct-portal
docker compose up -d --build
```

> Hinweis: Falls zuvor Container mit dem alten Präfix `rct-portal-*` liefen,
> diese zuerst entfernen: `docker compose -p rct-portal down`

### Schritt 5: Services überprüfen

```bash
# Status aller Container anzeigen
docker compose ps

# Erwartete Ausgabe (Projektname: free-power-portal):
# NAME                                STATUS
# free-power-portal-backend-1         Up
# free-power-portal-frontend-1        Up
# free-power-portal-collector-1       Up
# free-power-portal-influxdb-1        Up (healthy)
```

### Schritt 6: Erstdatenimport (optional)

Wenn Sie CSV-Exporte von Ihrem RCT Wechselrichter haben, importieren Sie diese
mit den Skripten in `rct-portal/scripts/` (Voraussetzung: Python 3 mit `requests`):

```bash
cd /opt/free-power-portal-for-rct/rct-portal

# 5-Minuten-Export importieren (Tagesverlauf)
python3 scripts/import_5export.py data/5-export_2026_12.csv

# Tages-Export importieren (Monatswerte/Energiestatistik, optional)
python3 scripts/import_day_csv.py data/1day-export_2026_18.csv
```

Weitere Formate (5-Minuten-, Monats- und Jahres-Exporte) sowie alle Details
sind in `README.md` im Abschnitt **CSV-Import-Skripte** dokumentiert.

### Schritt 7: Portal öffnen

Öffnen Sie Ihren Browser und navigieren Sie zu:

```
http://localhost:3000
```

## RCT Power Wechselrichter auf den lokalen Collector umstellen

So richtest du die RCT Power Wechselrichter ein, damit sie ihre Daten an deinen eigenen Server statt an die Hersteller-Cloud senden.

> **Voraussetzung:** Der `free-power-portal-collector` läuft in deinem Netzwerk, und du kennst seine IP-Adresse.

1. **Mit dem Wechselrichter verbinden**
   Öffne die RCT Power App, entweder im Heimnetzwerk oder direkt über das WLAN des Wechselrichters. Wähle unter *Geräteauswahl* deinen Wechselrichter aus.

2. **Als Kunde anmelden**
   Öffne den Passwortdialog und melde dich mit dem Standard-Passwort des Systembesitzers an (siehe Handbuch des Herstellers).

3. **Netzwerkeinstellungen öffnen**
   Wähle im Menü *Netzwerkeinstellungen* und warte, bis die aktuellen Werte geladen sind.

4. **Portal-Verbindung aktivieren**
   Setze den Haken bei *Portal verbinden* und bestätige die angezeigte Datenschutzrichtlinie.

5. **Adresse und Port festlegen**
   - **Android:** Die App übernimmt die nötigen Einstellungen automatisch.
   - **iOS (iPhone/iPad):** Trage die Werte manuell ein:
     - **IP-Adresse / Hostname:** die IP-Adresse deines `free-power-portal-collector`
     - **TCP-Port:** `8899`

6. **Speichern und abschließen**
   Prüfe deine Eingaben und beende den Assistenten. Notiere dir vorher die bisherigen Werte, damit du bei Bedarf jederzeit zurückwechseln kannst.

## Erste Schritte im Portal

### Widget-Reihenfolge

1. **Energiefluss** (links oben) - Aktuelle Leistungsdaten
2. **Übersicht** (links unten) - Zusammenfassung mit Modi
3. **Tagesverlauf** (rechts oben) - Tagesleistung mit Kalender
4. **Monatswerte** (rechts unten) - Monatsstatistiken

### Einstellungen öffnen

Klicken Sie auf das **Logo oben links** um die Einstellungen zu öffnen.

### Kalender verwenden

- **Tagesverlauf**: Klicken Sie auf das Datumsfeld → Kalender öffnet
- **Monatswerte**: Klicken Sie auf den Intervallnamen (z.B. "Dezember 2026") → Kalender öffnet

### Energiestatistik

Klicken Sie auf das **Balken-Icon** im Energiefluss-Widget (rechts oben) um die detaillierte Statistik zu öffnen.

## Wartung

### Logs anzeigen

```bash
# Alle Logs
docker compose logs -f

# Nur Backend
docker compose logs -f backend

# Nur Frontend
docker compose logs -f frontend
```

### System neu starten

```bash
docker compose restart
```

### System aktualisieren

```bash
# Neue Images holen
docker compose pull

# Container neu starten
docker compose up -d
```

### Frontend nach Code-Änderungen neu bauen

```bash
docker compose build frontend && docker compose up -d frontend
```

### Backend nach Code-Änderungen neu starten

```bash
docker compose restart backend
```

## Backup

### InfluxDB Backup erstellen

Die Datenbank liegt per Bind-Mount im Projektverzeichnis `influxdb-data/`.

```bash
# Einfachste Methode: Host-Verzeichnis kopieren
cp -a /opt/free-power-portal-for-rct/rct-portal/influxdb-data/* /pfad/zum/backup/

# Alternativ als Archiv
tar czf /pfad/zum/backup/influxdb_backup.tar.gz -C /opt/free-power-portal-for-rct/rct-portal/influxdb-data .
```

### CSV-Exporte sichern

```bash
# Alle CSV-Dateien sichern
cp /opt/free-power-portal-for-rct/rct-portal/data/*.csv /pfad/zum/backup/
```

## Troubleshooting

### Frontend zeigt keine Daten

1. Backend-Logs prüfen:
   ```bash
   docker compose logs backend
   ```

2. InfluxDB Verbindung prüfen:
   ```bash
   curl http://localhost:8086/health
   ```

### API gibt leere Daten zurück

1. InfluxDB Daten prüfen:
   ```bash
   docker compose logs influxdb
   ```

2. Collector Status prüfen:
   ```bash
   docker compose logs collector
   ```

### Zeitzone stimmt nicht

Bearbeiten Sie `rct-portal/main.py`:

```python
# Zeile ~25
LOCAL_TZ = ZoneInfo("Europe/Berlin")  # An Ihre Zeitzone anpassen
```

### Container starten nicht

1. Docker Logs prüfen:
   ```bash
   docker compose logs
   ```

2. Berechtigungen prüfen:
   ```bash
   sudo chown -R $USER:$USER /opt/free-power-portal-for-rct/rct-portal/influxdb-data
   ```

## URLs im Überblick

| Service | URL | Beschreibung |
|---------|-----|-------------|
| Frontend | http://localhost:3000 | Hauptportal |
| Backend API | http://localhost:8000 | REST API |
| InfluxDB UI | http://localhost:8086 | Datenbank UI |
| Health Check | http://localhost:8000/health | Backend Status |

## API Endpoints testen

```bash
# Energiefluss
curl http://localhost:8000/api/energy-flow

# Übersicht (Monat)
curl "http://localhost:8000/api/overview?mode=monat"

# Tagesverlauf
curl "http://localhost:8000/api/day-chart?date=2026-12-19"

# Monatswerte
curl "http://localhost:8000/api/month-chart?range=monat"

# PV-Prognose
curl "http://localhost:8000/api/forecast?date=2026-12-19"
```

## Nächste Schritte

1. **CSV-Importe automatisieren**: Cron-Job für regelmäßige Importe
2. **Collector konfigurieren**: Modbus-Verbindung zum Wechselrichter
3. **Backup automatisieren**: Regelmäßige Sicherungen einrichten
4. **Monitoring einrichten**: Health-Checks und Alerts konfigurieren

## Support

Bei Fragen oder Problemen:

1. Logs prüfen: `docker compose logs -f`
2. README.md konsultieren
3. GitHub Issues öffnen