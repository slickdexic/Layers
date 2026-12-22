<?php

declare( strict_types=1 );

namespace MediaWiki\Extension\Layers\Api;

use MediaWiki\Api\ApiBase;
use MediaWiki\Api\ApiFormatRaw;
use MediaWiki\Api\ApiResult;
use MediaWiki\Extension\Layers\Revision\PageHistoryAccess;
use MediaWiki\Extension\Layers\Revision\SourceVersionResolver;
use MediaWiki\Extension\Layers\Security\RateLimiter;
use MediaWiki\Extension\Layers\Validation\WikiImageReference;
use MediaWiki\FileRepo\File\File;
use MediaWiki\MediaWikiServices;
use Wikimedia\Rdbms\IDBAccessObject;
use Wikimedia\Rdbms\IExpression;
use Wikimedia\Rdbms\LikeValue;

/** Private local PNG/JPEG selection and exact revision delivery. No public thumbnail is generated. */
final class ApiLayersWikiImage extends ApiBase {
	/** @inheritDoc */
	public function getCustomPrinter() {
		if ( $this->getParameter( 'search' ) !== null || $this->getParameter( 'check' ) ) {
			return null;
		}
		$printer = new ApiFormatRaw( $this->getMain() );
		$printer->setFailWithHTTPError( true );
		return $printer;
	}

	public function execute() {
		$this->getMain()->setCacheMode( 'private' );
		$this->getMain()->setCacheMaxAge( 0 );
		$params = $this->extractRequestParams();
		$services = MediaWikiServices::getInstance();
		$reader = $this->getAuthority();
		$limiter = new RateLimiter();
		$user = $this->getUser();
		// Only full saved-image delivery has its own allowance. Keep selection,
		// thumbnails and export authorization on the information limit.
		$delivery = $params['ownerid'] !== null && $params['revid'] !== null &&
			$params['surface'] !== null && $params['layer'] !== null &&
			$params['search'] === null && !$params['check'] && !$params['thumb'];
		if ( $delivery ) {
			// MediaWiki's 'anon' key is shared wiki-wide. Apply the anonymous
			// IP limit first, then the combined IP/subnet and account limits.
			if ( ( !$user->isRegistered() && !$limiter->checkRateLimit( $user, 'image-view-anon' ) ) ||
				!$limiter->checkRateLimit( $user, 'image-view' )
			) {
				// ApiFormatRaw turns dieWithError into HTTP 400. Return the 429 as raw JSON.
				$response = $this->getRequest()->response();
				$response->statusHeader( 429 );
				$response->header( 'X-Content-Type-Options: nosniff' );
				$this->getResult()->addValue( null, 'mime', 'application/json' );
				$this->getResult()->addValue( null, 'text', '{"error":{"code":"ratelimited"}}' );
				return;
			}
		} elseif ( !$limiter->checkRateLimit( $user, 'info' ) ) {
			$this->dieWithError( 'apierror-ratelimited', 'ratelimited' );
		}
		try {
			$sources = new SourceVersionResolver( $services->getRepoGroup()->getLocalRepo(),
				$services->getTitleFactory() );
			if ( ( $params['check'] && $params['thumb'] ) ||
				( $params['pins'] !== null && $params['ownerid'] !== null )
			) {
				throw new \DomainException();
			}
			if ( $params['ownerid'] === null ) {
				// Only the editor can request a selection without an owning revision.
				if ( !$services->getMainConfig()->get( 'LayersWikiImages' ) ||
					!$reader->isAllowed( 'editlayers' ) ||
					$params['revid'] !== null || $params['surface'] !== null || $params['layer'] !== null
				) {
					throw new \DomainException();
				}
				if ( $params['pins'] !== null ) {
					$this->checkSelection( $sources, $limiter, $params );
					return;
				}
				if ( $params['search'] !== null ) {
					$items = $this->search( $services, $sources, trim( $params['search'] ) );
					$this->getResult()->addValue( null, $this->getModuleName(), [ 'items' => $items ] );
					return;
				}
			} elseif ( $params['search'] !== null || !$params['revid'] ||
				$params['surface'] === null || $params['layer'] === null
			) {
				throw new \DomainException();
			}
			$pin = [ 'pageId' => $params['pageid'], 'timestamp' => $params['timestamp'], 'sha1' => $params['sha1'] ];
			if ( !WikiImageReference::valid( [ 'type' => 'image', 'wikiImage' => $pin ] ) ) {
				throw new \DomainException();
			}
			$file = $this->authorize( $services, $sources, $params, $pin );
			if ( $params['check'] ) {
				$this->getResult()->addValue( null, $this->getModuleName(), [ 'allowed' => true ] );
				return;
			}
			$copy = $file->getRepo()->getBackend()->getLocalCopy( [ 'src' => $file->getPath(), 'latest' => true ] );
			if ( !$copy ) {
				throw new \DomainException();
			}
			try {
				$bytes = file_get_contents( $copy->getPath(), false, null, 0, 8388609 );
			} finally {
				$copy->purge();
			}
			if ( !$bytes || strlen( $bytes ) > 8388608 ||
				sha1( $bytes ) !== \Wikimedia\base_convert( $pin['sha1'], 36, 16, 40 )
			) {
				throw new \DomainException();
			}
			if ( $params['thumb'] ) {
				$bytes = $this->thumbnail( $services, $file, $bytes );
			}
			$fresh = $this->authorize( $services, $sources, $params, $pin );
			$this->getRequest()->response()->header( 'X-Content-Type-Options: nosniff' );
			$this->getResult()->addValue( null, 'mime', $fresh->getMimeType() );
			$this->getResult()->addValue( null, 'text', $bytes, ApiResult::NO_SIZE_CHECK | ApiResult::NO_VALIDATE );
		} catch ( \DomainException $e ) {
			$this->dieWithError( 'layers-wiki-image-unavailable', 'layers-image-unavailable' );
		}
	}

