# Preserve visible annotations during migration

**December 14, 2026 · Approved by the owner · HIST-4/8, DATA-1, OPS-1/4**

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

## Approved behavior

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

Approved diagnostic, with each actual affected page title in place of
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

## December 14 engineering results

The approved guard is implemented in local `26c5b2f1`. The initial and
final checks read the primary database. A page with a layer slot retains
ownership even if its namespace is no longer enabled. The check uses
recorded references. A stale index can miss a use or flag a reference
before a set exists. Finish the required indexing and inspect every listed
page. Keep the edit freeze through completion.

On three disposable Cargo-free installations at `localhost:8080`:

- Preview and refusal identified Project, Template, `CC:Direct` and
  `CC:Steps`. No revision, upload or completion flag changed. Plain CC
  and Talk pages were clear. A second refusal after scoped writes preserved
  those writes and the rendered layers.
- With the affected namespaces explicitly enabled on the fixture, the
  migration passed 17 Chromium comparisons. The four displays and the
  ordinary consumer retained text, source pins and visible annotations.
  The largest valid image difference was 2.19%. Repeating added no revisions.
- An edit at revision 20 added an affected Talk page after the first
  migration write. The final check stopped the switch. A retry was refused
  before Step 1. Enabling that owner namespace wrote only revision 33.
  Another repeat wrote nothing.
- A batch size of one found all affected titles. Scoped Undo restored the
  main text and left the documented empty layer slot. Uploads and the
  other five page heads were unchanged.

Evidence is under `tmp/m4-browser/mig-namespace-66be/`. Open
`migration1/try1/refusal.txt` and the initial, scoped and complete screens
for the direct and template cases. See `migration2/` for the interrupted
run and `migration3/` for Undo. The fixture settings changes are test-only.
A full browser rerun and owner screen review remain open.
