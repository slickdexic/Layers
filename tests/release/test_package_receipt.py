"""Check the package receipt before running the existing asset verifier."""

import hashlib
import io
from pathlib import Path
import runpy
import tarfile
import tempfile
import unittest
from unittest.mock import patch

VERIFY = runpy.run_path(str(Path(__file__).resolve().parents[2] / 'scripts/check-release-package.py'))['verify']


class PackageReceiptTest(unittest.TestCase):
    def test_receipt_and_manifest(self):
        with tempfile.TemporaryDirectory() as directory:
            archive = Path(directory) / 'Layers.tar'
            with tarfile.open(archive, 'w') as package:
                manifest = tarfile.TarInfo('Layers/extension.json')
                manifest.size = 2
                package.addfile(manifest, io.BytesIO(b'{}'))
            receipt = dict(commit='a' * 40, included_files=1, sha256=hashlib.sha256(archive.read_bytes()).hexdigest())
            for change in [dict(commit='b' * 40), dict(included_files=2), dict(sha256='0' * 64)]:
                with self.subTest(change=change), self.assertRaises(ValueError):
                    VERIFY(receipt['commit'], archive, dict(receipt, **change))
            with patch('subprocess.check_output', return_value=b'changed'), self.assertRaises(ValueError):
                VERIFY(receipt['commit'], archive, receipt)