	/** Check a complete editor selection in one request, without returning file metadata. */
	private function checkSelection( SourceVersionResolver $sources, RateLimiter $limiter, array $params ): void {
		if ( !$params['check'] || !$this->getRequest()->wasPosted() || $params['search'] !== null ||
			$params['pageid'] !== null || $params['timestamp'] !== null || $params['sha1'] !== null
		) {
			throw new \DomainException();
		}
		$pins = json_decode( $params['pins'], true, 4 );
		// A PDF move checks the contents of both pages.
		if ( !is_array( $pins ) || !array_is_list( $pins ) || !$pins ||
			count( $pins ) > 2 * $this->getConfig()->get( 'LayersMaxLayerCount' )
		) {
			throw new \DomainException();
		}
		foreach ( $pins as $index => $pin ) {
			if ( !WikiImageReference::valid( [ 'type' => 'image', 'wikiImage' => $pin ] ) ) {
				throw new \DomainException();
			}
			// execute() already charged the first image.
			if ( $index && !$limiter->checkRateLimit( $this->getUser(), 'info' ) ) {
				$this->dieWithError( 'apierror-ratelimited', 'ratelimited' );
			}
			$sources->wikiImage( (object)$pin, $this->getAuthority() );
		}
		$this->getResult()->addValue( null, $this->getModuleName(), [ 'allowed' => true, 'count' => count( $pins ) ] );
	}

	/** Produce a small private picker preview. Never publish a derivative in the upload tree. */
	private function thumbnail( MediaWikiServices $services, File $file, string $original ): string {
		if ( max( $file->getWidth(), $file->getHeight() ) <= 96 ) {
			return $original;
		}
		$params = [ 'width' => 96, 'height' => 96 ];
		$handler = $file->getHandler();
		if ( !$handler || !$handler->normaliseParams( $file, $params ) ) {
			throw new \DomainException();
		}
		$extension = $file->getMimeType() === 'image/png' ? 'png' : 'jpg';
		$temp = $services->getTempFSFileFactory()->newTempFSFile( 'layers-picker-', $extension );
		if ( !$temp ) {
			throw new \DomainException();
		}
		try {
			$path = $temp->getPath();
			$output = $handler->doTransform( $file, $path, '', $params, 0 );
			if ( !$output || $output->isError() || !$output->hasFile() || $output->fileIsSource() ) {
				throw new \DomainException();
			}
			$bytes = file_get_contents( $path, false, null, 0, 262145 );
			$info = $bytes ? getimagesizefromstring( $bytes ) : false;
			if ( !$info || $info['mime'] !== $file->getMimeType() ||
				max( $info[0], $info[1] ) > 96 || strlen( $bytes ) > 262144
			) {
				throw new \DomainException();
			}
			return $bytes;
		} finally {
			$temp->purge();
		}
	}

