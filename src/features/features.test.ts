import {describe, expect, it} from 'vitest';
import {AppError} from '../core/domain/AppError.ts';
import {makeAsset} from '../testing/fakes.ts';
import {clampAspectRatio, estimateAspectRatio} from './gallery/aspectRatio.ts';
import {buildAssetLabels} from './gallery/assetLabels.ts';
import {defaultSelection, selectionReducer} from './gallery/selection.ts';
import {buildSections} from './gallery/sections.ts';
import {heldAssetIds} from './gallery/useImageAnalysis.ts';
import {aspectRatioName, createImageGrouper, splitIntoGroups} from './gallery/grouping.ts';
import {DEFAULT_PREFERENCES, parsePreferences, PREFERENCES_VERSION} from './preferences/preferences.ts';
import {buildShareUrl, readSharedPageUrl} from './search/shareLink.ts';
import {sortImagesByGroup} from '../core/domain/ImageAsset.ts';
import {EXPECTED_IMAGE_TYPES, hasStoresToSearch, missingImageTypes} from './gallery/imageTypes.ts';
import {
	initialLanguagesState,
	initialOlderArtState,
	initialSearchState,
	olderArtStores,
	searchReducer,
	type SearchState,
	storesToSearchAutomatically,
	storesWithoutOlderArt,
} from './search/searchReducer.ts';
import {
	badgeLocalesOf,
	groupStoresByRegion,
	localeBadgeText,
	localesBadgeText,
	pageStoreOf,
	storeRegionOf,
	withoutHiddenStores,
} from './gallery/localeLabels.ts';

describe('selectionReducer', () => {
	it('toggles single images without mutating the previous state', () => {
		const before = new Set(['a']);
		const after = selectionReducer(before, {type: 'toggle', id: 'b'});
		expect([...after]).toEqual(['a', 'b']);
		expect([...selectionReducer(after, {type: 'toggle', id: 'a'})]).toEqual(['b']);
		expect([...before]).toEqual(['a']);
	});

	it('selects or deselects groups', () => {
		expect([...selectionReducer(new Set(['a']), {
			type: 'set',
			ids: ['b', 'c'],
			selected: true
		})]).toEqual(['a', 'b', 'c']);
		expect([...selectionReducer(new Set(['a', 'b']), {type: 'set', ids: ['a'], selected: false})]).toEqual(['b']);
	});

	it('preselects everything except uncategorised images, mobile crops and add-on art', () => {
		const assets = [
			makeAsset({id: 'a', category: 'cover'}),
			makeAsset({id: 'b', category: 'other'}),
			makeAsset({id: 'c', category: 'artwork', variant: 'mobile'}),
			makeAsset({id: 'd', category: 'cover', addOn: {id: 'dlc-1', name: 'Expansion'}}),
		];
		expect([...defaultSelection(assets)]).toEqual(['a']);
	});
});

describe('buildAssetLabels', () => {
	it('numbers repeated names only', () => {
		const assets = [
			makeAsset({id: '1', variant: 'portrait', category: 'cover'}),
			makeAsset({id: '2', category: 'screenshot'}),
			makeAsset({id: '3', category: 'screenshot'}),
		];
		const labels = buildAssetLabels(
			assets,
			(asset) => (asset.variant === 'portrait' ? 'Portrait cover' : 'Screenshot'),
			(name, index) => `${name} ${index}`,
		);
		expect([...labels.values()]).toEqual(['Portrait cover', 'Screenshot 1', 'Screenshot 2']);
	});
});

describe('aspect ratios', () => {
	it('estimates ratios from the classification', () => {
		expect(estimateAspectRatio({category: 'cover', variant: 'portrait'})).toBeCloseTo(2 / 3);
		expect(estimateAspectRatio({category: 'logo'})).toBe(3);
	});

	it('clamps measured ratios', () => {
		expect(clampAspectRatio(1920, 1080)).toBeCloseTo(16 / 9);
		expect(clampAspectRatio(5000, 100)).toBe(4);
		expect(clampAspectRatio(0, 100)).toBeNull();
	});
});

describe('searchReducer', () => {
	it('moves through the search states', () => {
		const loading = searchReducer(initialSearchState, {type: 'started', host: 'store.playstation.com'});
		expect(loading).toEqual({status: 'loading', host: 'store.playstation.com'});
		const error = new AppError('noImages');
		expect(searchReducer(loading, {type: 'failed', error})).toEqual({status: 'error', error});
		expect(searchReducer(loading, {type: 'cancelled'})).toEqual(initialSearchState);
	});

	it('ignores cancellations when nothing is running', () => {
		const error = {status: 'error', error: new AppError('unknown')} as const;
		expect(searchReducer(error, {type: 'cancelled'})).toBe(error);
	});
});

