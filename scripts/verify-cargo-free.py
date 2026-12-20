"""Require executed core cases in the Cargo-free PHPUnit CI report."""
import sys
import xml.etree.ElementTree as ET


REQUIRED = {
    ('BareNamesAfterMigrationTest', 'testGalleriesAreMigratedAndThenShowThePagesOwnDrawings'),
    ('PlainGalleryMigrationTest', 'testHiddenLatestIsNotAnOwnerCopy'),
    ('PlainGalleryMigrationTest', 'testFileExclusionDistinguishesPlainFromExplicitOn'),
    ('PlainGalleryMigrationTest', 'testExplicitRequestsAndHintsKeepTheirIdentity'),
    ('PlainGalleryMigrationTest', 'testUnrelatedEmbedActivatesTheActualLatestSetInEitherOrder'),
    ('PlainGalleryMigrationTest', 'testTemplatedPdfUsesTheRequestedPageOnlyWhenActivated'),
    ('PlainGalleryMigrationTest', 'testSingleNamedCopyCannotActivateAPlainCardAtEitherCheck'),
    ('TemplatePageCopyMigrationTest', 'testEmptyCoverAndMissingIndexUseExpandedPageSelectors'),
    ('TemplatePageCopyMigrationTest', 'testTemplateCopiesAreIndependentOfTheSearchLimit'),
    ('TemplatePageCopyMigrationTest', 'testRepeatedTemplatePdfPageTwoWithBlankCover'),
    ('TemplatePageCopyMigrationTest', 'testTooManyTemplateCopiesStopBeforeFileWrites'),
    ('FileNamespaceCheckTest', 'testFullCommitChecksBeforeWritingAndBeforeSwitching'),
    ('FileNamespaceCheckTest', 'testOnlyCurrentSharedSetsOnExcludedFilesBlock'),
    ('FileNamespaceCheckTest', 'testPdfPagesAndRepeatedUsesAreCheckedBeforeSwitch'),
    ('LegacyWriteBoundaryTest', 'testRetainedSetsRejectLegacyWritesAfterMigration'),
    ('ActionApiReferenceTest', 'testDocumentedSlideRoundTrip'),
    ('ActionApiReferenceTest', 'testDocumentedActionsMatchParamInfo'),
    ('SharedLayerHistoryTest', 'testHistoryIsBoundToMigrationAndNotToNameAlone'),
    ('SharedLayerHistoryTest', 'testNamedSlideCanBeTracedDespiteDifferentDisplayLabel'),
    ('SharedLayerHistoryTest', 'testReaderCanViewButNeverRestore'),
    ('SharedLayerHistoryTest', 'testTiedAndUnknownCreationDatesStayGrouped'),
    ('SharedLayerHistoryTest', 'testAccessAndBaseAreRecheckedAtConfirmation'),
    ('SharedLayerHistoryTest', 'testHiddenArchivedFileCannotBeViewedOrRestored'),
    ('SharedLayerHistoryTest', 'testHiddenMigrationRevisionCannotIdentifyASet'),
    ('SharedLayerHistoryTest', 'testRestoreChangesJustOneOwnerAndOneSet with data set "image"'),
    ('SharedLayerHistoryTest', 'testRestoreChangesJustOneOwnerAndOneSet with data set "slide"'),
    ('SharedLayerHistoryTest',
     'testPdfRestoreRequiresBothPagesAtSelectedSave with data set "complete timeline"'),
    ('SharedLayerHistoryTest',
     'testPdfRestoreRequiresBothPagesAtSelectedSave with data set "page one missing its first save"'),
    ('SharedLayerHistoryTest',
     'testPdfRestoreRequiresBothPagesAtSelectedSave with data set "page one missing its migrated member"'),
    ('PinnedPdfRenderSelectionTest', 'testSuppressedSourceNeverBindsCurrentPage'),
    ('DrawingSearchTest', 'testLayerSnippetTracksOwnerReadAccess'),
    ('DrawingFieldsTest', 'testParserCacheRecognizesFieldAvailability'),
    ('DrawingFieldsTest', 'testUnexpandedQueryPreservesTokenAndSiblings'),
    ('PageFormsPreviewTest', 'testPreviewRequiresTheVerifiedBaseEvenWhenOnlyLayersChanged'),
    ('CreationOverlayControlsTest', 'testTemplatePdfNumberingIsScopedToTheOccurrenceAndRevision'),
    ('WholeSetPageCopyMigrationTest',
     'testDirectAndUnchangedTemplateMustResolveTheSameGroup with data set "numbered fallback finds the admitted group"'),
    ('SopMediaSearchTest', 'testImageAndWholePdfFollowEditAndRestore'),
    ('SopTemplateFieldsTest', 'testImageFieldsFollowTemplateRowsAcrossReorderAndEdits'),
    ('SlideCellSearchTest', 'testSlideCellsFollowEditRestoreAndIndependentCopy'),
    ('SlideBindingReadEfficiencyTest', 'testSlideBindingsDoNotResolveOrDecodeFileSourcesAgain'),
    ('DrawingSearchTest', 'testLinkOnlyLayerTargetsAreSearchableButNamesAreNotAndSnippetIsShown'),
    ('ApiLayersPublishTest',
     'testPublishWithBadLinkFailsWithInvalidOrLossyLayerData with data set "empty phrase link"'),
    ('ApiLayersReadTest', 'testVisiblePhrasesAndHoverTextAreScopedToTheAuthorizedBinding'),
    ('SecondarySlotLinkPublicationTest', 'testPhrasePolicySearchAndLinkRows'),
    ('ApiLayersReadTest', 'testBoundLinkTargetsFollowTheDisplayedRevisionAndWikiPolicy'),
    ('SecondarySlotLinkPublicationTest', 'testLayerLinkFiltersOnSaveCopyAndRestore'),
    ('SecondarySlotLinkPublicationTest', 'testNewLinksRespectConfiguredCoreSpamRegex'),
    ('SecondarySlotLinkPublicationTest', 'testFilterSeesSafeLinkMarkupOnlyForNewTargets'),
    ('SecondarySlotLinkPublicationTest',
     'testLayersPublishUpdatesRemovesAndKeepsCurrentOnlyLinks with data set "production hidden slot"'),
    ('CreationOverlayControlsTest', 'testNativeFieldSourcesReachEveryFirstEditOnTheSameSop'),
    ('PageFieldMediaTest', 'testEachPdfPageAndImageRetainTheirOwnStyledFields'),
    ('PageFieldPublicationTest', 'testBoundRunsSurviveSaveSourceEditAndExactReopen'),
    ('PageFieldPublicationTest', 'testHiddenSourceRevisionIsRecheckedAfterSuccessfulFieldReads'),
    ('PageFieldPublicationTest', 'testRejectSubstitutionInvalidRefsAndUnownedFields'),
    ('PageFieldPublicationTest', 'testViewerIsLazyAndNeverReturnsAStaleOrUnresolvedValue'),
    ('PageFieldDiscoveryTest', 'testRepeatedStepsFollowKeysAcrossReorderAndHistoricalReads'),
    ('PageFieldDiscoveryTest', 'testUnkeyedStepsCannotDriftAfterAnEdit'),
    ('PageFieldDiscoveryTest', 'testLastUnkeyedInstanceCannotFollowItsReplacement'),
    ('PageFieldDiscoveryTest', 'testDeniedAndHiddenTextReturnNoCatalog'),
    ('DrawingFieldsTest', 'testFieldsBecomePlainTextPageOutput'),
    ('DrawingFieldsTest', 'testHistoricalFieldsUseTheOwningRevision'),
    ('PageOwnedImageFieldsTest', 'testImageFieldsFollowTheFileAndSetInTheSelectedRevision'),
    ('PageOwnedCargoStoreTest', 'testRowsDescribeEachStoredSurfaceOfTheParsedRevision'),
    ('PageOwnedCargoStoreTest', 'testReusedParserRechecksExactRevisionBeforeProjectingEitherMode'),
    ('PageOwnedCargoStoreTest', 'testPublicOwnerDenialLeavesIndependentRowsIntact'),
    ('PageOwnedCargoStoreTest', 'testPublicSourceDenialWithholdsOnlyTheAffectedPin'),
    ('PageOwnedCargoStoreTest', 'testMembersOnlyWikiKeepsOrdinaryRowsAndStillChecksArchivedPins'),
    ('PageOwnedCargoStoreTest', 'testHiddenImagePreservesNoteAndIndependentSlide'),
    ('PageOwnedCargoStoreTest', 'testHiddenArchivedPdfWithholdsCargoIdentifiersAndPreservesIndependentText'),
    ('GalleryLayerSetOccurrenceTest', 'testPdfPagesNamedSetsRepeatedLinesAndUnhintedFallback'),
    ('GalleryLayerSetOccurrenceTest', 'testNativeGalleryKeepsRepeatedFilesAndWholePdfSetsAcrossReorder'),
    ('MigratedSearchIsolationTest', 'testSearchFollowsOwnerPageLifecycle with data set "regular deletion"'),
    ('MigratedSearchIsolationTest', 'testSearchFollowsOwnerPageLifecycle with data set "suppressed deletion"'),
}


def verify(report):
    namespace = 'MediaWiki\\Extension\\Layers\\Tests\\Core\\'
    missing = {(namespace + cls, name) for cls, name in REQUIRED}
    seen = set()
    for case in ET.parse(report).iter('testcase'):
        key = case.get('class'), case.get('name')
        if key in seen:
            raise ValueError(f'Duplicate required case {key}')
        if key not in missing:
            continue
        if (case.get('status', 'passed') not in ('passed', 'run')
                or int(case.get('assertions', '0')) < 1
                or any(child.tag in ('skipped', 'error', 'failure', 'warning') for child in case)):
            raise ValueError(f'Required case did not pass with assertions {key}')
        seen.add(key)
        missing.remove(key)
    if missing:
        raise ValueError(f'Missing required cases {sorted(missing)}')


if __name__ == '__main__':
    verify(sys.argv[1])
    print(f'Confirmed {len(REQUIRED)} required Cargo-free cases.')
