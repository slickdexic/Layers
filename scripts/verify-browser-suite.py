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


def verify(listing, runs):
    inventory = cases(listing)
    if any(test['results'] for test in inventory.values()):
        raise ValueError('Discovery must come from --list')
    remaining = set(inventory)
    for run in runs:
        actual = cases(run)
        if actual.keys() != inventory.keys():
            raise ValueError(f'Inventory mismatch. Missing {len(inventory.keys() - actual.keys())}, '
                             f'extra {len(actual.keys() - inventory.keys())}')
        passed = 0
        for key, test in actual.items():
            results = test['results']
            if len(results) != 1 or results[0]['retry'] != 0 or results[0]['errors']:
                raise ValueError('Missing, retried or errored attempt ' + str(key))
            outcome = (test['status'], test['expectedStatus'], results[0]['status'])
            if outcome == ('expected', 'passed', 'passed'):
                passed += 1
                remaining.discard(key)
            elif outcome != ('skipped', 'skipped', 'skipped'):
                raise ValueError('Incomplete or unsuccessful attempt ' + str(key))
        if not passed or passed != run['stats']['expected']:
            raise ValueError('No passes or inconsistent pass count')
    if remaining:
        examples = [' / '.join(key[:-1]) for key in sorted(remaining)[:5]]
        raise ValueError(f'{len(remaining)} cases never passed. ' + '\n'.join(examples))
    return len(inventory)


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
    args = parser.parse_args()
    try:
        count = verify(discover(), (json.loads(path.read_text(encoding='utf-8')) for path in args.reports))
    except (OSError, subprocess.CalledProcessError, KeyError, TypeError, ValueError) as error:
        print('Browser coverage refused:', error, file=sys.stderr)
        return 1
    print(f'Every discovered browser case passed at least once ({count} cases, {len(args.reports)} runs).')
    return 0


if __name__ == '__main__':
    sys.exit(main())
