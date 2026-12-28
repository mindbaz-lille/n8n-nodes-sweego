import { createHmac } from 'crypto';

import { SweegoTrigger, isValidSignature } from '../nodes/SweegoTrigger/SweegoTrigger.node';
import { createHookMock, createLoadOptionsMock, createWebhookMock } from './helpers';

const node = new SweegoTrigger();
const hooks = node.webhookMethods.default;
const { getEventTypes, getDomains } = node.methods.loadOptions;

// Base64 secret, as returned by Sweego, and a signature helper mirroring the doc.
const SECRET = Buffer.from('a-sweego-webhook-secret-key-0123').toString('base64');
const sign = (id: string, timestamp: string, body: string, secret = SECRET) =>
	createHmac('sha256', Buffer.from(secret, 'base64'))
		.update(`${id}.${timestamp}.${body}`)
		.digest('base64');

const notFound = () => {
	throw { httpCode: '404', message: 'not found' };
};

describe('SweegoTrigger - getEventTypes', () => {
	const events = [
		{ id: 1, channel_id: 1, event_type: 'email_sent' },
		{ id: 3, channel_id: 1, event_type: 'soft-bounce' },
		{ id: 9, channel_id: 2, event_type: 'sms_undelivered' },
	];

	it('lists the events of the email channel with readable names', async () => {
		const { ctx, httpRequest } = createLoadOptionsMock({ channel: 'email', events });

		const result = await getEventTypes.call(ctx as any);

		expect(result).toEqual([
			{ name: 'Email Sent', value: 1 },
			{ name: 'Soft Bounce', value: 3 },
		]);
		expect(httpRequest).toHaveBeenCalledWith({
			method: 'GET',
			url: 'https://api.sweego.io/channels/webhooks/events',
			json: true,
		});
	});

	it('lists the events of the SMS channel', async () => {
		const { ctx } = createLoadOptionsMock({ channel: 'sms', events });

		expect(await getEventTypes.call(ctx as any)).toEqual([
			{ name: 'Sms Undelivered', value: 9 },
		]);
	});
});

describe('SweegoTrigger - getDomains', () => {
	it('lists the verified domains of the client', async () => {
		const { ctx, httpRequestWithAuthentication } = createLoadOptionsMock({
			domains: [{ domain: 'example.com', uuid: 'd-1' }],
		});

		expect(await getDomains.call(ctx as any)).toEqual([{ name: 'example.com', value: 'd-1' }]);

		const [, opts] = httpRequestWithAuthentication.mock.calls[0] as any[];
		expect(opts.url).toBe('https://api.sweego.io/clients/client-1/domains');
		expect(opts.qs).toEqual({ is_verified: true });
	});
});

describe('SweegoTrigger - checkExists', () => {
	it('is false when no webhook is stored', async () => {
		const { ctx, httpRequestWithAuthentication } = createHookMock();

		expect(await hooks.checkExists.call(ctx as any)).toBe(false);
		expect(httpRequestWithAuthentication).not.toHaveBeenCalled();
	});

	it('is true when the stored webhook exists on Sweego for the current URL', async () => {
		const { ctx, httpRequestWithAuthentication } = createHookMock({
			staticData: { webhookUuid: 'w-1' },
			httpImpl: () => ({ uuid: 'w-1', endpoint_url: 'https://n8n.example.com/webhook/abc' }),
		});

		expect(await hooks.checkExists.call(ctx as any)).toBe(true);

		const [, opts] = httpRequestWithAuthentication.mock.calls[0];
		expect(opts.method).toBe('GET');
		expect(opts.url).toBe('https://api.sweego.io/clients/client-1/webhooks/w-1');
	});

	it('is false when the stored webhook points to another URL, and keeps its id', async () => {
		const { ctx, staticData } = createHookMock({
			staticData: { webhookUuid: 'w-1' },
			httpImpl: () => ({
				uuid: 'w-1',
				endpoint_url: 'https://n8n.example.com/webhook-test/abc',
			}),
		});

		expect(await hooks.checkExists.call(ctx as any)).toBe(false);
		expect(staticData.webhookUuid).toBe('w-1');
	});

	it('is false when Sweego returns no URL for the stored webhook', async () => {
		const { ctx } = createHookMock({
			staticData: { webhookUuid: 'w-1' },
			httpImpl: () => undefined,
		});

		expect(await hooks.checkExists.call(ctx as any)).toBe(false);
	});

	it('forgets a webhook that was removed from Sweego', async () => {
		const { ctx, staticData } = createHookMock({
			staticData: { webhookUuid: 'w-1', secretKey: 's' },
			httpImpl: notFound,
		});

		expect(await hooks.checkExists.call(ctx as any)).toBe(false);
		expect(staticData).toEqual({});
	});

	it('rethrows any other error', async () => {
		const { ctx, staticData } = createHookMock({
			staticData: { webhookUuid: 'w-1' },
			httpImpl: () => {
				throw { httpCode: '500', message: 'down' };
			},
		});

		await expect(hooks.checkExists.call(ctx as any)).rejects.toThrow();
		expect(staticData.webhookUuid).toBe('w-1');
	});
});