describe('gallery sections', () => {
	const expansion = {id: 'ADD1', name: 'Expansion'};
	const costume = {id: 'ADD2', name: 'Costume'};
	const assets = [
		makeAsset({id: 'shot', category: 'screenshot'}),
		makeAsset({id: 'cover', category: 'cover'}),
		makeAsset({id: 'costume', category: 'cover', addOn: costume}),
		makeAsset({id: 'expansion', category: 'cover', addOn: expansion}),
		makeAsset({id: 'copy', category: 'logo'}),
	];

	it('lists the categories of the game, then one section per add-on, keeping sections that only have copies', () => {
		const copies = new Map([['copy', {keptId: 'cover', reason: 'identical' as const}]]);
		const sections = buildSections(assets, assets.filter(({id}) => id !== 'copy'), copies);
		expect(sections.map(({
			                     key,
			                     assets: visible,
			                     copies: hidden
		                     }) => [key, visible.map(({id}) => id), hidden.map(({id}) => id)])).toEqual([
			['cover', ['cover'], []],
			['screenshot', ['shot'], []],
			['logo', [], ['copy']],
			['addOn:ADD2', ['costume'], []],
			['addOn:ADD1', ['expansion'], []],
		]);
	});

	it('sorts the game before its add-ons and numbers labels per add-on', () => {
		expect(sortImagesByGroup(assets).map(({id}) => id)).toEqual(['cover', 'shot', 'copy', 'costume', 'expansion']);
		const labels = buildAssetLabels(
			[makeAsset({id: 'a', category: 'cover'}), makeAsset({
				id: 'b',
				category: 'cover',
				addOn: expansion
			}), makeAsset({id: 'c', category: 'cover', addOn: expansion})],
			() => 'Cover',
			(name, index) => `${name} ${index}`,
		);
		expect([...labels.values()]).toEqual(['Cover', 'Cover 1', 'Cover 2']);
	});
});

describe('progressive search', () => {
	const partial = {
		providerId: 'p',
		providerName: 'P',
		sourceUrl: 'https://a.com/',
		title: 'Game',
		assets: [],
		notices: [],
		isComplete: false
	};

	it('shows the partial result, tracks the add-on progress and keeps the images when stopped', () => {
		const loading = searchReducer(initialSearchState, {type: 'started', host: 'a.com'});
		const shown = searchReducer(loading, {type: 'partial', result: partial});
		expect(shown).toEqual({status: 'success', result: partial, related: null, languages: initialLanguagesState, older: initialOlderArtState});
		const progressing = searchReducer(shown, {type: 'progress', progress: {stage: 'addOns', done: 2, total: 5}});
		expect(progressing).toMatchObject({related: {done: 2, total: 5}});
		expect(searchReducer(progressing, {type: 'cancelled'})).toEqual({
			status: 'success',
			result: {...partial, isComplete: true},
			related: null,
			languages: initialLanguagesState,
			older: initialOlderArtState,
		});
		const complete = {...partial, isComplete: true};
		expect(searchReducer(progressing, {type: 'succeeded', result: complete})).toEqual({
			status: 'success',
			result: complete,
			related: null,
			languages: initialLanguagesState,
			older: initialOlderArtState,
		});
	});
});

describe('shared links', () => {
	it('reads and builds links that open a search', () => {
		expect(readSharedPageUrl({search: '?url=https%3A%2F%2Fstore.playstation.com%2Fen-gb%2Fconcept%2F1&lang=fr-FR'})).toBe(
			'https://store.playstation.com/en-gb/concept/1',
		);
		expect(readSharedPageUrl({search: '?url=%20'})).toBeNull();
		expect(buildShareUrl('https://store.playstation.com/x', 'https://app.example/base/?lang=ja-JP#top')).toBe(
			'https://app.example/base/?lang=ja-JP&url=https%3A%2F%2Fstore.playstation.com%2Fx',
		);
		expect(buildShareUrl('https://store.playstation.com/x', 'app://game-art-downloader/')).toBe('https://store.playstation.com/x');
	});
});

