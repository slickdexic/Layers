/** Transfer only between live editors. The OS clipboard carries a random handle. */
( function () {
	'use strict';

	const { check, refuse, insert } = window.Layers.SelectionTransfer;
	const unavailable = 'layers-clipboard-unavailable';
	const pdfLimit = new Error( 'layers-clipboard-pdf-rate-limited' );
	const identifier = /^[a-f0-9]{32}$/;
	const room = ( account, id ) => new window.BroadcastChannel( 'Layers:clipboard:' + account + ':' + id );

	function scope( editor ) {
		const user = mw.config.get( 'wgUserName' ), id = mw.config.get( 'wgUserId' );
		const wiki = mw.config.get( 'wgWikiID' ) || mw.config.get( 'wgDBname' );
		check( user && id > 0 && wiki );
		const account = JSON.stringify( [ wiki, mw.config.get( 'wgScriptPath' ), user, id ] );
		const bridge = editor.apiManager.pageOwnedBridge;
		const name = bridge?.getName?.() || editor.stateManager.get( 'currentSetName' ) || editor.config.initialSetName;
		const key = JSON.stringify( [ account, editor.filename, name, editor.config.pageOwned?.owner ] );
		return { account, key, user, id, bridge };
	}

	// Always recheck access.
	function access( editor, identity ) {
		const api = editor.apiManager.api;
		const { bridge, user: assertuser, id } = identity;
		const get = params => api.get( { ...params, formatversion: 2, assertuser } );
		const session = bridge?.session;
		const creation = editor.apiManager.pageOwnedCreation;
		if ( !session && creation && editor.config.pageOwned?.pdfCreation ) {
			return async () => {
				try {
					await creation.checkClipboardAccess( assertuser );
				} catch ( error ) {
					throw error?.code === 'ratelimited' ? pdfLimit : error;
				}
			};
		}
		const revision = session?._revisionId;
		const owner = session?._owner;
		const pageId = session?._pageId;
		const surface = session?._surfaceId;
		const legacy = editor.stateManager.get( 'currentLayerSetId' );
		const file = editor.filename, page = editor.page || 1;
		return async () => {
			if ( session && !session._newSurface ) {
				const binding = 'v1:' + pageId + ':' + surface;
				const response = await get( { action: 'layersread', owner, revid: revision, binding, controls: 1 } );
				const bound = response.layersread.bindings[ binding ];
				check( bound.editUrl && bound.pageId === pageId && bound.revisionId === revision &&
					bound.surface.id === surface );
				return;
			}
			check( session || !editor.config.pageOwned );
			const { query } = await get( { action: 'query', meta: 'userinfo', uiprop: 'rights',
				...( session ? { pageids: pageId, prop: 'info|revisions', intestactions: 'edit', rvprop: 'ids' } : {} ) } );
			check( query.userinfo.id === id && query.userinfo.rights.includes( 'editlayers' ) );
			if ( session ) {
				const current = query.pages[ 0 ];
				check( current.pageid === pageId && current.actions.edit && current.revisions[ 0 ].revid === revision );
			} else {
				const { layersinfo } = await get( { action: 'layersinfo', filename: file, page,
					...( legacy ? { layersetid: legacy } : {} ) } );
				check( layersinfo && ( !legacy || Number( layersinfo.layerset.id ) === Number( legacy ) ) );
			}
		};
	}

	function current( input, identity ) {
		check( input.ready() );
		const now = scope( input.cm.editor );
		check( now.key === identity.key && now.bridge === identity.bridge );
	}

	function stop( input ) {
		input.cancelPaste?.();
		input.endOffer?.();
	}

	function offer( input, id ) {
		const { editor, clipboardController } = input.cm;
		try {
			const identity = scope( editor );
			const authorize = access( editor, identity );
			if ( !clipboardController.clipboard.length ) { return; }
			const snapshot = JSON.stringify( clipboardController.clipboard );
			const channel = room( identity.account, id );
			const end = () => {
				channel.close();
				unsubscribe?.();
				input.endOffer = null;
			};
			const unsubscribe = editor.stateManager.subscribe( 'currentSetName', end );
			input.endOffer = end;
			channel.onmessage = async ( { data } ) => {
				if ( !identifier.test( data?.reply ) ) { return; }
				const reply = room( identity.account, data.reply );
				try {
					current( input, identity );
					// Presence alone grants no read access.
					if ( data.confirm !== 'live' ) { await authorize(); }
					current( input, identity );
					check( input.endOffer === end );
					reply.postMessage( data.confirm ? true : snapshot );
				} catch ( error ) {
					// Never forward API details.
					reply.postMessage( error === pdfLimit ? pdfLimit.message : false );
				} finally {
					reply.close();
				}
			};
		} catch ( error ) {
			// An anonymous or isolated editor can still paste locally.
		}
	}

	function request( id, account, signal, confirm = false ) {
		return new Promise( ( resolve, reject ) => {
			const reply = Array.from( crypto.getRandomValues( new Uint8Array( 16 ) ),
				n => n.toString( 16 ).padStart( 2, '0' ) ).join( '' );
			const receiver = room( account, reply );
			const cancel = () => finish( false );
			const timer = setTimeout( cancel, 8000 );
			function finish( data ) {
				clearTimeout( timer );
				signal.removeEventListener( 'abort', cancel );
				receiver.close();
				if ( data === pdfLimit.message ) {
					reject( pdfLimit );
				} else if ( confirm ? data === true : typeof data === 'string' && data ) {
					resolve( data );
				} else {
					reject( new Error( unavailable ) );
				}
			}
			receiver.onmessage = event => finish( event.data );
			signal.addEventListener( 'abort', cancel );
			const sender = room( account, id );
			sender.postMessage( { reply, confirm } );
			sender.close();
		} );
	}

	async function paste( input, id ) {
		input.cancelPaste?.();
		const abort = new window.AbortController();
		input.cancelPaste = () => abort.abort();
		const cm = input.cm, editor = cm.editor;
		const json = window.Layers.SelectionJson;
		let invalid = false;
		try {
			const identity = scope( editor );
			const target = json.target( editor );
			const authorize = access( editor, identity );
			const selection = () => JSON.stringify( [ cm.getSelectedLayerIds(), cm.currentTool ] );
			const selected = selection();
			const active = () => {
				check( !abort.signal.aborted && selection() === selected &&
					( cm.interactionController?.getMode?.() || 'none' ) === 'none' );
				current( input, identity );
				target.current();
			};
			const text = await request( id, identity.account, abort.signal );
			active();
			invalid = true;
			const layers = json.parse( editor, text );
			const clipboard = cm.clipboardController;
			const plan = insert( editor.layers, layers, () => clipboard.generateLayerId( editor ), 'paste' );
			check( plan.copies.some( layer => {
				if ( layer.type === 'group' ) { return false; }
				const b = cm.getLayerBounds( layer );
				return b && b.left < cm.canvas.width && b.top < cm.canvas.height && b.right >= 0 && b.bottom >= 0;
			} ) );
			const images = await json.loadImages( plan.copies, active );
			invalid = false;
			active();
			// Recheck both tabs after loading images.
			await authorize();
			active();
			await request( id, identity.account, abort.signal, true );
			active();
			// Recheck images after both editors.
			if ( images ) {
				invalid = true;
				await images.verify( null, plan.copies );
				active();
				invalid = false;
				await request( id, identity.account, abort.signal, 'live' );
				active();
			}
			clipboard.commit( plan.next, plan.roots );
		} catch ( error ) {
			if ( !abort.signal.aborted && !input.closed ) {
				const message = error === pdfLimit ? pdfLimit.message : unavailable;
				refuse( invalid ? undefined : message );
			}
		} finally {
			if ( !abort.signal.aborted ) {
				abort.abort();
				input.cancelPaste = null;
			}
		}
	}

	window.Layers.EditorClipboard = { offer, stop, paste };
}() );
