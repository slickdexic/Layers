"""A complete hosted matrix requires every fixture-conditioned phase, not only the union."""

import json
from pathlib import Path
import runpy
import tempfile
import unittest

MATRIX = runpy.run_path(str(Path(__file__).resolve().parents[2] / 'scripts/verify-hosted-browser-matrix.py'))


def discovery_inventory():
    ordinary = {name for lane in MATRIX['LANES'].values() for files in lane.values() for name in files}
    provider = MATRIX['PROVIDER']
    specs = {name: [name] for name in ordinary}
    specs[provider.MEDIA] = [provider.RATE, *(f'ordinary-{index}' for index in range(10))]
    specs[provider.OPTIONAL] = [provider.GALLERY, provider.FORMS, provider.RETAINED, provider.ROW]
    for name in ('page-owned-archive-fields.spec.js', 'page-owned-cargo.spec.js', 'page-owned-search-pdf-gallery.spec.js'):
        specs[name] = [name]
    return {('chromium', name, name, title, f'{name}-{index}'): None
            for name, titles in specs.items() for index, title in enumerate(titles)}


def phase_report(selected, required):
    suites = {}
    for key in sorted(selected):
        project, name, parent, title, case_id = key
        passed = key in required
        result = 'passed' if passed else 'skipped'
        suites.setdefault(parent, []).append({'title': title, 'file': name, 'id': case_id, 'ok': True,
            'tests': [{'projectId': project, 'status': 'expected' if passed else 'skipped',
                       'expectedStatus': result, 'results': [{'status': result, 'retry': 0, 'errors': []}]}]})
    return {'suites': [{'title': parent, 'specs': specs} for parent, specs in suites.items()], 'errors': [],
            'stats': {'expected': len(required), 'skipped': len(selected - required), 'unexpected': 0, 'flaky': 0}}


def populate(root, inventory):
    for lane, phase, selected, required in MATRIX['matrix_requirements'](inventory):
        directory = root / lane
        directory.mkdir(exist_ok=True)
        (directory / (phase + '.json')).write_text(json.dumps(phase_report(selected, required)), encoding='utf-8')


class HostedBrowserMatrixTests(unittest.TestCase):
    def test_exact_complete_requirements_and_missing_redundant_lane(self):
        inventory = discovery_inventory()
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            populate(root, inventory)
            result = MATRIX['reconcile'](root, inventory)
            self.assertTrue(result['completeBrowserCoverage'])
            self.assertEqual(result['cleanPhases'], 36)
            (root / 'playwright-editor-results-1.47.2' / 'generic.json').unlink()
            result = MATRIX['reconcile'](root, inventory)
            self.assertFalse(result['completeBrowserCoverage'])
            self.assertEqual(result['distinctCleanPasses'], len(inventory))
            self.assertEqual(result['cleanPhases'], 35)

    def test_wrong_conditional_skip_and_duplicate_report_are_refused(self):
        inventory = discovery_inventory()
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            populate(root, inventory)
            lane = root / 'playwright-provider-results-1.47.2'
            selected, _ = MATRIX['PROVIDER'].expected(inventory, 'both')
            (lane / 'provider-both.json').write_text(json.dumps(phase_report(selected, selected)), encoding='utf-8')
            self.assertFalse(MATRIX['reconcile'](root, inventory)['completeBrowserCoverage'])
            duplicate = root / 'playwright-smoke-results' / 'duplicate'
            duplicate.mkdir()
            (duplicate / 'smoke.json').write_text('{}', encoding='utf-8')
            self.assertEqual(MATRIX['reconcile'](root, inventory)['cleanPhases'], 34)

    def test_unassigned_new_spec_requires_an_explicit_fixture(self):
        inventory = discovery_inventory()
        inventory[('chromium', 'unassigned.spec.js', 'unassigned.spec.js', 'new', 'new-id')] = None
        with self.assertRaisesRegex(ValueError, 'does not cover every'):
            MATRIX['matrix_requirements'](inventory)

    def test_native_runtime_provenance_is_exact_for_all_lanes(self):
        commit, package = 'a' * 40, 'b' * 64
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            smoke = root / 'playwright-smoke-results'
            smoke.mkdir()
            (smoke / 'layers-e2e-smoke-commit.txt').write_text(commit + '\n', encoding='utf-8')
            for core, (parser, archive) in MATRIX['CORE_ARCHIVES'].items():
                witnesses = ['playwright-fixture-witnesses-' + core, 'playwright-provider-witnesses-' + core]
                if core == '1.44.3':
                    witnesses += ['playwright-history-copy-results-' + core, 'playwright-reader-qualification-results-' + core]
                for name in witnesses:
                    directory = root / name
                    directory.mkdir()
                    (directory / 'layers-e2e-runtime.txt').write_text(f'event_commit={commit}\ncore_archive={archive}\n'
                        f'parser={parser}\nlayers_package_sha256={package}\n', encoding='utf-8')
            self.assertEqual(MATRIX['runtime_identity'](root, commit), package)
            manifest = root / 'playwright-fixture-witnesses-1.47.2' / 'layers-e2e-runtime.txt'
            original = manifest.read_text(encoding='utf-8')
            manifest.write_text(original.replace(package, 'c' * 64), encoding='utf-8')
            with self.assertRaisesRegex(ValueError, 'different extension package'):
                MATRIX['runtime_identity'](root, commit)
            manifest.write_text(original.replace(commit, 'd' * 40), encoding='utf-8')
            with self.assertRaisesRegex(ValueError, 'runtime identity differs'):
                MATRIX['runtime_identity'](root, commit)
