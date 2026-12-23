# Test diagram links on a fresh wiki

**Layers 2.0.0-alpha.1 · FEAT-8, UI-8/10, OPS-1/3/4**

This test covers [issue #69](https://github.com/slickdexic/Layers/issues/69).
Use a private, disposable MediaWiki 1.44 or newer with uploads enabled.
Use synthetic content. Leave Cargo and Page Forms uninstalled. Keep
`$wgLayersWikiImages` at its default of `false`. A diagram embedded with
ordinary File syntax works without that optional image insertion feature.

**Existing wikis** should stay on their current build for this test.
In particular, the [shared reporting hold](SHARED_REPORT_UPGRADE.md)
applies to wikis that have published through `#layers_cargo_store`.

## Administrator setup

Start with no existing `extensions/Layers` directory. Download
**Layers-v2.0.0-alpha.1.tar.gz** and **SHA256SUMS** from the
[alpha release](https://github.com/slickdexic/Layers/releases/tag/v2.0.0-alpha.1).
Use the attached package so the extension directory is named `Layers`.
From the folder containing both files, verify the checksum. Stop if
it fails. Replace the example path with your MediaWiki installation.

```sh
sha256sum -c SHA256SUMS
tar -xzf Layers-v2.0.0-alpha.1.tar.gz -C /path/to/mediawiki/extensions
```

Alternatively, use Git from the MediaWiki root. Keep Git metadata
inaccessible to web visitors. Skip this step if you unpacked the archive.

```sh
git clone --branch v2.0.0-alpha.1 --depth 1 https://github.com/slickdexic/Layers.git extensions/Layers
git -C extensions/Layers describe --tags --exact-match
```

Load the extension once in `LocalSettings.php`.

```php
wfLoadExtension( 'Layers' );
```

Run these commands from the MediaWiki root. Stop on any error.

```sh
php maintenance/run.php update
php maintenance/run.php refreshLinks
php maintenance/run.php runJobs
php extensions/Layers/maintenance/migrateLayersToPageHistory.php
```

The last command previews the migration. **Expect no legacy sets.**
If any exist, stop and check that you selected the disposable wiki.
Even on an empty wiki, complete the migration to enable page ownership.

```sh
php extensions/Layers/maintenance/migrateLayersToPageHistory.php --commit
php extensions/Layers/maintenance/reindexPageDrawings.php
php maintenance/run.php runJobs
```

Verify that Special:Version shows **2.0.0-alpha.1** and the job queue is empty. Open
`api.php?action=query&meta=siteinfo&siprop=general&format=json&formatversion=2`
on the test wiki and confirm `query.general.layerspagehistorymigrated`
is `true`. Sign in with both page edit and `editlayers` permission.

## Make two parts of a diagram clickable

1. Create two ordinary wiki pages named **Valve inspection** and
   **Tank setup**. Upload a test image named **Diagram.png**.
2. Save a third page containing the following embed.

   ```wikitext
   [[File:Diagram.png|600px|layerset=stations]]
   ```

3. Use **Edit layers** on the diagram. Draw a rectangle over the tank.
   Select just that shape and enter `Tank setup` in **Properties → Link**.
   Use a plain page title without brackets. Choose **Highlight only on
   hover or focus** if you want an invisible region until the reader
   points to it or tabs to it.
4. Add a freeform polygon around the valve with an inward notch.
   Give it the link `Valve inspection`. Save and return to the page.
   No ImageMap coordinates or `layerslink=map` option are needed.
5. Hover each region. Check the highlight and browser destination.
   Click the valve, then return and click the tank. Each should open
   its own page. The notch should still perform the original media
   action. Use Tab and Enter to repeat the test by keyboard.
6. Open the full-size viewer. Layer links are inactive there and
   in the editor. Reopen the editor, change one link and Save.
   Check that the earlier page revision still points to its original
   destination. Open **What links here** on the new target and look
   for the diagram page.

For feedback include the tag or commit, MediaWiki version, browser, input
method, skin, which step failed and what happened instead. Share only
synthetic examples. Report security concerns [privately](../SECURITY.md).