describe('preferences', () => {
	it('keeps valid stored values and replaces the rest with defaults', () => {
		expect(parsePreferences({
			sortOrder: 'resolution',
			selectAddOns: true,
			collapseAddOns: 'yes',
			extra: 1
		})).toEqual({
			...DEFAULT_PREFERENCES,
			sortOrder: 'resolution',
			selectAddOns: true,
		});
		expect(parsePreferences({sortOrder: 'random'}).sortOrder).toBe(DEFAULT_PREFERENCES.sortOrder);
		expect(parsePreferences(null)).toEqual(DEFAULT_PREFERENCES);
	});

	it('unfolds every section by default and drops the folding saved by older versions', () => {
		expect(DEFAULT_PREFERENCES.collapseAddOns).toBe(false);
		expect(parsePreferences({collapseAddOns: true}).collapseAddOns).toBe(false);
		expect(parsePreferences({collapseAddOns: true, version: PREFERENCES_VERSION}).collapseAddOns).toBe(true);
	});

	it('selects the add-ons when asked', () => {
		const assets = [makeAsset({id: 'a', category: 'cover'}), makeAsset({
			id: 'd',
			category: 'cover',
			addOn: {id: 'X', name: 'X'}
		})];
		expect([...defaultSelection(assets, {includeAddOns: true})]).toEqual(['a', 'd']);
	});
});

describe('search in other languages', () => {
	const result = {
		providerId: 'p',
		providerName: 'P',
		sourceUrl: 'https://a.com/',
		title: 'Game',
		assets: [makeAsset({id: 'own', category: 'cover'})],
		notices: [],
		isComplete: true,
	};
	const shown: SearchState = {status: 'success', result, related: null, languages: initialLanguagesState, older: initialOlderArtState};
	const withMore = {...result, assets: [...result.assets, makeAsset({id: 'jp', category: 'cover', locales: ['ja-jp']})]};

	it('runs one search at a time, tracks its progress and adds what it found', () => {
		const running = searchReducer(shown, {type: 'languagesStarted', locales: ['ja-jp', 'ko-kr']});
		expect(running).toMatchObject({languages: {running: ['ja-jp', 'ko-kr'], searched: []}});
		// A second search is ignored while the first one runs.
		expect(searchReducer(running, {type: 'languagesStarted', locales: ['fr-fr']})).toBe(running);
		const progressing = searchReducer(running, {type: 'progress', progress: {stage: 'languages', done: 1, total: 2}});
		expect(progressing).toMatchObject({related: {stage: 'languages', done: 1, total: 2}});

		const done = searchReducer(progressing, {type: 'languagesSucceeded', result: withMore, locales: ['ja-jp', 'ko-kr'], blocked: false, stopped: false});
		expect(done).toEqual({
			status: 'success',
			result: withMore,
			related: null,
			languages: {searched: ['ja-jp', 'ko-kr'], running: null, blocked: false, added: 1, hidden: [], error: null},
			older: initialOlderArtState,
		});
		// Progress outside a search is ignored.
		expect(searchReducer(done, {type: 'progress', progress: {stage: 'languages', done: 1, total: 1}})).toBe(done);
		// A later search adds its stores to the ones already searched.
		const again = searchReducer(searchReducer(done, {type: 'languagesStarted', locales: ['fr-fr']}), {
			type: 'languagesSucceeded',
			result: withMore,
			locales: ['fr-fr', 'ja-jp'],
			blocked: false,
			stopped: false,
		});
		expect(again).toMatchObject({languages: {searched: ['ja-jp', 'ko-kr', 'fr-fr'], added: 0}});
	});

	it('keeps the images of a refused or stopped search, but not its stores as searched', () => {
		const running = searchReducer(shown, {type: 'languagesStarted', locales: ['ja-jp']});
		for (const flags of [{blocked: true, stopped: false}, {blocked: false, stopped: true}]) {
			const ended = searchReducer(running, {type: 'languagesSucceeded', result: withMore, locales: ['ja-jp'], ...flags});
			expect(ended).toMatchObject({result: withMore, languages: {searched: [], running: null, blocked: flags.blocked, added: 1}});
		}
		// A new search clears the refusal of the previous one.
		const blocked = searchReducer(running, {type: 'languagesSucceeded', result: withMore, locales: ['ja-jp'], blocked: true, stopped: false});
		expect(searchReducer(blocked, {type: 'languagesStarted', locales: ['ja-jp']})).toMatchObject({languages: {blocked: false, added: null}});
	});

	it('records a failure, and a cancellation keeps the result', () => {
		const running = searchReducer(shown, {type: 'languagesStarted', locales: ['ja-jp']});
		const error = new AppError('network');
		expect(searchReducer(running, {type: 'languagesFailed', error})).toMatchObject({result, languages: {running: null, error}});
		expect(searchReducer(running, {type: 'cancelled'})).toEqual(shown);
		// A finished search cannot be overwritten by a late answer.
		expect(searchReducer(shown, {type: 'languagesSucceeded', result: withMore, locales: [], blocked: false, stopped: false})).toBe(shown);
		expect(searchReducer(shown, {type: 'languagesFailed', error})).toBe(shown);
	});

	it('does not start while the result is still loading, and a new search resets it', () => {
		const partial: SearchState = {...shown, result: {...result, isComplete: false}};
		expect(searchReducer(partial, {type: 'languagesStarted', locales: ['ja-jp']})).toBe(partial);
		const done = searchReducer(searchReducer(shown, {type: 'languagesStarted', locales: ['ja-jp']}), {
			type: 'languagesSucceeded',
			result: withMore,
			locales: ['ja-jp'],
			blocked: false,
			stopped: false,
		});
		const next = searchReducer(searchReducer(done, {type: 'started', host: 'b.com'}), {type: 'succeeded', result});
		expect(next).toMatchObject({languages: initialLanguagesState});
	});
});

