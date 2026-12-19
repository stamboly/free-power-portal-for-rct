#!/usr/bin/env python3
"""
Import RCT Power monthly CSV export (already aggregated) into InfluxDB as monthly energy counters.
CSV format: semicolon-separated, comma decimal separator, month format (MM.YYYY)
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


def parse_month(s):
    """Parse MM.YYYY format."""
    month, year = s.split('.')
    return int(year), int(month)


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
    """Import CSV and write monthly energy counters to InfluxDB."""
    print(f"Reading {csv_path}...")
    
    with open(csv_path, 'r', encoding='utf-8') as f:
        reader = csv.reader(f, delimiter=';')
        header = next(reader)  # Skip header
        print(f"Columns: {header}")
        
        for row in reader:
            if len(row) < 8:
                continue
            
            try:
                year, month = parse_month(row[0])
                
                # End of month timestamp (last day, 23:55 local)
                if month == 12:
                    next_month = datetime(year + 1, 1, 1, tzinfo=LOCAL_TZ)
                else:
                    next_month = datetime(year, month + 1, 1, tzinfo=LOCAL_TZ)
                end_of_month = next_month - timedelta(minutes=5)
                
                # Values are in kWh, convert to Wh
                edc_a = parse_de_float(row[1]) * 1000   # Edc A [kWh] -> Wh
                edc_b = parse_de_float(row[2]) * 1000   # Edc B [kWh] -> Wh
                egrid_feed = parse_de_float(row[6]) * 1000  # Egrid feed [kWh] -> Wh
                egrid_load = parse_de_float(row[7]) * 1000  # Egrid load [kWh] -> Wh
                
                # Write monthly counters (Wh) at end of month
                write_to_influx("rct_metrics", {
                    "energy.e_dc_month[0]": edc_a,
                    "energy.e_dc_month[1]": edc_b,
                    "energy.e_grid_feed_month": egrid_feed,
                    "energy.e_grid_load_month": egrid_load,
                }, timestamp=end_of_month)
                
                print(f"  {month:02d}.{year}: PV_A={edc_a:.1f} Wh, PV_B={edc_b:.1f} Wh, Feed={egrid_feed:.1f} Wh, Load={egrid_load:.1f} Wh")
                
            except (ValueError, IndexError) as e:
                print(f"Parse error on row: {row[:3]} - {e}")
                continue
    
    print("Import complete!")


if __name__ == '__main__':
    if len(sys.argv) < 2:
        print("Usage: python3 import_month_csv.py <csv_file>")
        sys.exit(1)
    
    import_csv(sys.argv[1])
