#!/usr/bin/env python3
"""Reconcile the complete hosted browser matrix against fresh unfiltered discovery."""

import argparse
import importlib.util
import json
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]


def load(name, filename):
    spec = importlib.util.spec_from_file_location(name, ROOT / 'scripts' / filename)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


BROWSER = load('hosted_browser_inventory', 'verify-browser-suite.py')
PROVIDER = load('hosted_provider_inventory', 'verify-provider-browser-phases.py')

COMMON = {
    'reader': ['diagram-links.spec.js', 'page-owned-rendering.spec.js'],
    'editor': ['editor.spec.js'],
    'accessibility': ['editor-accessibility.spec.js'],
    'viewport': ['editor-viewport-touch.spec.js'],
    'generic': ['keyboard.spec.js', 'layer-groups.spec.js', 'properties.spec.js', 'transforms.spec.js',
                'shape-library.spec.js', 'emoji-picker.spec.js'],
}
HISTORY = [name + '.spec.js' for name in (
    'page-owned-workflow', 'page-owned-summary', 'page-owned-history-tools', 'page-owned-diff-restore',
    'page-owned-refusal-message', 'page-owned-binding', 'page-owned-file-binding', 'page-owned-named-embeds',
    'page-owned-rename', 'page-owned-fields', 'page-owned-create', 'page-owned-default-on',
    'page-owned-journey-drawing-tools', 'page-owned-journey-layer-types', 'page-owned-journey-properties',
    'page-owned-journey-move', 'page-owned-adoption', 'page-owned-file-adoption', 'page-owned-journey-acceptance',
    'page-owned-copy', 'page-owned-copy-from-list')]
LANES = {
    'playwright-smoke-results': {'smoke': ['smoke.spec.js', 'modules.spec.js', 'opacity-controls.spec.js']},
    'playwright-editor-results-1.44.3': {**COMMON, 'pdf-restore': ['pdf-history-restore.spec.js'],
        'migration': ['migration-fixtures.spec.js', 'shown-set-search.spec.js', 'bare-names-after-migration.spec.js']},
    'playwright-editor-results-1.47.2': COMMON,
    'playwright-history-copy-results-1.44.3': {'history-copy': HISTORY},
    'playwright-reader-qualification-results-1.44.3': {
        'named': ['named-sets.spec.js'], 'a11y-pre': ['accessibility.spec.js'],
        'a11y-post': ['accessibility.spec.js'], 'scoped': ['page-owned-scoped-identity.spec.js']},
}
CORE_ARCHIVES = {
    '1.44.3': ('legacy', '581cc1f7ed9f8e302e38eacea74cc63ff9f2ed5d8412f3920e7d7118351832ff'),
    '1.47.2': ('parsoid', '9fd4405e6bd85611dbf77c54863d5fe1c41980258a436ed1770b04c862ff8a87'),
}


def matrix_requirements(inventory):
    """Every selected case and allowed provider-specific skip is explicitly prescribed."""
    requirements = []
    for lane, phases in LANES.items():
        for phase, files in phases.items():
            selected = {key for key in inventory if key[1] in files}
            if {key[1] for key in selected} != set(files):
                raise ValueError(f'{lane}/{phase}: required spec is missing from discovery')
            requirements.append((lane, phase, selected, selected))
    for core in CORE_ARCHIVES:
        for phase in PROVIDER.PHASES:
            selected, required = PROVIDER.expected(inventory, phase)
            requirements.append(('playwright-provider-results-' + core, 'provider-' + phase, selected, required))
    if len(requirements) != 36 or set().union(*(item[3] for item in requirements)) != set(inventory):
        raise ValueError('The hosted matrix does not cover every fresh unfiltered browser case')
    return requirements


def unique_file(directory, name):
    matches = list(directory.rglob(name))
    if len(matches) != 1 or not matches[0].is_file() or not matches[0].resolve().is_relative_to(directory.resolve()):
        raise ValueError(f'{directory.name}: missing or ambiguous {name}')
    return matches[0]


