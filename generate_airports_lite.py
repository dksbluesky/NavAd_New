"""Derive compact airport positions, elevation, and true runway headings."""
import csv
import json
from pathlib import Path

ROOT = Path(__file__).parent
REQUIRED = {'airport_ident', 'closed', 'le_ident', 'he_ident', 'le_heading_degT',
            'he_heading_degT', 'le_elevation_ft', 'he_elevation_ft',
            'le_latitude_deg', 'le_longitude_deg', 'he_latitude_deg',
            'he_longitude_deg'}

def number(value):
    try:
        return float(value) if value else None
    except ValueError:
        return None

with (ROOT / 'runways.csv').open(encoding='utf-8-sig', newline='') as source:
    rows = csv.DictReader(source)
    missing = REQUIRED - set(rows.fieldnames or [])
    if missing:
        raise SystemExit(f'runways.csv missing columns: {sorted(missing)}; present: {rows.fieldnames}')
    wanted = {airport['code']: set(airport['runways'])
              for airport in json.loads((ROOT / 'database.json').read_text(encoding='utf-8'))}
    output = {code: {'lat': None, 'lon': None, 'elevation_ft': None, 'runways': {}}
              for code in wanted}
    samples = {code: {'positions': [], 'elevations': []} for code in wanted}
    for row in rows:
        code = row['airport_ident']
        if code not in wanted or row['closed'] == '1':
            continue
        for end in ('le', 'he'):
            ident = row[f'{end}_ident']
            if ident not in wanted[code]:
                continue
            heading = number(row[f'{end}_heading_degT'])
            lat = number(row[f'{end}_latitude_deg'])
            lon = number(row[f'{end}_longitude_deg'])
            elevation = number(row[f'{end}_elevation_ft'])
            if heading is not None:
                output[code]['runways'][ident] = round(heading % 360, 2)
            if lat is not None and lon is not None:
                samples[code]['positions'].append((lat, lon))
            if elevation is not None:
                samples[code]['elevations'].append(elevation)

for code, sample in samples.items():
    if sample['positions']:
        output[code]['lat'] = round(sum(p[0] for p in sample['positions']) / len(sample['positions']), 6)
        output[code]['lon'] = round(sum(p[1] for p in sample['positions']) / len(sample['positions']), 6)
    if sample['elevations']:
        output[code]['elevation_ft'] = round(sum(sample['elevations']) / len(sample['elevations']))

(ROOT / 'airports-lite.json').write_text(json.dumps(output, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print('airports:', len(output), 'with positions:', sum(v['lat'] is not None for v in output.values()),
      'with elevation:', sum(v['elevation_ft'] is not None for v in output.values()),
      'with headings:', sum(bool(v['runways']) for v in output.values()))
for code in ('RCTP', 'KNZY', 'KNKX', 'RCNN'):
    print(code, output[code])
