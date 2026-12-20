#!/usr/bin/env python3
"""
Import RCT Power yearly CSV export (already aggregated) into InfluxDB as yearly energy counters.
CSV format: semicolon-separated, comma decimal separator, year format (YYYY)
Columns: Date;Edc A [kWh];Edc B [kWh];Edc [kWh];Eac [kWh];Eload [kWh];Egrid feed [kWh];Egrid load [kWh];Autarky [%];Self-consum [%];Self-consum [kWh];Eext [kWh]
"""
import csv
import sys
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
import requests

INFLUX_URL = "http://localhost:8086"
TOKEN = "my-super-secret-token"
ORG = "rct_org"
BUCKET = "rct_data"
LOCAL_TZ = ZoneInfo("Europe/Berlin")


def parse_de_float(s):
    """Parse German float (comma as decimal separator). Empty string -> 0.0"""
    if not s or s.strip() == '':
        return 0.0
    return float(s.replace(',', '.'))


def write_to_influx(measurement, fields, tags=None, timestamp=None):
    """Write a point to InfluxDB using line protocol."""
    url = f"{INFLUX_URL}/api/v2/write?org={ORG}&bucket={BUCKET}&precision=ns"
    headers = {"Authorization": f"Token {TOKEN}", "Content-Type": "text/plain; charset=utf-8"}
    
    tag_str = ""
    if tags:
        tag_str = "," + ",".join(f'{k}={v}' for k, v in tags.items())
    
    field_str = ",".join(f'{k}={v}' for k, v in fields.items())
    
    if timestamp:
        ts_ns = int(timestamp.timestamp() * 1_000_000_000)
        line = f"{measurement}{tag_str} {field_str} {ts_ns}"
    else:
        line = f"{measurement}{tag_str} {field_str}"
    
    try:
        r = requests.post(url, headers=headers, data=line, timeout=5)
        if r.status_code not in (204, 200):
            print(f"Influx Error {r.status_code}: {r.text[:300]}")
            return False
        return True
    except Exception as e:
        print(f"Influx Network Error: {e}")
        return False


def import_csv(csv_path):
    """Import CSV and write yearly energy counters to InfluxDB."""
    print(f"Reading {csv_path}...")
    
    with open(csv_path, 'r', encoding='utf-8') as f:
        reader = csv.reader(f, delimiter=';')
        header = next(reader)  # Skip header
        print(f"Columns: {header}")
        
        for row in reader:
            if len(row) < 8:
                continue
            
            try:
                year = int(row[0])
                
                # End of year timestamp (Dec 31, 23:55 local)
                end_of_year = datetime(year + 1, 1, 1, tzinfo=LOCAL_TZ) - timedelta(minutes=5)
                
                # Values are in kWh, convert to Wh
                edc_a = parse_de_float(row[1]) * 1000   # Edc A [kWh] -> Wh
                edc_b = parse_de_float(row[2]) * 1000   # Edc B [kWh] -> Wh
                # edc_total = parse_de_float(row[3]) * 1000  # Edc [kWh] -> Wh
                # eac = parse_de_float(row[4]) * 1000       # Eac [kWh] -> Wh
                # eload = parse_de_float(row[5]) * 1000     # Eload [kWh] -> Wh
                egrid_feed = parse_de_float(row[6]) * 1000  # Egrid feed [kWh] -> Wh
                egrid_load = parse_de_float(row[7]) * 1000  # Egrid load [kWh] -> Wh
                # autarky = parse_de_float(row[8])   # Autarky [%]
                # self_consum_pct = parse_de_float(row[9])  # Self-consum [%]
                # self_consum = parse_de_float(row[10]) * 1000  # Self-consum [kWh] -> Wh
                # eext = parse_de_float(row[11]) * 1000     # Eext [kWh] -> Wh
                
                # Write yearly counters (Wh) at end of year
                write_to_influx("rct_metrics", {
                    "energy.e_dc_year[0]": edc_a,
                    "energy.e_dc_year[1]": edc_b,
                    "energy.e_grid_feed_year": egrid_feed,
                    "energy.e_grid_load_year": egrid_load,
                }, timestamp=end_of_year)
                
                print(f"  {year}: PV_A={edc_a:.1f} Wh, PV_B={edc_b:.1f} Wh, Feed={egrid_feed:.1f} Wh, Load={egrid_load:.1f} Wh")
                
            except (ValueError, IndexError) as e:
                print(f"Parse error on row: {row[:3]} - {e}")
                continue
    
    print("Import complete!")


if __name__ == '__main__':
    if len(sys.argv) < 2:
        print("Usage: python3 import_year_csv.py <csv_file>")
        sys.exit(1)
    
    import_csv(sys.argv[1])
