"""Release checks must distinguish discovery and skips from passed browser cases."""

from copy import deepcopy
from pathlib import Path
import runpy
import unittest

VERIFY = runpy.run_path(str(Path(__file__).resolve().parents[2] / 'scripts/verify-browser-suite.py'))['verify']


def report(*outcomes):
    specs = []
    for number, status in enumerate(outcomes):
        passed = status == 'passed'
        attempt = {'status': status, 'retry': 0, 'errors': []}
        test = {'projectId': 'chromium', 'status': 'expected' if passed else 'skipped',
                'expectedStatus': 'passed' if passed or not status else 'skipped',
                'results': [attempt] if status else []}
        specs.append({'title': 'case', 'id': str(number), 'ok': True,
                      'file': 'test.spec.js', 'tests': [test]})
    return {'suites': [{'title': 'file', 'suites': [{'title': 'group', 'specs': specs}]}],
            'errors': [], 'stats': {'expected': outcomes.count('passed'),
                                    'skipped': len(outcomes) - outcomes.count('passed'),
                                    'unexpected': 0, 'flaky': 0}}


class BrowserSuiteTest(unittest.TestCase):
    def test_complete_or_complementary(self):
        inventory = report(None, None)
        self.assertEqual(VERIFY(inventory, [report('passed', 'passed')]), 2)
        self.assertEqual(VERIFY(inventory, [report('passed', 'skipped'), report('skipped', 'passed')]), 2)

    def test_incomplete(self):
        inventory = report(None, None)
        for invalid in [report(), inventory, report('passed'), report('passed', 'passed', 'passed'),
                        report('passed', 'skipped'), report('passed', None)]:
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                VERIFY(inventory, [invalid])

    def test_same_count_different_cases(self):
        for change in [{'id': '0'}, {'id': '3'}, {'title': 'other'}, {'file': 'other.spec.js'}]:
            invalid = report('passed', 'passed')
            invalid['suites'][0]['suites'][0]['specs'][1].update(change)
            with self.subTest(change=change), self.assertRaises(ValueError):
                VERIFY(report(None, None), [invalid])

    def test_errors_cannot_be_masked_by_another_run(self):
        good = report('passed')
        for change in [{'retry': 1}, {'errors': ['error']}, {'status': 'failed'},
                       {'status': 'timedOut'}, {'status': 'interrupted'}, {'status': 'skipped'}]:
            invalid = deepcopy(good)
            test = invalid['suites'][0]['suites'][0]['specs'][0]['tests'][0]
            test['results'][0].update(change)
            with self.subTest(change=change), self.assertRaises(ValueError):
                VERIFY(report(None), [invalid, good])

    def test_runner_and_totals(self):
        for change in [{'errors': ['error']}, {'stats': {'unexpected': 1}},
                       {'stats': {'unexpected': 0, 'flaky': 1}}]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                VERIFY(report(None), [dict(report('passed'), **change)])
        run = report('passed')
        run['stats']['expected'] = 2
        with self.assertRaises(ValueError):
            VERIFY(report(None), [run])
