# Source-bound legacy draft recovery · owner approval December 27, 2026

**DATA-3, HIST-4, SEC-2, UI-7.** The owner approved source-bound draft
recovery, following the [legacy security repair](LEGACY_SECURITY_FOLLOWUP_2026_12_27.md).
Existing recovery controls and original backup bytes remain protected.

New legacy file backups are associated with the opening upload identity,
including the server-issued witness and verified SHA-1. Identity is independent
of the filename, layer-set name and PDF page. Ordinary exact-source recovery
retains the existing dated Recover, Discard and Cancel prompt and one undoable
recovery step.

An older locally stored backup with no verified upload identity is offered
through the existing preserved-draft notice and Review & Recover dialog,
including the existing Export and Import into Current Set actions. The review
warning reads “The original upload could not be verified. Review the file and
layer set before importing.” Import is explicit, and the original backup bytes
remain available. A backup known to belong to a different upload is kept for
recovery against that source. The present editor cannot silently adopt,
overwrite or remove it.

New pinned writes retain a unique immutable backup until its replacement is
successfully written and read back. The exact older backup can then be retired.
Simultaneous editors write distinct records, even on the same source and page.
Recovery offers the most recent readable matching backup through the existing
explicit prompt. Other exact records remain eligible for subsequent review.
Confirmed Save retires only the backup owned or explicitly recovered by that
editor. Failed writes and denied storage preserve available backups.

Web Storage is shared between same-origin windows, and the HTML standard
advises applications to assume no inter-window locking. Independent records
avoid the read-modify-write overwrite race, while readback guards against
unsuccessful writes. Browser storage quota or eviction can still limit durable
recovery. [HTML Web Storage](https://html.spec.whatwg.org/multipage/webstorage.html)
· [Browser storage quotas](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)