	private function authorize( MediaWikiServices $services, SourceVersionResolver $sources,
		array $params, array $pin
	): File {
		$reader = $this->getAuthority();
		if ( $params['ownerid'] !== null ) {
			$title = $services->getTitleFactory()->newFromID( $params['ownerid'], IDBAccessObject::READ_LATEST );
			if ( !$title || !$services->getService( 'LayersPageOwnedPilot' )->getScope()->includes( $title ) ) {
				throw new \DomainException();
			}
			$content = ( new PageHistoryAccess( $services->getRevisionLookup() ) )->read(
				$title, $params['revid'], $reader, $params['ownerid'] );
			$found = false;
			foreach ( json_decode( $content->getText(), true, 64, JSON_THROW_ON_ERROR )['surfaces'] as $set ) {
				if ( $set['id'] !== $params['surface'] ) {
					continue;
				}
				foreach ( $set['layers'] as $layer ) {
					if ( $layer['id'] === $params['layer'] && isset( $layer['wikiImage'] ) &&
						$layer['wikiImage']['pageId'] === $pin['pageId'] &&
						$layer['wikiImage']['timestamp'] === $pin['timestamp'] &&
						$layer['wikiImage']['sha1'] === $pin['sha1']
					) {
						$found = true;
						break;
					}
				}
				break;
			}
			if ( !$found ) {
				throw new \DomainException();
			}
			$sources->resolve( $content, $reader, [ $params['surface'] ] );
		}
		return $sources->wikiImage( (object)$pin, $reader );
	}

	private function search( MediaWikiServices $services, SourceVersionResolver $sources, string $query ): array {
		if ( $query === '' ) {
			return [];
		}
		$db = $services->getConnectionProvider()->getReplicaDatabase();
		$rows = $db->newSelectQueryBuilder()->select( [ 'page_id', 'img_timestamp', 'img_sha1' ] )
			->from( 'page' )->join( 'image', null, 'page_title = img_name' )
			->where( [ 'page_namespace' => NS_FILE, 'page_is_redirect' => 0,
				$db->expr( 'page_title', IExpression::LIKE,
					new LikeValue( $db->anyString(), str_replace( ' ', '_', $query ), $db->anyString() ) ) ] )
			->orderBy( 'page_title' )->limit( 40 )->caller( __METHOD__ )->fetchResultSet();
		$items = [];
		foreach ( $rows as $row ) {
			$pin = [ 'pageId' => (int)$row->page_id, 'timestamp' => $row->img_timestamp, 'sha1' => $row->img_sha1 ];
			try {
				$file = $sources->wikiImage( (object)$pin, $this->getAuthority() );
				$items[] = $pin + [ 'name' => str_replace( '_', ' ', $file->getName() ) ];
			} catch ( \DomainException $e ) {
				continue;
			}
			if ( count( $items ) === 10 ) {
				break;
			}
		}
		return $items;
	}

	/** @inheritDoc */
	public function getAllowedParams() {
		$id = [ self::PARAM_TYPE => 'integer', self::PARAM_MIN => 1, self::PARAM_MAX => 2147483647,
			self::PARAM_RANGE_ENFORCE => true ];
		$key = [ self::PARAM_TYPE => 'string', self::PARAM_MAX_BYTES => 128 ];
		return [
			'pins' => [ self::PARAM_TYPE => 'string', self::PARAM_MAX_BYTES => 65536 ],
			'search' => [ self::PARAM_TYPE => 'string', self::PARAM_MAX_BYTES => 255 ],
			'check' => [ self::PARAM_TYPE => 'boolean', self::PARAM_DFLT => false ],
			'thumb' => [ self::PARAM_TYPE => 'boolean', self::PARAM_DFLT => false ],
			'ownerid' => $id, 'revid' => $id, 'surface' => $key, 'layer' => $key,
			'pageid' => $id, 'timestamp' => $key, 'sha1' => $key
		];
	}
}
