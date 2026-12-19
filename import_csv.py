#!/usr/bin/env python3
"""
Import RCT Power CSV export into InfluxDB as daily/monthly/yearly energy counters.
CSV format: semicolon-separated, comma decimal separator, German date format (DD.MM.YYYY HH:MM)
Writes counter values at end of each period (matching API expectations).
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

# Column indices from CSV
COL_DATE = 0
COL_PDC_A = 1      # Pdc A [W]
COL_PDC_B = 2      # Pdc B [W]
COL_PDC = 3        # Pdc [W] (total)
COL_PAC = 9        # Pac [W] (total AC)
COL_PGRID_FEED = 21  # Pgrid feed [W]
COL_PGRID_LOAD = 22  # Pgrid load [W]
COL_PLOAD = 20       # Pload [W] (house consumption)

# Interval is 5 minutes = 300 seconds = 300/3600 = 1/12 hour
INTERVAL_HOURS = 5/60  # 5 minutes in hours


def parse_de_float(s):
    """Parse German float (comma as decimal separator)."""
    return float(s.replace(',', '.'))


def parse_csv_date(s):
    """Parse DD.MM.YYYY HH:MM format."""
    return datetime.strptime(s, "%d.%m.%Y %H:%M").replace(tzinfo=LOCAL_TZ)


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
    """Import CSV and write energy counters to InfluxDB."""
    print(f"Reading {csv_path}...")
    
    # Accumulate daily energy sums
    daily = defaultdict(lambda: {
        'pdc_a': 0.0,
        'pdc_b': 0.0,
        'pdc_total': 0.0,
        'pgrid_feed': 0.0,
        'pgrid_load': 0.0,
        'pload': 0.0,
    })
    
    with open(csv_path, 'r', encoding='utf-8') as f:
        reader = csv.reader(f, delimiter=';')
        header = next(reader)  # Skip header
        print(f"Columns: {header}")
        
        for row in reader:
            if len(row) < max(COL_PGRID_LOAD, COL_PLOAD) + 1:
                continue
            
            try:
                dt = parse_csv_date(row[COL_DATE])
                day_key = dt.date()
                
                # Convert power (W) to energy (Wh) for 5-min interval
                pdc_a = parse_de_float(row[COL_PDC_A]) * INTERVAL_HOURS
                pdc_b = parse_de_float(row[COL_PDC_B]) * INTERVAL_HOURS
                pdc_total = parse_de_float(row[COL_PDC]) * INTERVAL_HOURS
                pgrid_feed = parse_de_float(row[COL_PGRID_FEED]) * INTERVAL_HOURS
                pgrid_load = parse_de_float(row[COL_PGRID_LOAD]) * INTERVAL_HOURS
                pload = parse_de_float(row[COL_PLOAD]) * INTERVAL_HOURS
                
                daily[day_key]['pdc_a'] += pdc_a
                daily[day_key]['pdc_b'] += pdc_b
                daily[day_key]['pdc_total'] += pdc_total
                daily[day_key]['pgrid_feed'] += pgrid_feed
                daily[day_key]['pgrid_load'] += pgrid_load
                daily[day_key]['pload'] += pload
                
            except (ValueError, IndexError) as e:
                print(f"Parse error on row: {row[:3]} - {e}")
                continue
    
    print(f"Found {len(daily)} days of data")
    
    # Accumulate monthly and yearly
    monthly = defaultdict(lambda: {
        'pdc_a': 0.0, 'pdc_b': 0.0, 'pdc_total': 0.0,
        'pgrid_feed': 0.0, 'pgrid_load': 0.0, 'pload': 0.0,
    })
    yearly = defaultdict(lambda: {
        'pdc_a': 0.0, 'pdc_b': 0.0, 'pdc_total': 0.0,
        'pgrid_feed': 0.0, 'pgrid_load': 0.0, 'pload': 0.0,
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
    
    # Write monthly counters at end of each month
    print("Writing monthly counters...")
    for (year, month), vals in sorted(monthly.items()):
        # Last day of month at 23:55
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
        print(f"  {year}-{month:02d}: PV={vals['pdc_total']:.1f} Wh")
    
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
        print(f"  {year}: PV={vals['pdc_total']:.1f} Wh")
    
    print("Import complete!")


if __name__ == '__main__':
    if len(sys.argv) < 2:
        print("Usage: python3 import_csv.py <csv_file>")
        sys.exit(1)
    
    import_csv(sys.argv[1])
