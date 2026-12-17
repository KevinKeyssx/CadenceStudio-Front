import LZString from 'lz-string';
import type { SavedProjectRecord, SavedProjectSummary } from './types';

const INDEX_KEY: string = 'cadencia-projects-index';
const PROJECT_PREFIX: string = 'cadencia-project:';
const DB_NAME: string = 'cadencia-media-db';
const DB_VERSION: number = 1;
const STORE_NAME: string = 'blobs';

function openMediaDb(): Promise<IDBDatabase> {
	return new Promise<IDBDatabase>( ( resolve, reject ): void => {
		if ( typeof indexedDB === 'undefined' ) {
			reject( new Error( 'IndexedDB no disponible en este navegador.' ) );
			return;
		}
		const request: IDBOpenDBRequest = indexedDB.open( DB_NAME, DB_VERSION );
		request.onupgradeneeded = (): void => {
			const db: IDBDatabase = request.result;
			if ( !db.objectStoreNames.contains( STORE_NAME ) ) {
				db.createObjectStore( STORE_NAME );
			}
		};
		request.onsuccess = (): void => resolve( request.result );
		request.onerror = (): void => reject( request.error ?? new Error( 'Error al abrir IndexedDB.' ) );
	} );
}

export async function saveMediaBlob( key: string, blob: Blob ): Promise<void> {
	const db: IDBDatabase = await openMediaDb();
	try {
		await new Promise<void>( ( resolve, reject ): void => {
			const tx: IDBTransaction = db.transaction( STORE_NAME, 'readwrite' );
			const store: IDBObjectStore = tx.objectStore( STORE_NAME );
			store.put( blob, key );
			tx.oncomplete = (): void => resolve();
			tx.onerror = (): void => reject( tx.error ?? new Error( 'Error al guardar archivo en IndexedDB.' ) );
		} );
	} finally {
		db.close();
	}
}

export async function getMediaBlob( key: string ): Promise<Blob | null> {
	const db: IDBDatabase = await openMediaDb();
	try {
		return await new Promise<Blob | null>( ( resolve, reject ): void => {
			const tx: IDBTransaction = db.transaction( STORE_NAME, 'readonly' );
			const store: IDBObjectStore = tx.objectStore( STORE_NAME );
			const req: IDBRequest = store.get( key );
			req.onsuccess = (): void => {
				const result: unknown = req.result;
				resolve( result instanceof Blob ? result : null );
			};
			req.onerror = (): void => reject( req.error ?? new Error( 'Error al leer archivo desde IndexedDB.' ) );
		} );
	} finally {
		db.close();
	}
}

export async function deleteMediaBlobs( keys: string[] ): Promise<void> {
	if ( keys.length === 0 ) return;
	const db: IDBDatabase = await openMediaDb();
	try {
		await new Promise<void>( ( resolve, reject ): void => {
			const tx: IDBTransaction = db.transaction( STORE_NAME, 'readwrite' );
			const store: IDBObjectStore = tx.objectStore( STORE_NAME );
			for ( const key of keys ) {
				store.delete( key );
			}
			tx.oncomplete = (): void => resolve();
			tx.onerror = (): void => reject( tx.error ?? new Error( 'Error al eliminar archivos de IndexedDB.' ) );
		} );
	} finally {
		db.close();
	}
}

function collectProjectBlobKeys( record: SavedProjectRecord ): string[] {
	const keys: Set<string> = new Set<string>();
	for ( const slide of record.slides ) {
		if ( slide.blobKey ) keys.add( slide.blobKey );
	}
	if ( record.audioTrack?.blobKey ) {
		keys.add( record.audioTrack.blobKey );
	}
	for ( const track of record.audioPlaylist.tracks ) {
		if ( track.blobKey ) keys.add( track.blobKey );
	}
	return Array.from( keys );
}

function toSummary( record: SavedProjectRecord ): SavedProjectSummary {
	return {
		id				: record.id,
		name			: record.name,
		createdAt		: record.createdAt,
		updatedAt		: record.updatedAt,
		slideCount		: record.slideCount,
		audioSummary	: record.audioSummary,
	};
}

