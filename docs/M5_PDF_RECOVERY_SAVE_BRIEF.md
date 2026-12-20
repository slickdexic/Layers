# Save during PDF draft recovery

**Owner approved · December 19, 2026 · DATA-1–3, UI-3/7, SEC-2.**

On a saved PDF, the editor rejects a Save before restoration finishes.
During a delayed read the button still looked available. Tapping it
showed “Error saving layers” even though no publication was attempted.
The original draft survived. In the same test, restoration still had
not finished 35 seconds after the read was released. The following
automatic version check already disables Save.

## Approved behaviour

Keep Save in its usual position. When an author chooses **Recover
changes** for an existing PDF, disable Save while the editor restores
the draft, just as it does during the following version check. A Save
shortcut in this interval should do nothing. Do not queue a Save.
Keep the existing check, retry, failure and conflict decisions in
control of whether Save becomes available. A failed restore must
never make an unsafe Save possible. Keep existing errors for genuine
failures and all current wording. Keep Close available.

No changes to other media, first Save, readers or stored data.

## Acceptance on localhost:8080

Delay both reads independently. Verify the disabled button, keyboard
shortcut and direct publication guard. Require zero automatic writes,
no premature error notice and a retained backup. Exercise Close, a failed
read, retry and a newer revision. After a successful check, explicitly
Save once and verify the page 2 edit, page 1 and sibling layer set.
