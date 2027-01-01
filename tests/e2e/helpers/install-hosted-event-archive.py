#!/usr/bin/env python3
"""Install and verify an exact Git event archive into an empty hosted wiki path."""

import hashlib
from pathlib import Path, PurePosixPath
import stat
import sys
import tarfile


def install(archive, root):
    if root.is_symlink() or not root.is_dir() or any(root.iterdir()):
        raise ValueError('Event package destination must be an empty real directory')

    with tarfile.open(archive) as source:
        members = source.getmembers()
        expected = {}
        for member in members:
            path = PurePosixPath(member.name)
            if (not path.parts or path.is_absolute() or '..' in path.parts or
                    member.name.rstrip('/') != path.as_posix() or path in expected or
                    not (member.isfile() or member.isdir())):
                raise ValueError('Unsafe or duplicate archive member: ' + member.name)
            expected[path] = member

        if not any(member.isfile() for member in members):
            raise ValueError('Empty event archive')
        for path in expected:
            for parent in path.parents:
                if parent != PurePosixPath('.') and (
                        parent not in expected or not expected[parent].isdir()):
                    raise ValueError('Missing archive directory: ' + str(parent))

        source.extractall(root, members=members, filter='data')

        actual = set()
        pending = [root]
        while pending:
            for entry in pending.pop().iterdir():
                path = PurePosixPath(entry.relative_to(root).as_posix())
                member = expected.get(path)
                mode = entry.lstat().st_mode
                if member is None or entry.is_symlink():
                    raise ValueError('Unexpected extracted member: ' + str(path))
                actual.add(path)
                if member.isdir() and stat.S_ISDIR(mode):
                    pending.append(entry)
                elif member.isfile() and stat.S_ISREG(mode):
                    if bool(mode & stat.S_IXUSR) != bool(member.mode & stat.S_IXUSR):
                        raise ValueError('Executable mode differs: ' + str(path))
                    with entry.open('rb') as installed, source.extractfile(member) as archived:
                        if (hashlib.file_digest(installed, 'sha256').digest() !=
                                hashlib.file_digest(archived, 'sha256').digest()):
                            raise ValueError('Extracted file differs: ' + str(path))
                else:
                    raise ValueError('Member type differs: ' + str(path))

        if actual != expected.keys():
            raise ValueError('Missing extracted event archive members')
        print(f'Verified {len(actual)} event archive paths and all file bytes')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit('Usage: install-hosted-event-archive.py ARCHIVE EMPTY_DESTINATION')
    install(Path(sys.argv[1]), Path(sys.argv[2]))