describe('store preferences and labels', () => {
	it('remembers the DLC choice, but not the stores: each new link starts with none', () => {
		expect(DEFAULT_PREFERENCES.languageAddOns).toBe(true);
		expect(parsePreferences({languageAddOns: false}).languageAddOns).toBe(false);
		// Stores saved by an older version are dropped.
		expect(parsePreferences({languageStores: ['ja-jp']})).not.toHaveProperty('languageStores');
	});

	it('groups the stores by region in a fixed order', () => {
		expect(storeRegionOf('en-us')).toBe('americas');
		expect(storeRegionOf('fr-ca')).toBe('americas');
		expect(storeRegionOf('pt-pt')).toBe('europe');
		expect(storeRegionOf('ar-ae')).toBe('middleEast');
		expect(storeRegionOf('zh-hant-hk')).toBe('asiaPacific');
		expect(storeRegionOf('xx-zz')).toBe('other');
		expect(groupStoresByRegion(['ja-jp', 'xx-zz', 'de-de', 'en-us', 'ko-kr'])).toEqual([
			{region: 'americas', locales: ['en-us']},
			{region: 'europe', locales: ['de-de']},
			{region: 'asiaPacific', locales: ['ja-jp', 'ko-kr']},
			{region: 'other', locales: ['xx-zz']},
		]);
		expect(groupStoresByRegion([])).toEqual([]);
	});

	it('writes short badges for store locales', () => {
		expect(localeBadgeText('ja-jp')).toBe('JA-JP');
		expect(localeBadgeText('zh-hant-hk')).toBe('ZH-HANT-HK');
		// Hong Kong has a store in each script: the codes must differ.
		expect(localeBadgeText('zh-hans-hk')).toBe('ZH-HANS-HK');
		expect(localesBadgeText(['ja-jp'])).toBe('JA-JP');
		expect(localesBadgeText(['ja-jp', 'ko-kr', 'zh-hant-tw'])).toBe('JA-JP +2');
		expect(localesBadgeText([])).toBe('');
	});
});

