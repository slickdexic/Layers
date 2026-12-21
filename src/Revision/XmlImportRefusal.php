<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Revision;

use MediaWiki\Api\ApiMessage;
use MediaWiki\Exception\ILocalizedException;
use RuntimeException;

/** Keep the import API's error code while explaining the refusal on each native import path. */
final class XmlImportRefusal extends RuntimeException implements ILocalizedException {
	public const INCOMING = 'layers-xml-import-incoming';
	public const DESTINATION = 'layers-xml-import-destination';

	private string $messageKey;

	public function __construct( string $messageKey ) {
		$this->messageKey = $messageKey;
		// Special:Import escapes getMessage() directly. importDump also reads that text.
		parent::__construct( wfMessage( $messageKey )->text() );
	}

	/** @inheritDoc */
	public function getMessageObject(): ApiMessage {
		// ApiImport would otherwise wrap the reason in "Unknown error on import".
		return new ApiMessage( $this->messageKey, 'import-unknownerror', [
			'reason' => 'layers-admission-unauthorized',
		] );
	}
}
