import {extname, resolve, sep} from 'node:path';

const CONTENT_TYPES: Readonly<Record<string, string>> = {
	'.css': 'text/css; charset=utf-8',
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.woff2': 'font/woff2',
};

/**
 * File of the built site for the path of a request.
 * @param root - Folder of the built site.
 * @param pathname - Path of the URL, still encoded.
 * @returns The absolute path, or `null` when the request is malformed or leaves the folder.
 */
export function resolveSiteFile(root: string, pathname: string): string | null {
	let decoded: string;
	try {
		decoded = decodeURIComponent(pathname);
	} catch {
		return null;
	}
	if (decoded.includes('\0')) return null;
	const base = resolve(root);
	const file = resolve(base, `.${decoded === '/' ? '/index.html' : decoded}`);
	return file.startsWith(base + sep) ? file : null;
}

/** Content type of a file of the built site. */
export function contentTypeOf(file: string): string {
	return CONTENT_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream';
}
