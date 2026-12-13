import {wavesPng} from './png.ts';
import {STEAM_LOGOS} from './steamStore.ts';

/** Hosts whose files are pictures. */
export const IMAGE_HOSTS = /(^|\.)(steamstatic\.com|akamaihd\.net)$/;

/** Size of the files whose name gives none, by the start of the name. */
const SIZES_BY_PREFIX: ReadonlyArray<readonly [string, number, number]> = [
	['header', 460, 215],
	['library_capsule', 300, 450],
	['library_hero', 960, 310],
	['logo', 640, 360],
];

/** Pixel size of a picture of the store, from its file name. Kept small: the tests draw them. */
function imageSize(file: string): [number, number] {
	const scale = file.includes('_2x.') ? 2 : 1;
	const explicit = /(\d{2,4})x(\d{2,4})/.exec(file);
	const [, width, height] = explicit
		? [file, Number(explicit[1]), Number(explicit[2])]
		: SIZES_BY_PREFIX.find(([prefix]) => file.startsWith(prefix)) ?? [file, 800, 450];
	return [width * scale, height * scale];
}

const pictures = new Map<string, Buffer>();

/**
 * The picture of a URL. The sizes of the same art (`_2x`, `.600x338`…) are the same picture at
 * other resolutions, as on the store.
 * @returns The PNG file, or `null` when the store has no such picture.
 */
export function storePicture(url: URL): Buffer | null {
	if (!IMAGE_HOSTS.test(url.hostname) || (url.pathname.includes('/logo') && !STEAM_LOGOS.has(url.href))) return null;
	const file = url.pathname.split('/').at(-1) ?? '';
	const [width, height] = imageSize(file);
	const seed = file.replace('_2x.', '.').replace(/\.\d+x\d+\./, '.');
	const key = `${width}x${height}:${seed}`;
	let png = pictures.get(key);
	if (!png) {
		png = wavesPng(width, height, seed);
		pictures.set(key, png);
	}
	return png;
}