describe('SweegoTrigger - create', () => {
	it('registers an email webhook with the events and the domains', async () => {
		const { ctx, httpRequestWithAuthentication, staticData } = createHookMock({
			params: { channel: 'email', events: ['1', 2], options: { domains: ['d-1'] } },
			httpImpl: () => ({ uuid: 'w-9' }),
		});

		expect(await hooks.create.call(ctx as any)).toBe(true);
		expect(staticData.webhookUuid).toBe('w-9');

		const [name, opts] = httpRequestWithAuthentication.mock.calls[0];
		expect(name).toBe('sweegoApi');
		expect(opts.method).toBe('POST');
		expect(opts.url).toBe('https://api.sweego.io/clients/client-1/webhooks');
		expect(opts.body).toEqual({
			name: 'n8n email',
			endpoint_url: 'https://n8n.example.com/webhook/abc',
			enabled: true,
			events: [{ event_channel: 1, event_type_ids: [1, 2], domain_uuids: ['d-1'] }],
		});
	});

	it('sends an empty domain list when no domain is selected', async () => {
		const { ctx, httpRequestWithAuthentication } = createHookMock({
			params: { channel: 'email', events: [1] },
			httpImpl: () => ({ uuid: 'w-9' }),
		});

		await hooks.create.call(ctx as any);

		const [, opts] = httpRequestWithAuthentication.mock.calls[0];
		expect(opts.body.events[0].domain_uuids).toEqual([]);
	});

	it('registers an SMS webhook without domains', async () => {
		const { ctx, httpRequestWithAuthentication } = createHookMock({
			params: { channel: 'sms', events: [8] },
			httpImpl: () => ({ uuid: 'w-10' }),
		});

		expect(await hooks.create.call(ctx as any)).toBe(true);

		const [, opts] = httpRequestWithAuthentication.mock.calls[0];
		expect(opts.body.name).toBe('n8n sms');
		expect(opts.body.events).toEqual([{ event_channel: 2, event_type_ids: [8] }]);
	});

	it('removes the webhook of a previous registration before registering the new one', async () => {
		const { ctx, httpRequestWithAuthentication, staticData } = createHookMock({
			params: { channel: 'sms', events: [8] },
			staticData: { webhookUuid: 'old', secretKey: 'old-secret' },
			httpImpl: (opts) => (opts.method === 'POST' ? { uuid: 'new' } : {}),
		});

		expect(await hooks.create.call(ctx as any)).toBe(true);

		const methods = httpRequestWithAuthentication.mock.calls.map(
			([, opts]: any[]) => `${opts.method} ${opts.url.split('/webhooks')[1] ?? ''}`,
		);
		expect(methods).toEqual(['DELETE /old', 'POST ']);
		expect(staticData).toEqual({ webhookUuid: 'new' });
	});

	it('returns false when Sweego returns no uuid', async () => {
		const { ctx, staticData } = createHookMock({ httpImpl: () => ({}) });

		expect(await hooks.create.call(ctx as any)).toBe(false);
		expect(staticData.webhookUuid).toBeUndefined();
	});

	it('returns false when Sweego returns nothing', async () => {
		const { ctx } = createHookMock({ httpImpl: () => undefined });

		expect(await hooks.create.call(ctx as any)).toBe(false);
	});
});

describe('SweegoTrigger - delete', () => {
	it('returns true immediately when there is no stored webhook', async () => {
		const { ctx, httpRequestWithAuthentication } = createHookMock();

		expect(await hooks.delete.call(ctx as any)).toBe(true);
		expect(httpRequestWithAuthentication).not.toHaveBeenCalled();
	});

	it('deletes the stored webhook and clears the static data', async () => {
		const { ctx, httpRequestWithAuthentication, staticData } = createHookMock({
			staticData: { webhookUuid: 'w-1', secretKey: 's' },
		});

		expect(await hooks.delete.call(ctx as any)).toBe(true);
		expect(staticData).toEqual({});

		const [, opts] = httpRequestWithAuthentication.mock.calls[0];
		expect(opts.method).toBe('DELETE');
		expect(opts.url).toBe('https://api.sweego.io/clients/client-1/webhooks/w-1');
	});

	it('treats a webhook already removed from Sweego as deleted', async () => {
		const { ctx, staticData } = createHookMock({
			staticData: { webhookUuid: 'w-1' },
			httpImpl: notFound,
		});

		expect(await hooks.delete.call(ctx as any)).toBe(true);
		expect(staticData).toEqual({});
	});

	it('logs the error, returns false and keeps the id when the deletion fails', async () => {
		const { ctx, staticData } = createHookMock({
			staticData: { webhookUuid: 'w-1' },
			httpImpl: () => {
				throw { httpCode: '500', message: 'down' };
			},
		});

		expect(await hooks.delete.call(ctx as any)).toBe(false);
		expect(staticData.webhookUuid).toBe('w-1');
		expect(ctx.logger.error).toHaveBeenCalled();
	});
});

