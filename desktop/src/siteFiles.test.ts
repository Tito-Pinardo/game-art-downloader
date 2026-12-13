import {join, resolve} from 'node:path';
import {describe, expect, it} from 'vitest';
import {contentTypeOf, resolveSiteFile} from './siteFiles.ts';

const ROOT = resolve('site');

describe('resolveSiteFile', () => {
	it('serves the page at the root and the files by their path', () => {
		expect(resolveSiteFile(ROOT, '/')).toBe(join(ROOT, 'index.html'));
		expect(resolveSiteFile(ROOT, '/assets/a%20b.js')).toBe(join(ROOT, 'assets', 'a b.js'));
	});

	it.each(['/../secret', '/..%2f..%2fsecret', '/%2e%2e/site-other/x', '/%', '/a%00.js'])('refuses %s', (pathname) => {
		expect(resolveSiteFile(ROOT, pathname)).toBeNull();
	});
});

describe('contentTypeOf', () => {
	it('knows the files of the build', () => {
		expect(contentTypeOf('index.HTML')).toBe('text/html; charset=utf-8');
		expect(contentTypeOf('file.bin')).toBe('application/octet-stream');
	});
});