describe('search for older art', () => {
	const result = {
		providerId: 'p',
		providerName: 'P',
		sourceUrl: 'https://a.com/',
		title: 'Game',
		assets: [makeAsset({id: 'own', category: 'cover'})],
		notices: [],
		isComplete: true,
	};
	const shown: SearchState = {status: 'success', result, related: null, languages: initialLanguagesState, older: initialOlderArtState};
	const withOlder = {...result, assets: [...result.assets, makeAsset({id: 'old', category: 'cover', version: {kind: 'archived', date: '2021-01-20T00:00:00.000Z'}})]};

	it('runs alone, tracks its progress, adds what it found and is not offered again', () => {
		const running = searchReducer(shown, {type: 'olderStarted', locales: []});
		expect(running).toMatchObject({older: {isRunning: true}});
		// Neither search starts while the other one runs.
		expect(searchReducer(running, {type: 'languagesStarted', locales: ['ja-jp']})).toBe(running);
		expect(searchReducer(searchReducer(shown, {type: 'languagesStarted', locales: ['ja-jp']}), {type: 'olderStarted', locales: []})).toMatchObject({older: {isRunning: false}});
		expect(searchReducer(running, {type: 'progress', progress: {stage: 'olderArt', done: 1, total: 5}})).toMatchObject({related: {done: 1}});

		const done = searchReducer(running, {type: 'olderSucceeded', result: withOlder, blocked: false, stopped: false});
		expect(done).toMatchObject({older: {isRunning: false, searched: true, added: 1, blocked: false}, related: null});
	});

	it('can run again after a refusal or a stop, and a cancellation keeps the result', () => {
		const running = searchReducer(shown, {type: 'olderStarted', locales: []});
		expect(searchReducer(running, {type: 'olderSucceeded', result: withOlder, blocked: true, stopped: false})).toMatchObject({
			older: {searched: false, blocked: true, added: 1},
		});
		expect(searchReducer(running, {type: 'olderSucceeded', result: withOlder, blocked: false, stopped: true})).toMatchObject({older: {searched: false}});
		expect(searchReducer(running, {type: 'cancelled'})).toMatchObject({result, older: {isRunning: false}});
		const error = new AppError('network');
		expect(searchReducer(running, {type: 'olderFailed', error})).toMatchObject({older: {isRunning: false, error}});
	});

	it('shows the images as they are found, and counts every search when one was incomplete', () => {
		const running = searchReducer(shown, {type: 'olderStarted', locales: []});
		const partial = searchReducer(running, {type: 'olderPartial', result: withOlder});
		expect(partial).toMatchObject({result: withOlder, older: {isRunning: true}});
		// Not after the search ended.
		expect(searchReducer(shown, {type: 'olderPartial', result: withOlder})).toBe(shown);

		const incomplete = searchReducer(partial, {type: 'olderSucceeded', result: withOlder, blocked: false, incomplete: true, stopped: false});
		expect(incomplete).toMatchObject({older: {searched: false, incomplete: true, added: 1}});

		// The second search reads what was missing and finds one more image.
		const again = searchReducer(incomplete, {type: 'olderStarted', locales: []});
		expect(again).toMatchObject({older: {isRunning: true, incomplete: false, added: 1}});
		const withMore = {...withOlder, assets: [...withOlder.assets, makeAsset({id: 'older', category: 'logo'})]};
		expect(searchReducer(again, {type: 'olderSucceeded', result: withMore, blocked: false, stopped: false})).toMatchObject({
			older: {searched: true, incomplete: false, added: 2},
		});
	});

	it('remembers the stores asked for and the stores read in full', () => {
		const running = searchReducer(shown, {type: 'olderStarted', locales: ['ja-jp', 'de-de']});
		expect(running).toMatchObject({older: {attemptedStores: ['ja-jp', 'de-de']}});
		const done = searchReducer(running, {type: 'olderSucceeded', result: withOlder, blocked: false, incomplete: true, stopped: false, completeLocales: ['ja-jp']});
		expect(done).toMatchObject({older: {searchedStores: ['ja-jp'], attemptedStores: ['ja-jp', 'de-de'], incomplete: true}});
	});

	it('remembers the days of a search of a range, which does not stand for the search of every month', () => {
		const range = {from: '2026-11-01', to: '2026-12-08'};
		const running = searchReducer(shown, {type: 'olderStarted', locales: [], range});
		expect(running).toMatchObject({older: {isRunning: true, range, fullSearchStarted: false}});
		const done = searchReducer(running, {type: 'olderSucceeded', result: withOlder, blocked: false, stopped: false});
		// The search of every month is still offered.
		expect(done).toMatchObject({older: {isRunning: false, searched: false, fullSearchStarted: false, range, added: 1}});

		const full = searchReducer(done, {type: 'olderStarted', locales: []});
		expect(full).toMatchObject({older: {range: null, fullSearchStarted: true}});
		const fullDone = searchReducer(full, {type: 'olderSucceeded', result: withOlder, blocked: false, stopped: false});
		expect(fullDone).toMatchObject({older: {searched: true}});
		// A range searched later keeps the search of every month done.
		const later = searchReducer(searchReducer(fullDone, {type: 'olderStarted', locales: [], range}), {type: 'olderSucceeded', result: withOlder, blocked: false, incomplete: true, stopped: false});
		expect(later).toMatchObject({older: {searched: true, fullSearchStarted: true, range, incomplete: true}});
	});
});

