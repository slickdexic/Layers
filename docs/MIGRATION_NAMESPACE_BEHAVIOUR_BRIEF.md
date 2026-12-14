# Preserve visible annotations during migration

**December 14, 2026 · Proposed for owner review · HIST-4/8, DATA-1, OPS-1/4**

## What can go wrong

An unscoped migration can skip a page outside the configured owner
namespaces and still mark the wiki migrated. After that switch a bare
name refers to the page's own layer set. A skipped page may have no
copy. Its text and revision ID stay unchanged while its annotations
disappear. In the local reproduction this affected a Project page and
a template viewed directly. An article using the template received
its own copy. On a separate local wiki, the same instruction disappeared from
both a direct image and a templated image under an excluded `CC:`
namespace. Both retained it under an enabled comparison namespace.
Plain images stayed plain. No production wiki was tested.

## Proposed behavior

**Readers and editors** keep the existing views and controls. There
are no new buttons, automatic edits to excluded pages, new permissions
or changes to template syntax. The upgrade does not switch name lookup
while a page known to display shared content is outside the migration.

**Administrators** see the affected titles in dry-run output. Before
an unscoped commit, check recorded uses on the primary database before
writing migration revisions. If any affected owner namespace is disabled,
stop with a nonzero status. Repeat the check before the final switch to
catch changes during the run. Leave the existing scoped migration, backup,
Undo and resume paths available. Do not mark a partial run complete.
An excluded namespace with no recorded shared displays does not prevent
an upgrade. Continue to require the documented indexing and backup checks.

Proposed diagnostic, with each actual affected page title in place of
`<title>`:

> `<title>` shows shared layers in a namespace that cannot own layer sets.
>
> Migration cannot finish. Review the listed pages and enabled owner namespaces, then run the preview again. Shared layer sets are still active.

The administrator can review the affected pages and enable an appropriate
namespace explicitly or resolve the references before rerunning. Do not
automatically enable a namespace. A template's own display and each
transcluding article are separate checks.

## Acceptance before release

1. On synthetic fixtures verify a dry run and refused full commit leave
   the flag, revisions, annotations and uploads unchanged. Include a
   custom namespace, Project, a template and an ordinary consumer.
2. Check a clean site and an unrelated excluded page do not block.
   Test a late change before the switch and an interrupted retry.
3. After an explicit configuration correction, verify the marked pages
   and consumer before and after the switch. Compare rendered pixels,
   layer data and source pins. An immediate repeat must add no revision.
4. Show the owner the command output and reader captures. A site already
   switched needs a separately rehearsed recovery plan. Do not run a
   blind second conversion or grant new rights as a workaround.
