#!/usr/bin/env python3
"""Reconcile complete Playwright JSON runs with fresh unfiltered discovery (OPS-3/4)."""

import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def cases(report):
    """Key each test by its Playwright ID, project and readable location."""
    if report['errors'] or report['stats']['unexpected'] or report['stats']['flaky']:
        raise ValueError('Playwright reported failures, flaky tests or runner errors')
    found = {}

    def visit(suite, parents):
        for spec in suite.get('specs', []):
            if not spec['ok'] or not spec['tests']:
                raise ValueError('Invalid spec in ' + spec['file'])
            for test in spec['tests']:
                key = (test['projectId'], spec['file'], *parents, spec['title'], spec['id'])
                if key in found:
                    raise ValueError('Duplicate browser case ' + str(key))
                found[key] = test
        for child in suite.get('suites', []):
            visit(child, (*parents, child['title']))

    visit(report, ())
    if not found or len(found) != report['stats']['expected'] + report['stats']['skipped']:
        raise ValueError('Empty inventory or inconsistent Playwright totals')
    return found


def discovery_cases(listing):
    inventory = cases(listing)
    if any(test['results'] for test in inventory.values()):
        raise ValueError('Discovery must come from --list')
    return inventory


def passed_cases(run, expected):
    actual = cases(run)
    if actual.keys() != expected:
        raise ValueError(f'Inventory mismatch. Missing {len(expected - actual.keys())}, '
                         f'extra {len(actual.keys() - expected)}')
    passed = set()
    for key, test in actual.items():
        results = test['results']
        if len(results) != 1 or results[0]['retry'] != 0 or results[0]['errors']:
            raise ValueError('Missing, retried or errored attempt ' + str(key))
        outcome = (test['status'], test['expectedStatus'], results[0]['status'])
        if outcome == ('expected', 'passed', 'passed'):
            passed.add(key)
        elif outcome != ('skipped', 'skipped', 'skipped'):
            raise ValueError('Incomplete or unsuccessful attempt ' + str(key))
    if not passed or len(passed) != run['stats']['expected']:
        raise ValueError('No passes or inconsistent pass count')
    return passed


def verify(listing, runs):
    inventory = discovery_cases(listing)
    expected = set(inventory)
    remaining = set(expected)
    for run in runs:
        remaining.difference_update(passed_cases(run, expected))
    if remaining:
        examples = [' / '.join(key[:-1]) for key in sorted(remaining)[:5]]
        raise ValueError(f'{len(remaining)} cases never passed. ' + '\n'.join(examples))
    return len(inventory)


def verify_selection(listing, run, required_files):
    """Require all cases in named spec files; this is not full reconciliation."""
    inventory = discovery_cases(listing)
    files = set(required_files)
    available = {key[1] for key in inventory}
    if not files or len(files) != len(required_files) or not files.issubset(available):
        raise ValueError('Required spec files must be unique, known names from unfiltered discovery')
    selected = {key for key in inventory if key[1] in files}
    passed = passed_cases(run, selected)
    if passed != selected:
        raise ValueError(f'{len(selected - passed)} required selected cases did not pass')
    return len(passed), len(inventory)


def discover():
    # Do not accept a caller-supplied filtered list as the release baseline.
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / 'inventory.json'
        env = dict(os.environ, PLAYWRIGHT_JSON_OUTPUT_FILE=str(path), CI='1')
        subprocess.run(['node', 'node_modules/@playwright/test/cli.js', 'test', '--list',
                        '--workers=1', '--retries=0', '--reporter=json'],
                       cwd=ROOT, env=env, stdout=subprocess.DEVNULL, check=True)
        return json.loads(path.read_text(encoding='utf-8'))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('reports', type=Path, nargs='+', help='Complete JSON runs from this checkout')
    parser.add_argument('--required-file', action='append', default=[],
                        help='Require every case in this spec file in one selected-phase report; repeat for each file')
    args = parser.parse_args()
    try:
        listing = discover()
        runs = [json.loads(path.read_text(encoding='utf-8')) for path in args.reports]
        if args.required_file:
            if len(runs) != 1:
                raise ValueError('Selected-phase verification requires one actual JSON report')
            count, total = verify_selection(listing, runs[0], args.required_file)
        else:
            count = verify(listing, runs)
    except (OSError, subprocess.CalledProcessError, KeyError, TypeError, ValueError) as error:
        print('Browser coverage refused:', error, file=sys.stderr)
        return 1
    if args.required_file:
        print(f'Every required selected browser case passed ({count} of {total} discovered cases).')
    else:
        print(f'Every discovered browser case passed at least once ({count} cases, {len(args.reports)} runs).')
    return 0


if __name__ == '__main__':
    sys.exit(main())
