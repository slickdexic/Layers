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
