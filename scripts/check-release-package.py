#!/usr/bin/env python3
"""Build the reviewed commit and verify its extracted runtime assets (OPS-3)."""

import hashlib
from pathlib import Path
import runpy
import subprocess
import sys
import tarfile
import tempfile


ROOT = Path(__file__).resolve().parents[1]


def verify(commit, archive, receipt):
    if receipt['commit'] != commit:
        raise ValueError('Package commit does not match the selected SHA')
    with archive.open('rb') as stream:
        if hashlib.file_digest(stream, 'sha256').hexdigest() != receipt['sha256']:
            raise ValueError('Package SHA-256 mismatch')
    with tarfile.open(archive) as source:
        files = [item.name for item in source if item.isfile()]
        if not files or len(files) != receipt['included_files'] or len(set(files)) != len(files):
            raise ValueError('Missing or duplicate package members')
        source.extractall(archive.parent, filter='data')
    root = archive.parent / 'Layers'
    expected = subprocess.check_output(['git', '-c', 'core.fsmonitor=false', 'show',
                                        commit + ':extension.json'], cwd=ROOT)
    if (root / 'extension.json').read_bytes() != expected:
        raise ValueError('Packaged extension manifest differs from the selected commit')
    subprocess.run(['node', 'scripts/verify-shipped-assets.js', '--root', str(root)],
                   cwd=ROOT, check=True)


def main():
    if len(sys.argv) != 2:
        sys.exit('Usage: python3 scripts/check-release-package.py FULL_COMMIT_SHA')
    build = runpy.run_path(str(ROOT / 'scripts/build-release-package.py'))['make_package']
    with tempfile.TemporaryDirectory() as folder:
        archive = Path(folder) / 'Layers.tar'
        receipt = build(sys.argv[1], archive)
        verify(sys.argv[1], archive, receipt)
        print('Verified', receipt['commit'], receipt['included_files'], 'files, SHA-256', receipt['sha256'])


if __name__ == '__main__':
    main()
