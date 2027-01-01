"""Offline checks for full MediaWiki suite discovery and reporting (OPS-3)."""
from pathlib import Path
import runpy
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET


RUNNER = runpy.run_path(str(Path(__file__).resolve().parents[2] / 'scripts/run-native-suite.py'))
batches = RUNNER['batches']
check_report = RUNNER['check_report']
CASES = [r'Example\A::testCase#0', r'Example\A::testCase"named value"', r'Example\B::testOther']
LISTING = 'Available test(s):\n' + ''.join(f' - {name}\n' for name in CASES)


def report():
    return ET.fromstring(r"""
        <testsuites><testsuite>
            <testcase class="Example\A" name="testCase with data set #0" assertions="1"/>
            <testcase class="Example\A" name='testCase with data set "named value"' assertions="2"/>
            <testcase class="Example\B" name="testOther" assertions="1"/>
        </testsuite></testsuites>""")


class NativeSuiteTest(unittest.TestCase):
    def test_class_and_data_sets_stay_together(self):
        self.assertEqual(list(batches(LISTING, 1)), [CASES[:2], CASES[2:]])
        check_report(report(), CASES)

    def test_invalid_discovery(self):
        for listing, size in [('', 10), (' - noMethod', 10), (LISTING, 0)]:
            with self.subTest(listing=listing), self.assertRaises(ValueError):
                list(batches(listing, size))

    def test_missing_extra_and_duplicate(self):
        for names in (CASES[:-1], CASES + ['unexpected'], CASES + [CASES[0]]):
            with self.subTest(names=names), self.assertRaises(ValueError):
                check_report(report(), names)
        root = report()
        root[0].append(root[0][0])
        with self.assertRaises(ValueError):
            check_report(root, CASES + [CASES[0]])

    def test_failures_are_fatal(self):
        for tag in ('warning', 'failure', 'error'):
            root = report()
            ET.SubElement(root[0][1], tag)
            with self.subTest(tag=tag), self.assertRaises(ValueError):
                check_report(root, CASES)

    def test_runner_preserves_skips_and_checks_exit_and_cargo_guard(self):
        def phpunit(command, stdout, **kwargs):
            if '--list-tests' in command:
                stdout.write(LISTING.encode())
            else:
                root = report()
                ET.SubElement(root[0][2], 'skipped')
                ET.ElementTree(root).write(command[-1])
            return subprocess.CompletedProcess(command, exit_code)

        for exit_code, guard in ((0, '0'), (1, '0'), (0, '1')):
            with self.subTest(exit_code=exit_code, guard=guard), tempfile.TemporaryDirectory() as tmp:
                out = Path(tmp) / 'new'
                with patch.object(sys, 'argv', ['run-native-suite.py', str(out)]), \
                        patch.dict('os.environ', {'LAYERS_REQUIRE_CARGO_FREE': guard}), \
                        patch('subprocess.run', side_effect=phpunit), \
                        patch('sys.stdout'), patch('sys.stderr'):
                    if guard == '1':
                        with self.assertRaisesRegex(ValueError, 'Missing required cases'):
                            RUNNER['main']()
                    else:
                        self.assertEqual(RUNNER['main'](), exit_code)
                        if exit_code:
                            self.assertFalse((out / 'full.xml').exists())
                        else:
                            self.assertEqual(len(ET.parse(out / 'full.xml').findall('.//skipped')), 1)

    def test_required_native_parsoid_cases_are_selected_and_cannot_skip(self):
        project = Path(__file__).resolve().parents[2]
        guard = runpy.run_path(str(project / 'scripts/verify-cargo-free.py'))
        selection = ET.parse(project / 'tests/phpunit/ci-native-parsoid.xml')
        files = [node.text for node in selection.iter('file')]
        self.assertEqual(len(files), len(set(files)))
        suite = ET.Element('testsuite')
        required = guard['REQUIRED_PARSOID']
        for cls, name in sorted(required):
            self.assertIn(f'core/{cls}.php', files)
            ET.SubElement(suite, 'testcase', {
                'class': 'MediaWiki\\Extension\\Layers\\Tests\\Core\\' + cls,
                'name': name,
                'assertions': '1',
            })
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'native-parsoid.xml'
            report = ET.ElementTree(suite)
            report.write(path)
            guard['verify'](path, required)
            ET.SubElement(suite[0], 'skipped')
            report.write(path)
            with self.assertRaisesRegex(ValueError, 'Required case did not pass'):
                guard['verify'](path, required)

    def test_cargo_free_guard_requires_exact_named_legacy_source_preview(self):
        project = Path(__file__).resolve().parents[2]
        guard = runpy.run_path(str(project / 'scripts/verify-cargo-free.py'))
        cls = 'PageFormsPreviewTest'
        base = 'testPreviewRequiresTheVerifiedBaseEvenWhenOnlyLayersChanged'
        legacy = base + ' with data set "legacy"'
        native = base + ' with data set "native source"'
        required = {(cls, legacy)}
        self.assertIn((cls, legacy), guard['REQUIRED'])
        self.assertNotIn((cls, base), guard['REQUIRED'])
        suite = ET.Element('testsuite')
        namespace = 'MediaWiki\\Extension\\Layers\\Tests\\Core\\'
        source_case = ET.SubElement(suite, 'testcase', {
            'class': namespace + cls, 'name': legacy, 'assertions': '14',
        })
        native_case = ET.SubElement(suite, 'testcase', {
            'class': namespace + cls, 'name': native, 'assertions': '0',
        })
        ET.SubElement(native_case, 'skipped')
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'legacy-preview.xml'
            report = ET.ElementTree(suite)
            report.write(path)
            guard['verify'](path, required)
            ET.SubElement(source_case, 'error')
            report.write(path)
            with self.assertRaisesRegex(ValueError, 'Required case did not pass.*legacy'):
                guard['verify'](path, required)
            suite.remove(source_case)
            report.write(path)
            with self.assertRaisesRegex(ValueError, 'Missing required cases.*legacy'):
                guard['verify'](path, required)

    def test_required_cargo_free_cases_are_selected_and_cannot_skip(self):
        project = Path(__file__).resolve().parents[2]
        guard = runpy.run_path(str(project / 'scripts/verify-cargo-free.py'))
        selection = ET.parse(project / 'tests/phpunit/ci-native.xml')
        selected = [node.text for node in selection.iter('file')]
        files = set(selected)
        self.assertEqual(len(selected), len(files), 'A native class is selected twice')
        suite = ET.Element('testsuite')
        for cls, name in sorted(guard['REQUIRED']):
            self.assertIn(f'core/{cls}.php', files)
            ET.SubElement(suite, 'testcase', {
                'class': 'MediaWiki\\Extension\\Layers\\Tests\\Core\\' + cls,
                'name': name,
                'assertions': '1',
            })
        self.assertTrue(any(case.get('class').endswith('\\SharedLayerHistoryTest') for case in suite))
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'required.xml'
            report = ET.ElementTree(suite)
            report.write(path)
            guard['verify'](path)
            for case in list(suite):
                with self.subTest(name=case.get('name')):
                    skip = ET.SubElement(case, 'skipped')
                    report.write(path)
                    with self.assertRaisesRegex(ValueError, 'Required case did not pass'):
                        guard['verify'](path)
                    case.remove(skip)
                    case.set('assertions', '0')
                    report.write(path)
                    with self.assertRaisesRegex(ValueError, 'Required case did not pass'):
                        guard['verify'](path)
                    case.set('assertions', '1')
                    suite.append(case)
                    report.write(path)
                    with self.assertRaisesRegex(ValueError, 'Duplicate required case'):
                        guard['verify'](path)
                    suite.remove(case)
                    suite.remove(case)
                    report.write(path)
                    with self.assertRaisesRegex(ValueError, 'Missing required cases'):
                        guard['verify'](path)
                    suite.append(case)