describe('stores of the older art', () => {
	const languages = {...initialLanguagesState, searched: ['ja-jp', 'de-de', 'fr-fr'], hidden: ['fr-fr']};
	const searchedOnce = {...initialOlderArtState, added: 2, searched: true, fullSearchStarted: true, searchedStores: ['ja-jp'], attemptedStores: ['ja-jp']};

	it('are the stores searched in other languages and shown, apart from the store of the link', () => {
		expect(olderArtStores(languages, 'es-es')).toEqual(['ja-jp', 'de-de']);
		expect(olderArtStores({...languages, searched: ['es-es', 'ja-jp']}, 'es-es')).toEqual(['ja-jp']);
	});

	it('lists the stores whose older art is not read in full', () => {
		expect(storesWithoutOlderArt(['ja-jp', 'de-de'], searchedOnce)).toEqual(['de-de']);
	});

	it('searches a store shown after a search of older art once, without asking', () => {
		// Before any search of older art, nothing starts alone.
		expect(storesToSearchAutomatically(['ja-jp', 'de-de'], initialOlderArtState)).toEqual([]);
		// A store shown later: every store shown is read (the ones read in full cost nothing).
		expect(storesToSearchAutomatically(['ja-jp', 'de-de'], searchedOnce)).toEqual(['ja-jp', 'de-de']);
		// Once asked for, a store that the archive did not finish waits for the user.
		expect(storesToSearchAutomatically(['ja-jp', 'de-de'], {...searchedOnce, attemptedStores: ['ja-jp', 'de-de']})).toEqual([]);
		// Not while a search runs, nor after a refusal.
		expect(storesToSearchAutomatically(['ja-jp', 'de-de'], {...searchedOnce, isRunning: true})).toEqual([]);
		expect(storesToSearchAutomatically(['ja-jp', 'de-de'], {...searchedOnce, blocked: true})).toEqual([]);
		// After a search of a range of days alone, a store shown later waits for the user.
		const rangeOnly = {...searchedOnce, searched: false, fullSearchStarted: false, range: {from: '2026-11-01', to: '2026-12-08'}};
		expect(storesToSearchAutomatically(['ja-jp', 'de-de'], rangeOnly)).toEqual([]);
	});
});

