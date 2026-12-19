#!/usr/bin/env python3
"""Import 5-export CSV files (5-minute values) into InfluxDB for the day chart.

Maps the CSV columns to the fields read by /api/day-chart:
  Pdc A/B [W]      -> dc_conv.dc_conv_struct[0/1].p_dc
  Pac [W]          -> g_sync.p_ac_sum
  Pload [W]        -> g_sync.p_ac_load_sum_lp
  Pgrid [W]        -> g_sync.p_ac_grid_sum_lp  (>0 Bezug, <0 Einspeisung)
  Pbat [W]         -> g_sync.p_acc_lp          (>0 Entladen, <0 Laden)
  SOC [%]          -> battery.soc              (als Anteil 0..1)
"""
import csv
import glob
import os
import sys
from datetime import datetime
from zoneinfo import ZoneInfo

import requests


INFLUX_URL = "http://localhost:8086"
TOKEN = "my-super-secret-token"
ORG = "rct_org"
BUCKET = "rct_data"
LOCAL_TZ = ZoneInfo("Europe/Berlin")
# Eigene Measurement für importierte 5-Minuten-Werte, damit Live-Messpunkte
# im Tagesverlauf nicht mit den Exportwerten vermischt werden.
IMPORT_MEASUREMENT = "rct_day_import"

# CSV-Spaltenindex -> (Influx-Feld, Faktor)
FIELD_MAP = {
    1: ("dc_conv.dc_conv_struct[0].p_dc", 1.0),   # Pdc A [W]
    2: ("dc_conv.dc_conv_struct[1].p_dc", 1.0),   # Pdc B [W]
    9: ("g_sync.p_ac_sum", 1.0),                   # Pac [W]
    16: ("g_sync.p_acc_lp", 1.0),                  # Pbat [W]
    18: ("battery.soc", 0.01),                     # SOC [%] -> Anteil
    20: ("g_sync.p_ac_load_sum_lp", 1.0),          # Pload [W]
    23: ("g_sync.p_ac_grid_sum_lp", 1.0),          # Pgrid [W]
}


def parse_de_float(s):
    if s is None or not s.strip():
        return None
    return float(s.replace(',', '.'))


def write_lines(lines, batch_size=500):
    url = f"{INFLUX_URL}/api/v2/write?org={ORG}&bucket={BUCKET}&precision=s"
    headers = {
        "Authorization": f"Token {TOKEN}",
        "Content-Type": "text/plain; charset=utf-8",
    }
    written = 0
    for i in range(0, len(lines), batch_size):
        batch = lines[i:i + batch_size]
        r = requests.post(url, headers=headers, data="\n".join(batch), timeout=30)
        if r.status_code not in (200, 204):
            raise RuntimeError(f"Influx write error {r.status_code}: {r.text[:300]}")
        written += len(batch)
    return written


def import_5export(filepath):
    print(f"Importing {os.path.basename(filepath)} ...", flush=True)
    lines = []
    rows = 0

    with open(filepath, 'r', encoding='utf-8') as f:
        reader = csv.reader(f, delimiter=';')
        header = next(reader)

        for row in reader:
            if len(row) < 24 or not row[0].strip():
                continue
            try:
                dt = datetime.strptime(row[0].strip(), "%d.%m.%Y %H:%M").replace(tzinfo=LOCAL_TZ)
            except ValueError:
                continue

            fields = []
            for idx, (field, factor) in FIELD_MAP.items():
                if idx >= len(row):
                    continue
                val = parse_de_float(row[idx])
                if val is None:
                    continue
                fields.append(f"{field}={val * factor}")
            if not fields:
                continue

            ts = int(dt.timestamp())
            lines.append(f"{IMPORT_MEASUREMENT} {','.join(fields)} {ts}")
            rows += 1

    written = write_lines(lines)
    print(f"  {rows} rows -> {written} points written", flush=True)


if __name__ == '__main__':
    files = sys.argv[1:] or sorted(glob.glob("5-export_*.csv"))
    for filepath in files:
        import_5export(filepath)
    print("Import complete!")