function writeCompressedJson( storageKey: string, value: unknown ): void {
	const json: string = JSON.stringify( value );
	const compressed: string = LZString.compressToUTF16( json );
	localStorage.setItem( storageKey, compressed );
}

function readCompressedJson<T>( storageKey: string ): T | null {
	try {
		const raw: string | null = localStorage.getItem( storageKey );
		if ( !raw ) return null;
		const decompressed: string | null = LZString.decompressFromUTF16( raw );
		if ( !decompressed ) return null;
		return JSON.parse( decompressed ) as T;
	} catch {
		return null;
	}
}

export function listSavedProjects(): SavedProjectSummary[] {
	const list: SavedProjectSummary[] | null = readCompressedJson<SavedProjectSummary[]>( INDEX_KEY );
	if ( !Array.isArray( list ) ) return [];
	return [ ...list ].sort( ( a: SavedProjectSummary, b: SavedProjectSummary ): number => b.updatedAt - a.updatedAt );
}

export function loadProjectRecord( id: string ): SavedProjectRecord | null {
	return readCompressedJson<SavedProjectRecord>( `${PROJECT_PREFIX}${id}` );
}

export function saveProjectRecord( record: SavedProjectRecord ): SavedProjectSummary[] {
	writeCompressedJson( `${PROJECT_PREFIX}${record.id}`, record );

	const currentList: SavedProjectSummary[] = listSavedProjects();
	const nextSummary: SavedProjectSummary = toSummary( record );
	const filtered: SavedProjectSummary[] = currentList.filter(
		( item: SavedProjectSummary ): boolean => item.id !== record.id
	);
	const nextList: SavedProjectSummary[] = [ nextSummary, ...filtered ];
	writeCompressedJson( INDEX_KEY, nextList );
	return nextList;
}

export function renameProjectRecord( id: string, newName: string ): SavedProjectSummary[] {
	const trimmed: string = newName.trim();
	if ( !trimmed ) return listSavedProjects();

	const existing: SavedProjectRecord | null = loadProjectRecord( id );
	if ( existing ) {
		const updated: SavedProjectRecord = {
			...existing,
			name		: trimmed,
			updatedAt	: Date.now(),
		};
		return saveProjectRecord( updated );
	}
	return listSavedProjects();
}

export async function deleteProjectRecord( id: string ): Promise<SavedProjectSummary[]> {
	const target: SavedProjectRecord | null = loadProjectRecord( id );
	localStorage.removeItem( `${PROJECT_PREFIX}${id}` );

	const remaining: SavedProjectSummary[] = listSavedProjects().filter(
		( item: SavedProjectSummary ): boolean => item.id !== id
	);
	writeCompressedJson( INDEX_KEY, remaining );

	if ( target ) {
		const targetKeys: string[] = collectProjectBlobKeys( target );
		if ( targetKeys.length > 0 ) {
			const stillReferenced: Set<string> = new Set<string>();
			for ( const summary of remaining ) {
				const other: SavedProjectRecord | null = loadProjectRecord( summary.id );
				if ( other ) {
					for ( const key of collectProjectBlobKeys( other ) ) {
						stillReferenced.add( key );
					}
				}
			}
			const orphanKeys: string[] = targetKeys.filter( ( k: string ): boolean => !stillReferenced.has( k ) );
			try {
				await deleteMediaBlobs( orphanKeys );
			} catch {
				// Ignore cleanup errors if IndexedDB is unavailable
			}
		}
	}

	return remaining;
}

export function getLocalStorageCompressedBytes(): number {
	let totalChars: number = 0;
	try {
		const indexRaw: string | null = localStorage.getItem( INDEX_KEY );
		if ( indexRaw ) totalChars += indexRaw.length;
		for ( let i = 0; i < localStorage.length; i++ ) {
			const key: string | null = localStorage.key( i );
			if ( key && key.startsWith( PROJECT_PREFIX ) ) {
				const val: string | null = localStorage.getItem( key );
				if ( val ) totalChars += val.length;
			}
		}
	} catch {
		return 0;
	}
	// UTF-16 uses 2 bytes per character
	return totalChars * 2;
}