describe('hidden stores', () => {
	const result = {
		providerId: 'p',
		providerName: 'P',
		sourceUrl: 'https://a.com/',
		title: 'Game',
		assets: [makeAsset({id: 'own', category: 'cover'}), makeAsset({id: 'jp', category: 'cover', locales: ['ja-jp']})],
		notices: [],
		isComplete: true,
	};
	const shown: SearchState = {
		status: 'success',
		result,
		related: null,
		languages: {...initialLanguagesState, searched: ['ja-jp', 'ko-kr']},
		older: initialOlderArtState,
	};

	it('hides and shows stores without searching them again', () => {
		const hidden = searchReducer(shown, {type: 'languagesVisibility', locales: ['ja-jp', 'ko-kr'], visible: false});
		expect(hidden).toMatchObject({result, languages: {searched: ['ja-jp', 'ko-kr'], hidden: ['ja-jp', 'ko-kr'], running: null}});
		const again = searchReducer(hidden, {type: 'languagesVisibility', locales: ['ja-jp'], visible: true});
		expect(again).toMatchObject({languages: {hidden: ['ko-kr'], searched: ['ja-jp', 'ko-kr']}});
		// Hiding twice changes nothing more; a new search starts with every store shown.
		expect(searchReducer(hidden, {type: 'languagesVisibility', locales: ['ja-jp'], visible: false})).toMatchObject({languages: {hidden: ['ja-jp', 'ko-kr']}});
		expect(searchReducer(searchReducer(hidden, {type: 'started', host: 'b.com'}), {type: 'succeeded', result})).toMatchObject({languages: {hidden: []}});
		expect(searchReducer(initialSearchState, {type: 'languagesVisibility', locales: ['ja-jp'], visible: false})).toBe(initialSearchState);
	});

	it('keeps the hidden stores after a later search', () => {
		const hidden = searchReducer(shown, {type: 'languagesVisibility', locales: ['ja-jp'], visible: false});
		const running = searchReducer(hidden, {type: 'languagesStarted', locales: ['fr-fr']});
		const done = searchReducer(running, {type: 'languagesSucceeded', result, locales: ['fr-fr'], blocked: false, stopped: false});
		expect(done).toMatchObject({languages: {hidden: ['ja-jp'], searched: ['ja-jp', 'ko-kr', 'fr-fr']}});
	});

	it('leaves out only the images found in hidden stores alone', () => {
		const assets = [
			makeAsset({id: 'own'}),
			makeAsset({id: 'jp', locales: ['ja-jp']}),
			makeAsset({id: 'jp-kr', locales: ['ja-jp', 'ko-kr']}),
			makeAsset({id: 'kr', locales: ['ko-kr']}),
		];
		expect(withoutHiddenStores(assets, new Set())).toBe(assets);
		expect(withoutHiddenStores(assets, new Set(['ja-jp'])).map(({id}) => id)).toEqual(['own', 'jp-kr', 'kr']);
		expect(withoutHiddenStores(assets, new Set(['ja-jp', 'ko-kr'])).map(({id}) => id)).toEqual(['own']);
	});

	it('hides the images of the page when the store of the link is hidden', () => {
		const assets = [makeAsset({id: 'own'}), makeAsset({id: 'jp', locales: ['ja-jp']})];
		expect(withoutHiddenStores(assets, new Set(['en-us']), 'en-us').map(({id}) => id)).toEqual(['jp']);
		expect(withoutHiddenStores(assets, new Set(['ja-jp']), 'en-us').map(({id}) => id)).toEqual(['own']);
		// Without a known store, the images of the page are always shown.
		expect(withoutHiddenStores(assets, new Set(['en-us'])).map(({id}) => id)).toEqual(['own', 'jp']);
	});

	it('shows the store of the link on its own images once images of other stores are shown', () => {
		const own = makeAsset({id: 'own'});
		const japanese = makeAsset({id: 'jp', locales: ['ja-jp', 'ko-kr']});
		// Only the images of the page: no store is shown.
		expect(pageStoreOf([own], 'en-us')).toBeNull();
		expect(badgeLocalesOf(own, pageStoreOf([own], 'en-us'))).toEqual([]);
		// With images of another store, the images of the page show the store of the link.
		const pageStore = pageStoreOf([own, japanese], 'en-us');
		expect(pageStore).toBe('en-us');
		expect(badgeLocalesOf(own, pageStore)).toEqual(['en-us']);
		expect(badgeLocalesOf(japanese, pageStore)).toEqual(['ja-jp', 'ko-kr']);
		// A page without a known store shows nothing.
		expect(pageStoreOf([own, japanese], null)).toBeNull();
	});
});

describe('missing kinds of art', () => {
	it('lists the expected kinds of game art that a result lacks, in a fixed order', () => {
		const assets = [
			makeAsset({id: 'square', category: 'cover', variant: 'square'}),
			makeAsset({id: 'shot', category: 'screenshot'}),
			makeAsset({id: 'jp-logo', category: 'logo', locales: ['ja-jp']}),
			// The art of an add-on does not count for the game.
			makeAsset({id: 'dlc-character', category: 'artwork', variant: 'character', addOn: {id: 'dlc:X', name: 'X'}}),
		];
		expect(missingImageTypes(assets)).toEqual([
			{category: 'cover', variant: 'portrait'},
			{category: 'cover', variant: 'wide'},
			{category: 'artwork', variant: 'backgroundLayer'},
			{category: 'artwork', variant: 'character'},
		]);
	});

	it('lists nothing when every expected kind is there, and everything for an empty result', () => {
		const complete = EXPECTED_IMAGE_TYPES.map((type, index) => makeAsset({id: String(index), ...type}));
		expect(missingImageTypes(complete)).toEqual([]);
		expect(missingImageTypes([])).toEqual(EXPECTED_IMAGE_TYPES);
	});

	it('uses the kinds that the stores of the site publish, when the site gives them', () => {
		// Like Nintendo: no portrait cover, logo or console layers to expect.
		const expected = [{category: 'cover', variant: 'square'}, {category: 'cover', variant: 'wide'}, {category: 'screenshot'}] as const;
		expect(missingImageTypes([makeAsset({id: 'hero', category: 'cover', variant: 'wide'})], expected)).toEqual([
			{category: 'cover', variant: 'square'},
			{category: 'screenshot'},
		]);
	});

	it('knows when every store of the other regions was searched', () => {
		const search = {pageLocale: 'es-es', locales: ['en-us', 'es-es', 'ja-jp']};
		expect(hasStoresToSearch(search, [])).toBe(true);
		expect(hasStoresToSearch(search, ['en-us'])).toBe(true);
		// The store of the page counts as read.
		expect(hasStoresToSearch(search, ['en-us', 'ja-jp'])).toBe(false);
		expect(hasStoresToSearch(undefined, [])).toBe(false);
	});
});

