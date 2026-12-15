# PDF page turns before the first Save

**Approved by the owner and implemented locally · December 15, 2026 · UI-7, SEC-4, TYPES-4.**
[Charter Rule 1](PROJECT_CHARTER.md) applies. This covers a refused
page turn while creating a page-owned PDF layer set.

## What happened

Two rapid passes of the native field tests used the same synthetic account
on localhost:8080. The first pass made six creation reads during navigation
and seven during recovery and Save. The next pass made two successful
reads. MediaWiki refused the sixteenth within a minute with the Action API
code `ratelimited` and HTTP 200. The editor stayed on page 2 when the author
requested page 1. The generic failure was present in the page text but
was not visible in the screenshot taken during the refusal. After a
61-second wait the same editor turned successfully and saved both fields.
See the [local evidence](IMPLEMENTATION_HANDOFF_PLAN.md#recovery-and-mixed-fields).
A read is an API request. An author can make several
reads in one operation.

`ApiLayersPdfCreationRead` uses `editlayers-render`. The default user limit
is 15 per 60 seconds. The existing saved PDF viewer uses a separate limit
and already has its own HTTP 429 message. This trial establishes no change
in ordinary reading and makes no claim about production traffic.

## What the editor sees

Keep the existing notification and ensure it is visible above the editor
and announced to assistive technology. When the creation read returns exactly
`ratelimited` before a page change commits, explain how to retry. For a turn
from page 2 to page 1, the approved wording is

> Could not open page 1. You are still on page 2, and your unsaved work is safe. The PDF editing limit has been reached. Wait a moment, then try again.

The first two sentences keep today's message. Supply the requested and
current page numbers as usual. The author stays in the same tab and uses
the existing page control to retry. Do not reload, retry in the background,
move the selection, publish, or change the page image or Undo history.

## What stays the same

Readers see no change. Keep all buttons, other failure messages, viewing
and editing limits and access checks. Do not reuse the instruction to
close the viewer. Closing an editor with pending work is inappropriate.
Cargo and Page Forms play no role.

## Local verification

A real refusal on localhost:8080 kept page 1 open when the author
requested page 2. The localized notice used those numbers. It appeared
above the editor and the assertive live region contained the same text.
The same tab completed the turn after cooldown and saved both fields.
The [engineering record](IMPLEMENTATION_HANDOFF_PLAN.md#pdf-editing-and-field-history)
includes the state comparisons and limits of the accessibility check.
Review the captured screen with the other M4.4 controls.
