# MediaWiki XML import can omit a same-second restoration

**Local draft · DATA-5, OPS-2 · December 17, 2026.** Lead engineer to
file with [Wikimedia Phabricator](https://phabricator.wikimedia.org/)
under MediaWiki core snapshot import after authorization and authenticated
access. No external submission. A search found no exact match.
[T175357](https://phabricator.wikimedia.org/T175357) concerns additional
revisions. [T389026](https://phabricator.wikimedia.org/T389026) concerns
revision hash storage. Check again before filing.

## Proposed report

**Title** — importDump silently leaves the wrong current text when a page
returns to its original content within one second

**Environment** — MediaWiki 1.44.6 and 1.45.3, MySQL 8.4.6. Standard
wikitext only. Layers, Cargo and Page Forms were disabled for these
writes, dumps, imports and reads.

**Impact** — A full history XML import can finish successfully and leave
the previous text current. Repeating the import does not repair the page.

1. Use a disposable, empty test wiki. Save the XML below as `restore.xml`.
   It has two main-namespace pages with distinct titles and edits A, B, A.
   Each has distinct revision IDs, parents and comments. The first page
   has one timestamp. The control advances by one second per edit.
2. From the test wiki root run `php maintenance/run.php importDump < restore.xml`
   in a shell with stdin redirection. Check both histories and current
   page text. Repeat the import and inspect both pages again.
3. Expect three revisions and current text A on each page after either
   run. On both versions, the command completed successfully. The first
   page retained only A → B and showed B. The control had A, B, A and current
   text A. The second import left these results unchanged.

The same result occurred with independently generated native PageUpdater
histories and full dumpBackup exports. The exports contained all three
revisions of each page. The test clock controlled timestamps during
synthetic saves. No existing revision was retimed.

The installed `includes/import/ImportableOldRevisionImporter.php`
checks for an existing revision with matching page, timestamp and SHA-1.
That combination also describes the third edit when the first and third
texts are identical. Please preserve distinct restorations while keeping a
second import idempotent, or explicitly surface an ambiguous history before
reporting success. The first and last revisions contain identical text.

## Synthetic example

```xml
<mediawiki xmlns="http://www.mediawiki.org/xml/export-0.11/" version="0.11" xml:lang="en">
  <siteinfo>
    <sitename>Example</sitename><dbname>example</dbname>
    <base>https://example.invalid/wiki/Main_Page</base>
    <generator>MediaWiki 1.44.6</generator><case>first-letter</case>
    <namespaces><namespace key="0" case="first-letter" /></namespaces>
  </siteinfo>
  <page>
    <title>Same second restore</title><ns>0</ns><id>101</id>
    <revision>
      <id>101</id><timestamp>2025-01-01T00:00:00Z</timestamp>
      <contributor><username>Example</username><id>1</id></contributor>
      <comment>Step 1</comment><origin>101</origin><model>wikitext</model><format>text/x-wiki</format>
      <text bytes="1" sha1="ctqm7794fr2dp1taki8a88ovwnvmnmj" xml:space="preserve">A</text>
      <sha1>ctqm7794fr2dp1taki8a88ovwnvmnmj</sha1>
    </revision>
    <revision>
      <id>102</id><parentid>101</parentid><timestamp>2025-01-01T00:00:00Z</timestamp>
      <contributor><username>Example</username><id>1</id></contributor>
      <comment>Step 2</comment><origin>102</origin><model>wikitext</model><format>text/x-wiki</format>
      <text bytes="1" sha1="kd06xhwmki8ed6sulgfwg6jqrwb9fxo" xml:space="preserve">B</text>
      <sha1>kd06xhwmki8ed6sulgfwg6jqrwb9fxo</sha1>
    </revision>
    <revision>
      <id>103</id><parentid>102</parentid><timestamp>2025-01-01T00:00:00Z</timestamp>
      <contributor><username>Example</username><id>1</id></contributor>
      <comment>Step 3</comment><origin>103</origin><model>wikitext</model><format>text/x-wiki</format>
      <text bytes="1" sha1="ctqm7794fr2dp1taki8a88ovwnvmnmj" xml:space="preserve">A</text>
      <sha1>ctqm7794fr2dp1taki8a88ovwnvmnmj</sha1>
    </revision>
  </page>
  <page>
    <title>Spaced restore</title><ns>0</ns><id>102</id>
    <revision>
      <id>104</id><timestamp>2025-01-01T00:00:00Z</timestamp>
      <contributor><username>Example</username><id>1</id></contributor>
      <comment>Step 1</comment><origin>104</origin><model>wikitext</model><format>text/x-wiki</format>
      <text bytes="1" sha1="ctqm7794fr2dp1taki8a88ovwnvmnmj" xml:space="preserve">A</text>
      <sha1>ctqm7794fr2dp1taki8a88ovwnvmnmj</sha1>
    </revision>
    <revision>
      <id>105</id><parentid>104</parentid><timestamp>2025-01-01T00:00:01Z</timestamp>
      <contributor><username>Example</username><id>1</id></contributor>
      <comment>Step 2</comment><origin>105</origin><model>wikitext</model><format>text/x-wiki</format>
      <text bytes="1" sha1="kd06xhwmki8ed6sulgfwg6jqrwb9fxo" xml:space="preserve">B</text>
      <sha1>kd06xhwmki8ed6sulgfwg6jqrwb9fxo</sha1>
    </revision>
    <revision>
      <id>106</id><parentid>105</parentid><timestamp>2025-01-01T00:00:02Z</timestamp>
      <contributor><username>Example</username><id>1</id></contributor>
      <comment>Step 3</comment><origin>106</origin><model>wikitext</model><format>text/x-wiki</format>
      <text bytes="1" sha1="ctqm7794fr2dp1taki8a88ovwnvmnmj" xml:space="preserve">A</text>
      <sha1>ctqm7794fr2dp1taki8a88ovwnvmnmj</sha1>
    </revision>
  </page>
</mediawiki>
```