def runtime_identity(root, commit):
    """Require the same exact reviewed event and runtime package in every native lane."""
    smoke = unique_file(root / 'playwright-smoke-results', 'layers-e2e-smoke-commit.txt')
    if smoke.read_text(encoding='utf-8').strip() != commit:
        raise ValueError('Offline smoke event does not match the reviewed public commit')
    packages = set()
    for core, (parser, archive) in CORE_ARCHIVES.items():
        witnesses = ['playwright-fixture-witnesses-' + core, 'playwright-provider-witnesses-' + core]
        if core == '1.44.3':
            witnesses += ['playwright-history-copy-results-' + core, 'playwright-reader-qualification-results-' + core]
        for witness in witnesses:
            fields = {}
            runtime = unique_file(root / witness, 'layers-e2e-runtime.txt')
            for line in runtime.read_text(encoding='utf-8').splitlines():
                key, sep, value = line.partition('=')
                if key in ('event_commit', 'core_archive', 'parser', 'layers_package_sha256'):
                    if not sep or key in fields:
                        raise ValueError(f'{witness}: duplicate or invalid runtime field')
                    fields[key] = value
            if (fields.get('event_commit') != commit or fields.get('core_archive') != archive or
                    fields.get('parser') != parser or not re.fullmatch('[a-f0-9]{64}', fields.get('layers_package_sha256', ''))):
                raise ValueError(f'{witness}: native runtime identity differs from the exact reviewed candidate')
            packages.add(fields['layers_package_sha256'])
    if len(packages) != 1:
        raise ValueError('Native browser lanes used different extension package hashes')
    return packages.pop()


def reconcile(root, inventory):
    requirements = matrix_requirements(inventory)
    result = []
    passed = set()
    for lane, phase, selected, required in requirements:
        outcome = {'lane': lane, 'phase': phase, 'selected': len(selected), 'required': len(required)}
        try:
            report = json.loads(unique_file(root / lane, phase + '.json').read_text(encoding='utf-8'))
            actual = BROWSER.passed_cases(report, selected)
            if actual != required:
                raise ValueError('Actual passed or skipped cases differ from the required condition')
            passed.update(actual)
            outcome.update(status='clean-selected', passed=len(actual))
        except (OSError, ValueError, KeyError, TypeError) as error:
            outcome.update(status='refused', reason=str(error))
        result.append(outcome)
    return {'distinctDiscovered': len(inventory), 'distinctCleanPasses': len(passed),
            'requiredPhases': len(result), 'cleanPhases': sum(item['status'] == 'clean-selected' for item in result),
            'completeBrowserCoverage': passed == set(inventory) and all(item['status'] == 'clean-selected' for item in result),
            'independentFixtureAndAcceptanceProofRequired': True, 'phases': result}


def checkout_identity(commit):
    """Use the exact public source or its locally available documentation-only equivalent."""
    def git(*args):
        return subprocess.check_output(['git', '-C', str(ROOT), '-c', 'core.fsmonitor=false', *args], text=True).strip()
    if not re.fullmatch('[a-f0-9]{40}', commit) or git('cat-file', '-t', commit) != 'commit':
        raise ValueError('Expected a locally available reviewed public commit')
    if git('status', '--porcelain'):
        raise ValueError('Release inventory needs a clean exact checkout')
    local = git('rev-parse', 'HEAD')
    for name in git('diff', '--name-only', local, commit).splitlines():
        if Path(name).suffix.lower() not in ('.md', '.mediawiki'):
            raise ValueError('The inventory checkout differs from the reviewed public source outside documentation')
    return local


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('artifacts', type=Path)
    parser.add_argument('--commit', required=True, help='Reviewed public event commit')
    parser.add_argument('--receipt', type=Path, help='Write the exact coverage result')
    args = parser.parse_args()
    try:
        local = checkout_identity(args.commit)
        package = runtime_identity(args.artifacts, args.commit)
        inventory = BROWSER.discovery_cases(BROWSER.discover())
        result = {'publicCommit': args.commit, 'inventoryCommit': local, 'nativeLanePackageSha256': package,
                  **reconcile(args.artifacts, inventory)}
        if args.receipt:
            args.receipt.write_text(json.dumps(result, indent=2) + '\n', encoding='utf-8')
        print(json.dumps({key: value for key, value in result.items() if key != 'phases'}, indent=2))
        return int(not result['completeBrowserCoverage'])
    except (OSError, subprocess.CalledProcessError, ValueError, KeyError, TypeError) as error:
        print('Complete hosted browser coverage refused:', error, file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
