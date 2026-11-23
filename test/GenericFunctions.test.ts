import { NodeApiError } from 'n8n-workflow';

import {
	SWEEGO_API_BASE,
	emailRecipient,
	setIfFilled,
	splitList,
	sweegoApiRequest,
	sweegoClientRequest,
	toApiDate,
} from '../nodes/Sweego/GenericFunctions';
import { createExecuteMock } from './helpers';

describe('sweegoApiRequest', () => {
	it('builds a GET request without a body and returns the response', async () => {
		const { ctx, httpRequestWithAuthentication } = createExecuteMock({
			httpImpl: () => ({ result: [] }),
		});

		const result = await sweegoApiRequest.call(ctx as any, 'GET', '/domains', {}, { a: 1 });

		expect(result).toEqual({ result: [] });
		const [name, opts] = httpRequestWithAuthentication.mock.calls[0];
		expect(name).toBe('sweegoApi');
		expect(opts.method).toBe('GET');
		expect(opts.url).toBe(`${SWEEGO_API_BASE}/domains`);
		expect(opts.qs).toEqual({ a: 1 });
		expect(opts.body).toBeUndefined();
	});

	it('attaches the body when there is one', async () => {
		const { ctx, httpRequestWithAuthentication } = createExecuteMock({});

		await sweegoApiRequest.call(ctx as any, 'POST', '/send', { channel: 'email' });

		const [, opts] = httpRequestWithAuthentication.mock.calls[0];
		expect(opts.method).toBe('POST');
		expect(opts.body).toEqual({ channel: 'email' });
	});

	it('wraps transport errors in a NodeApiError', async () => {
		const { ctx } = createExecuteMock({
			httpImpl: () => {
				throw { message: 'boom' };
			},
		});

		await expect(sweegoApiRequest.call(ctx as any, 'GET', '/domains')).rejects.toBeInstanceOf(
			NodeApiError,
		);
	});
});

describe('sweegoClientRequest', () => {
	it('prefixes the route with the client id of the credential', async () => {
		const { ctx, httpRequestWithAuthentication } = createExecuteMock({});

		await sweegoClientRequest.call(ctx as any, 'DELETE', '/webhooks/abc');

		const [, opts] = httpRequestWithAuthentication.mock.calls[0];
		expect(opts.method).toBe('DELETE');
		expect(opts.url).toBe(`${SWEEGO_API_BASE}/clients/client-1/webhooks/abc`);
		expect(opts.body).toBeUndefined();
	});
});

describe('splitList', () => {
	it('trims entries and drops the empty ones', () => {
		expect(splitList(' a@b.com, ,c@d.com ,')).toEqual(['a@b.com', 'c@d.com']);
	});

	it('returns an empty list for undefined and empty values', () => {
		expect(splitList(undefined)).toEqual([]);
		expect(splitList('')).toEqual([]);
	});
});

describe('emailRecipient', () => {
	it('includes the name when given and omits it otherwise', () => {
		expect(emailRecipient('a@b.com', 'Ann')).toEqual({ email: 'a@b.com', name: 'Ann' });
		expect(emailRecipient('a@b.com', '')).toEqual({ email: 'a@b.com' });
		expect(emailRecipient('a@b.com')).toEqual({ email: 'a@b.com' });
	});
});

describe('toApiDate', () => {
	it('keeps the day part of a date-time', () => {
		expect(toApiDate('2026-10-29T16:52:48.466000')).toBe('2026-10-29');
	});
});

describe('setIfFilled', () => {
	it('sets filled values (including false and 0) and skips undefined and empty strings', () => {
		const body: Record<string, unknown> = {};
		setIfFilled(body as any, 'a', 'x');
		setIfFilled(body as any, 'b', false);
		setIfFilled(body as any, 'c', 0);
		setIfFilled(body as any, 'd', undefined);
		setIfFilled(body as any, 'e', '');

		expect(body).toEqual({ a: 'x', b: false, c: 0 });
	});
});