describe('isValidSignature', () => {
	const body = '{"event_type":"email_sent"}';
	const signature = sign('id-1', '1700000000', body);

	it('accepts the signature of the doc algorithm', () => {
		expect(isValidSignature(SECRET, 'id-1', '1700000000', signature, body)).toBe(true);
	});

	it('accepts a versioned signature among several', () => {
		expect(
			isValidSignature(SECRET, 'id-1', '1700000000', `v1,bogus v1,${signature}`, body),
		).toBe(true);
	});

	it('rejects a wrong signature, a changed body and a signature of another length', () => {
		expect(isValidSignature(SECRET, 'id-1', '1700000000', sign('id-2', '1', body), body)).toBe(
			false,
		);
		expect(isValidSignature(SECRET, 'id-1', '1700000000', signature, `${body} `)).toBe(false);
		expect(isValidSignature(SECRET, 'id-1', '1700000000', 'short', body)).toBe(false);
		expect(isValidSignature(SECRET, 'id-1', '1700000000', '', body)).toBe(false);
	});
});

describe('SweegoTrigger - webhook', () => {
	const payload = { event_type: 'email_sent', swg_uid: '02-abc' };
	const rawBody = Buffer.from(JSON.stringify(payload));
	const signedHeaders = (secret = SECRET) => ({
		'webhook-id': 'id-1',
		'webhook-timestamp': '1700000000',
		'webhook-signature': sign('id-1', '1700000000', rawBody.toString('utf8'), secret),
	});

	it('outputs the payload without any check when verification is off', async () => {
		const { ctx, httpRequestWithAuthentication } = createWebhookMock({
			body: payload,
			params: { options: { verifySignature: false } },
		});

		const result = await node.webhook.call(ctx as any);

		expect(result.workflowData).toEqual([[{ json: payload }]]);
		expect(httpRequestWithAuthentication).not.toHaveBeenCalled();
	});

	it('outputs the payload when the signature matches the stored secret', async () => {
		const { ctx, httpRequestWithAuthentication } = createWebhookMock({
			body: payload,
			rawBody,
			headers: signedHeaders(),
			staticData: { webhookUuid: 'w-1', secretKey: SECRET },
		});

		const result = await node.webhook.call(ctx as any);

		expect(result.workflowData).toEqual([[{ json: payload }]]);
		expect(httpRequestWithAuthentication).not.toHaveBeenCalled();
	});

	it('fetches the secret on the first event and keeps it', async () => {
		const { ctx, httpRequestWithAuthentication, staticData } = createWebhookMock({
			body: payload,
			rawBody,
			headers: signedHeaders(),
			staticData: { webhookUuid: 'w-1' },
			httpImpl: () => ({ secret_key: SECRET }),
		});

		const result = await node.webhook.call(ctx as any);

		expect(result.workflowData).toEqual([[{ json: payload }]]);
		expect(staticData.secretKey).toBe(SECRET);
		const [, opts] = httpRequestWithAuthentication.mock.calls[0];
		expect(opts.url).toBe('https://api.sweego.io/clients/client-1/webhooks/w-1/secret');
	});

	it('rejects an event signed with another secret', async () => {
		const { ctx, status, send } = createWebhookMock({
			body: payload,
			rawBody,
			headers: signedHeaders(Buffer.from('another-secret-key-0123456789ab').toString('base64')),
			staticData: { webhookUuid: 'w-1', secretKey: SECRET },
		});

		const result = await node.webhook.call(ctx as any);

		expect(result).toEqual({ noWebhookResponse: true });
		expect(status).toHaveBeenCalledWith(401);
		expect(send).toHaveBeenCalledWith('Invalid signature');
	});

	it('rejects an event without signature headers', async () => {
		const { ctx } = createWebhookMock({
			body: payload,
			rawBody,
			staticData: { webhookUuid: 'w-1', secretKey: SECRET },
		});

		expect(await node.webhook.call(ctx as any)).toEqual({ noWebhookResponse: true });
	});

	it('rejects an event when the raw body is not available', async () => {
		const { ctx } = createWebhookMock({
			body: payload,
			headers: signedHeaders(),
			staticData: { webhookUuid: 'w-1', secretKey: SECRET },
		});

		expect(await node.webhook.call(ctx as any)).toEqual({ noWebhookResponse: true });
	});

	it('rejects an event when no secret can be found', async () => {
		const { ctx, httpRequestWithAuthentication } = createWebhookMock({
			body: payload,
			rawBody,
			headers: signedHeaders(),
		});

		expect(await node.webhook.call(ctx as any)).toEqual({ noWebhookResponse: true });
		expect(httpRequestWithAuthentication).not.toHaveBeenCalled();
	});

	it('rejects an event when Sweego returns no secret', async () => {
		const { ctx } = createWebhookMock({
			body: payload,
			rawBody,
			headers: signedHeaders(),
			staticData: { webhookUuid: 'w-1' },
			httpImpl: () => undefined,
		});

		expect(await node.webhook.call(ctx as any)).toEqual({ noWebhookResponse: true });
	});
});
