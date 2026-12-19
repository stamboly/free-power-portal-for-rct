#!/usr/bin/env python3
"""
Import RCT Power daily CSV export (already aggregated) into InfluxDB as daily/monthly/yearly energy counters.
CSV format: semicolon-separated, comma decimal separator, German date format (DD.MM.YYYY)
Columns: Date;Edc A [Wh];Edc B [Wh];Edc [Wh];Eac [Wh];Eload [Wh];Egrid feed [Wh];Egrid load [Wh];Autarky [%];Self-consum [%];Self-consum [Wh];Eext [Wh]
"""
import csv
import sys
from datetime import datetime, timedelta
from collections import defaultdict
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


def parse_csv_date(s):
    """Parse DD.MM.YYYY format."""
    return datetime.strptime(s, "%d.%m.%Y").replace(tzinfo=LOCAL_TZ)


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
    """Import CSV and write daily/monthly/yearly energy counters to InfluxDB."""
    print(f"Reading {csv_path}...")
    
    daily = {}
    
    with open(csv_path, 'r', encoding='utf-8') as f:
        reader = csv.reader(f, delimiter=';')
        header = next(reader)  # Skip header
        print(f"Columns: {header}")
        
        for row in reader:
            if len(row) < 8:
                continue
            
            try:
                day = parse_csv_date(row[0])
                day_key = day.date()
                
                edc_a = parse_de_float(row[1])
                edc_b = parse_de_float(row[2])
                egrid_feed = parse_de_float(row[6])
                egrid_load = parse_de_float(row[7])
                
                daily[day_key] = {
                    'pdc_a': edc_a,
                    'pdc_b': edc_b,
                    'pgrid_feed': egrid_feed,
                    'pgrid_load': egrid_load,
                }
                
            except (ValueError, IndexError) as e:
                print(f"Parse error on row: {row[:3]} - {e}")
                continue
    
    print(f"Found {len(daily)} days of data")
    
    # Accumulate monthly and yearly
    monthly = defaultdict(lambda: {
        'pdc_a': 0.0, 'pdc_b': 0.0, 'pgrid_feed': 0.0, 'pgrid_load': 0.0
    })
    yearly = defaultdict(lambda: {
        'pdc_a': 0.0, 'pdc_b': 0.0, 'pgrid_feed': 0.0, 'pgrid_load': 0.0
    })
    
    for day, vals in sorted(daily.items()):
        month_key = (day.year, day.month)
        year_key = day.year
        
        for k in vals:
            monthly[month_key][k] += vals[k]
            yearly[year_key][k] += vals[k]
    
    # Write daily counters at end of each day (23:55 local)
    print("Writing daily counters...")
    for day, vals in sorted(daily.items()):
        end_of_day = datetime.combine(day, datetime.min.time(), tzinfo=LOCAL_TZ) + timedelta(hours=23, minutes=55)
        
        write_to_influx("rct_metrics", {
            "energy.e_dc_day[0]": vals['pdc_a'],
            "energy.e_dc_day[1]": vals['pdc_b'],
            "energy.e_grid_feed_day": vals['pgrid_feed'],
            "energy.e_grid_load_day": vals['pgrid_load'],
        }, timestamp=end_of_day)
        print(f"  {day}: PV_A={vals['pdc_a']:.1f} Wh, PV_B={vals['pdc_b']:.1f} Wh, Feed={vals['pgrid_feed']:.1f} Wh, Load={vals['pgrid_load']:.1f} Wh")
    
    # Write monthly counters at end of each month
    print("Writing monthly counters...")
    for (year, month), vals in sorted(monthly.items()):
        if month == 12:
            next_month = datetime(year + 1, 1, 1, tzinfo=LOCAL_TZ)
        else:
            next_month = datetime(year, month + 1, 1, tzinfo=LOCAL_TZ)
        end_of_month = next_month - timedelta(minutes=5)
        
        write_to_influx("rct_metrics", {
            "energy.e_dc_month[0]": vals['pdc_a'],
            "energy.e_dc_month[1]": vals['pdc_b'],
            "energy.e_grid_feed_month": vals['pgrid_feed'],
            "energy.e_grid_load_month": vals['pgrid_load'],
        }, timestamp=end_of_month)
        print(f"  {year}-{month:02d}: PV={vals['pdc_a']+vals['pdc_b']:.1f} Wh")
    
    # Write yearly counters at end of each year
    print("Writing yearly counters...")
    for year, vals in sorted(yearly.items()):
        end_of_year = datetime(year + 1, 1, 1, tzinfo=LOCAL_TZ) - timedelta(minutes=5)
        
        write_to_influx("rct_metrics", {
            "energy.e_dc_year[0]": vals['pdc_a'],
            "energy.e_dc_year[1]": vals['pdc_b'],
            "energy.e_grid_feed_year": vals['pgrid_feed'],
            "energy.e_grid_load_year": vals['pgrid_load'],
        }, timestamp=end_of_year)
        print(f"  {year}: PV={vals['pdc_a']+vals['pdc_b']:.1f} Wh")
    
    print("Import complete!")


if __name__ == '__main__':
    if len(sys.argv) < 2:
        print("Usage: python3 import_day_csv.py <csv_file>")
        sys.exit(1)
    
    import_csv(sys.argv[1])