describe('heldAssetIds', () => {
	const page = [makeAsset({id: 'cover'}), makeAsset({id: 'shot'})];
	const added = [...page, makeAsset({id: 'cover-ja-jp', locales: ['ja-jp']})];

	it('holds nothing before the first analysis ends: the gallery shows the images at once', () => {
		expect(heldAssetIds(added, null).size).toBe(0);
	});

	it('holds the images that the last analysis did not see, until an analysis includes them', () => {
		expect([...heldAssetIds(added, new Set(['cover', 'shot']))]).toEqual(['cover-ja-jp']);
		expect(heldAssetIds(added, new Set(['cover', 'shot', 'cover-ja-jp'])).size).toBe(0);
	});

	it('holds nothing when images were only removed, as when a store is hidden', () => {
		expect(heldAssetIds(page, new Set(['cover', 'shot', 'cover-ja-jp'])).size).toBe(0);
	});
});

const size = (width: number, height: number) => ({width, height});

describe('grouping', () => {
	const wide = makeAsset({id: 'wide', category: 'cover'});
	const wide2 = makeAsset({id: 'wide2', category: 'cover', locales: ['ja-jp']});
	const portrait = makeAsset({id: 'portrait', category: 'cover', locales: ['de-de', 'ja-jp']});
	const unknown = makeAsset({id: 'unknown', category: 'cover', version: {kind: 'archived', date: '2019-03-01T00:00:00.000Z'}});
	const assets = [wide, wide2, portrait, unknown];
	const inspections = new Map([
		[wide.id, {dimensions: size(3840, 2160)}],
		[wide2.id, {dimensions: size(1920, 1080)}],
		[portrait.id, {dimensions: size(1440, 2160)}],
	]);
	const context = {inspections, assets, pageLocale: 'es-es'};
	const groups = (grouping: Parameters<typeof createImageGrouper>[0]) => {
		const groupOf = createImageGrouper(grouping, context);
		return groupOf ? splitIntoGroups(assets, groupOf).map(({key, assets: members}) => [key, members.map(({id}) => id)]) : null;
	};

	it('makes no groups for none', () => {
		expect(groups('none')).toBeNull();
	});

	it('groups by size from the largest, unknown sizes last', () => {
		expect(groups('resolution')).toEqual([['3840x2160', ['wide']], ['1440x2160', ['portrait']], ['1920x1080', ['wide2']], ['unknown', ['unknown']]]);
	});

	it('groups by shape from the widest, with the names of the common shapes', () => {
		expect(groups('aspectRatio')).toEqual([['16:9', ['wide', 'wide2']], ['2:3', ['portrait']], ['unknown', ['unknown']]]);
		expect(aspectRatioName(size(460, 215)).name).toBe('2.14:1');
		expect(aspectRatioName(size(1000, 1850)).name).toBe('1:1.85');
	});

	it('groups by date: the current art first, then the older art by year', () => {
		const pastEvent = makeAsset({id: 'past', version: {kind: 'pastSeasonal'}});
		const recent = makeAsset({id: 'recent', version: {kind: 'archived', date: '2024-12-15T00:00:00.000Z'}});
		const groupOf = createImageGrouper('date', context);
		expect(groupOf && splitIntoGroups([unknown, recent, wide, pastEvent], groupOf).map(({key}) => key)).toEqual(['current', 'pastEvents', '2024', '2019']);
	});

	it('groups by store: the store of the link first, an image of several stores with the first one', () => {
		expect(groups('language')).toEqual([['es-es', ['wide', 'unknown']], ['de-de', ['portrait']], ['ja-jp', ['wide2']]]);
	});

	it('gathers the images of a group that are not next to each other', () => {
		const groupOf = createImageGrouper('aspectRatio', context);
		expect(groupOf && splitIntoGroups([wide, portrait, wide2], groupOf).map(({assets: members}) => members.length)).toEqual([2, 1]);
	});

	it('remembers a valid grouping and replaces an unknown one', () => {
		expect(parsePreferences({groupBy: 'language'}).groupBy).toBe('language');
		expect(parsePreferences({groupBy: 'colour'}).groupBy).toBe(DEFAULT_PREFERENCES.groupBy);
	});
});
