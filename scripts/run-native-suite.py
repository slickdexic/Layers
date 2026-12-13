"""Run the full Layers native suite in bounded PHP processes from a MediaWiki root."""
import argparse
from collections import Counter
from pathlib import Path
import os
import re
import runpy
import subprocess
import sys
import xml.etree.ElementTree as ET


def batches(listing, size):
    """Keep all methods and data sets of each class together in discovery order."""
    classes = {}
    for line in listing.splitlines():
        if line.startswith(' - '):
            name = line[3:]
            cls, sep, method = name.partition('::')
            if not sep or not method or not re.fullmatch(r'[\w\\]+', cls):
                raise ValueError(f'Unexpected PHPUnit test {name!r}')
            classes.setdefault(cls, []).append(name)
    if not classes or size < 1:
        raise ValueError('Need a nonempty PHPUnit 9 inventory and positive batch size')
    group = []
    for names in classes.values():
        if group and len(group) + len(names) > size:
            yield group
            group = []
        group.extend(names)
    yield group


def check_report(root, expected):
    # PHPUnit 9 lists test#0 and test"label" but expands these in JUnit.
    actual = Counter()
    for test in root.iter('testcase'):
        method = test.attrib['name'].replace(' with data set ', '', 1)
        actual[test.attrib['class'] + '::' + method] += 1
    wanted = Counter(expected)
    if actual != wanted or any(count != 1 for count in wanted.values()):
        raise ValueError(f'Inventory mismatch. Missing {list(wanted - actual)[:3]}, '
                         f'extra {list(actual - wanted)[:3]} or duplicate inventory')
    for tag in ('failure', 'error', 'warning'):
        if root.find(f'.//testcase/{tag}') is not None:
            raise ValueError(f'PHPUnit reported a {tag}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, help='New directory for logs and reports')
    parser.add_argument('--phpunit', default='vendor/bin/phpunit')
    parser.add_argument('--batch-size', type=int, default=400)
    args = parser.parse_args()
    scripts = Path(__file__).resolve().parent
    config = scripts.parent / 'tests/phpunit/core.xml'
    args.output.mkdir(parents=True)
    command = ['php', '-d', 'memory_limit=768M', args.phpunit,
               '--do-not-cache-result', '-c', str(config)]
    inventory = args.output / 'inventory.txt'
    with inventory.open('wb') as log:
        subprocess.run(command + ['--list-tests'], stdout=log, stderr=subprocess.STDOUT, check=True)
    groups = list(batches(inventory.read_text(encoding='utf-8'), args.batch_size))
    merged = ET.Element('testsuites')
    failed = False
    for index, names in enumerate(groups, 1):
        classes = dict.fromkeys(name.partition('::')[0] for name in names)
        pattern = '/^(?:' + '|'.join(map(re.escape, classes)) + ')::/'
        report = args.output / f'batch-{index}.xml'
        with report.with_suffix('.log').open('wb') as log:
            result = subprocess.run(command + ['--filter', pattern, '--log-junit', str(report)],
                                    stdout=log, stderr=subprocess.STDOUT)
        print(f'Batch {index}/{len(groups)} expected {len(names)}, exit {result.returncode}',
              flush=True)
        try:
            root = ET.parse(report).getroot()
            check_report(root, names)
            merged.extend(root.findall('testsuite'))
            if result.returncode:
                raise ValueError('Nonzero PHPUnit exit')
        except (OSError, ET.ParseError, ValueError, KeyError) as error:
            print(f'{report}: {error}', file=sys.stderr)
            failed = True
    if failed:
        return 1
    check_report(merged, [name for group in groups for name in group])
    combined = args.output / 'full.xml'
    ET.ElementTree(merged).write(combined, encoding='utf-8', xml_declaration=True)
    if os.getenv('LAYERS_REQUIRE_CARGO_FREE') == '1':
        runpy.run_path(str(scripts / 'verify-cargo-free.py'))['verify'](combined)
    print(f'{len(list(merged.iter("testcase")))} tests, '
          f'{len(list(merged.iter("skipped")))} skips. Review all skips in {combined}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
