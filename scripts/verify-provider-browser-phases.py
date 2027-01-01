#!/usr/bin/env python3
"""Verify actual provider-conditioned reports against fresh unfiltered inventory."""
import argparse
import importlib.util
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
MODULE = importlib.util.spec_from_file_location('layers_browser_inventory', ROOT / 'scripts/verify-browser-suite.py')
BROWSER = importlib.util.module_from_spec(MODULE)
MODULE.loader.exec_module(BROWSER)

MEDIA = 'page-owned-media-fields.spec.js'
OPTIONAL = 'page-owned-optional-fields.spec.js'
RATE = 'PDF creation limit preserves both unsaved pages and allows a same-tab retry'
GALLERY = 'Cargo gallery choices follow each row and keep live and revision fields separate'
FORMS = 'Page Forms reorders live image and PDF fields without publishing draft values'
RETAINED = 'retained gallery owner after Cargo removal keeps only native fields and unresolved tokens'
ROW = 'a removed Cargo row, explicit blank and unknown token remain distinct on a fresh render'
PHASES = ('native', 'rate', 'archive', 'both', 'cargoonly', 'forms-only', 'neither', 'cargo-report', 'search')


def file_cases(inventory, name):
    return {key for key in inventory if key[1] == name}


def by_title(keys, *names):
    result = {key for key in keys if key[-2] in names}
    if len(result) != len(names):
        raise ValueError('Missing or duplicate exact provider-conditioned test title')
    return result


def expected(inventory, phase):
    media = file_cases(inventory, MEDIA)
    optional = file_cases(inventory, OPTIONAL)
    archive = file_cases(inventory, 'page-owned-archive-fields.spec.js')
    cargo = file_cases(inventory, 'page-owned-cargo.spec.js')
    search = file_cases(inventory, 'page-owned-search-pdf-gallery.spec.js')
    if tuple(map(len, (media, optional, archive, cargo, search))) != (11, 4, 1, 1, 1):
        raise ValueError('Unexpected provider/media discovery inventory')
    rate = by_title(media, RATE)
    options = {
        'native': (media - rate, media - rate), 'rate': (rate, rate),
        'archive': (archive, archive),
        'both': (optional, by_title(optional, GALLERY, FORMS, ROW)),
        'cargoonly': (optional, by_title(optional, GALLERY, ROW)),
        'forms-only': (optional, by_title(optional, FORMS, RETAINED)),
        'neither': (optional, by_title(optional, RETAINED)),
        'cargo-report': (cargo, cargo), 'search': (search, search),
    }
    return options[phase]


def verify(inventory, report, phase):
    selected, required = expected(inventory, phase)
    passed = BROWSER.passed_cases(report, selected)
    if passed != required:
        raise ValueError(f'{phase}: actual provider-conditioned pass set did not match exact prerequisites')
    return passed


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--phase', choices=PHASES)
    parser.add_argument('reports', nargs='+', type=Path)
    args = parser.parse_args()
    try:
        inventory = BROWSER.discovery_cases(BROWSER.discover())
        if args.phase:
            if len(args.reports) != 1:
                raise ValueError('One actual report is required for a provider phase')
            passed = verify(inventory, json.loads(args.reports[0].read_text(encoding='utf-8')), args.phase)
            print(f'Provider phase {args.phase}: {len(passed)} required actual passes')
        else:
            paths = {p.stem: p for p in args.reports}
            required = {'provider-' + p for p in PHASES}
            if set(paths) != required or len(paths) != len(args.reports):
                raise ValueError('Supply each of the nine distinct actual provider reports')
            passed = set()
            for phase in PHASES:
                passed.update(verify(inventory, json.loads(paths['provider-' + phase].read_text(encoding='utf-8')), phase))
            if len(passed) != 18:
                raise ValueError('The complementary union did not cover all 17 provider/media cases and search')
            print('Provider/media complementary union: 17 actual passing cases; independent search: 1. Full unfiltered release reconciliation remains separate.')
    except (OSError, KeyError, TypeError, ValueError) as error:
        print('Provider browser coverage refused:', error, file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
