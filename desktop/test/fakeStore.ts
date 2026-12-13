import {createServer, type Server} from 'node:http';
import type {AddressInfo} from 'node:net';
import {storePicture} from '../../e2e/support/storePictures.ts';
import {STEAM_API_ANSWERS} from '../../e2e/support/steamStore.ts';

/**
 * The fake store of the end-to-end tests as an HTTP server. The installed application reaches it
 * through its own proxy and network code, which the end-to-end tests replace.
 */
export async function startFakeStore(): Promise<{server: Server; port: number}> {
	const server = createServer((request, response) => {
		const url = new URL(request.url ?? '/', `https://${request.headers.host}`);
		const answer = STEAM_API_ANSWERS[url.href];
		const picture = answer === undefined ? storePicture(url) : null;
		if (answer !== undefined) response.writeHead(200, {'content-type': 'application/json'}).end(answer);
		else if (picture) response.writeHead(200, {'content-type': 'image/png'}).end(picture);
		else response.writeHead(404).end();
	});
	await new Promise<void>((resolve) => void server.listen(0, '127.0.0.1', resolve));
	return {server, port: (server.address() as AddressInfo).port};
}
