/**
 * Shareable links: `?url=<page>` opens the app and searches that page at once, so a result can
 * be sent to someone else or kept as a bookmark. The `lang` parameter, when present, is kept.
 */

const PAGE_PARAMETER = 'url';

/** The page given in the address bar, if any. */
export function readSharedPageUrl(location: Pick<Location, 'search'> | undefined = globalThis.location): string | null {
	const value = new URLSearchParams(location?.search ?? '').get(PAGE_PARAMETER)?.trim();
	return value ? value : null;
}

/**
 * Link that opens the app on a given page.
 *
 * The address of the desktop application only exists on that computer, so there the link is the
 * page itself, which can be pasted in any copy of the app.
 * @param pageUrl - Page to search.
 * @param current - Current address of the app; its path and other parameters are kept.
 */
export function buildShareUrl(pageUrl: string, current: string = globalThis.location.href): string {
	const url = new URL(current);
	if (!/^https?:$/.test(url.protocol)) return pageUrl;
	url.hash = '';
	url.searchParams.set(PAGE_PARAMETER, pageUrl);
	return url.href;
}

/**
 * Shows the searched page in the address bar without adding a history entry, so reloading or
 * copying the address repeats the search.
 * @param pageUrl - Searched page, or `null` to remove it.
 */
export function writeSharedPageUrl(pageUrl: string | null): void {
	try {
		const url = new URL(globalThis.location.href);
		if (pageUrl) url.searchParams.set(PAGE_PARAMETER, pageUrl);
		else url.searchParams.delete(PAGE_PARAMETER);
		if (url.href !== globalThis.location.href) globalThis.history.replaceState(globalThis.history.state, '', url);
	} catch {
		// Some embedded browsers forbid changing the address: sharing then needs the share button.
	}
}
