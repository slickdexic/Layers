# Folder disclosure state behaviour brief

**January 1, 2027 UTC. The project owner explicitly approved the folder disclosure state synchronization repair before implementation.**

**UI-3/4/7/10, FEAT-6, DATA-1.** The exact fourth hosted MediaWiki 1.47.2 editor browser run reported three folder expansion cases failing. Clicking the existing disclosure control collapsed the model and hid its children while the reused control continued to expose aria-expanded=true, the Collapse folder title, the downward triangle and the open folder icon. The localized accessible name already changed to Expand folder, so its name, expanded state and visuals disagreed. Three actual selected tests failed their initial collapse assertion. The same behavior was independently reproduced in a guarded installed current 8080 browser and an isolated DOM harness using the real GroupManager, LayerItemEvents, LayerListRenderer and IconFactory. The installed replay left all four saved fixture witnesses exact, with no blocked writes or browser errors. Protected evidence is tmp/v2-stable-qualification/hosted/group-delete-qualification/baseline-disclosure-receipt.json and tmp/v2-stable-qualification/fourth-generic-diagnosis/group-collapse-dom.json.

## Approved behaviour

An expanded folder shows its existing downward disclosure triangle and open folder icon. Its existing disclosure button has aria-expanded=true, its localized Collapse folder title and its established accessible name including the folder name. Activating the existing button collapses the folder once, hides its children in the ordinary list, updates aria-expanded to false, shows its existing right-facing triangle and closed folder icon, and updates the title and accessible name for expansion. Activating it again reverses these states. The existing button node and focusable grab area remain available throughout, including when the list reuses or virtualizes rows. An unrelated property change does not recreate these icons.

Older saved group records may omit the optional expanded property. Their existing default visible presentation is expanded, and the first activation now collapses that folder. An explicitly collapsed folder still expands. No existing saved record is automatically rewritten. Existing search/filter semantics, selection, layer order, folder membership, drawing geometry, editing controls, keyboard actions, publication and history remain unchanged.

## Acceptance

Confirm the three original failing native browser cases, including persisted expansion state after a guarded Save and exact baseline restoration. Verify reused normal, filtered and virtualized folder rows, both disclosure directions, exact localized name/title and expanded state, actual triangle and folder icon, same focusable controls and retained focus/selection. Verify an omitted expanded property and explicit true/false states through the existing toggle. Check that an unrelated row refresh leaves icon nodes unchanged. The installed 8080 replay must preserve the saved fixture witnesses with zero writes outside the authorized test operation. Hosted phase qualification requires the actual complete selected report and exact independent cleanup.

## Installed qualification

The exact installed `95dc45dd9047` supported both top-level and nested folders in actual Chromium. Pointer collapse and keyboard Enter expansion updated the model, visible children, native button ARIA state, label, tooltip, disclosure triangle and folder icon, while preserving row, toggle and grab element identity, keyboard focus, selection and all other layer geometry. All four saved synthetic owner witnesses remained exact. No publication or browser error occurred.
