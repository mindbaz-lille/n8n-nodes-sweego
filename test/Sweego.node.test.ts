import { NodeOperationError } from 'n8n-workflow';

import { Sweego } from '../nodes/Sweego/Sweego.node';
import { createExecuteMock } from './helpers';

const node = new Sweego();

const runExecute = (ctx: any) => node.execute.call(ctx);

describe('Sweego node - description', () => {
	it('exposes the email, log and SMS resources', () => {
		const resource = node.description.properties.find((p) => p.name === 'resource');
		expect((resource as any).options.map((o: any) => o.value)).toEqual(['email', 'log', 'sms']);
	});
});

describe('Sweego node - email', () => {
	it('send: posts the minimal body', async () => {
		const { ctx, httpRequestWithAuthentication } = createExecuteMock({
			params: {
				resource: 'email',
				operation: 'send',
				fromEmail: 'from@example.com',
				toEmail: 'to@example.com',
				subject: 'Hello',
				messageHtml: '<p>Hi</p>',
			},
			httpImpl: () => ({ transaction_id: 't1', swg_uids: { 'to@example.com': 'u1' } }),
		});

		const out = await runExecute(ctx);

		expect(out[0][0].json).toEqual({ transaction_id: 't1', swg_uids: { 'to@example.com': 'u1' } });
		const [, opts] = httpRequestWithAuthentication.mock.calls[0];
		expect(opts.method).toBe('POST');
		expect(opts.url).toBe('https://api.sweego.io/send');
		expect(opts.body).toEqual({
			channel: 'email',
			provider: 'sweego',
			from: { email: 'from@example.com' },
			recipients: [{ email: 'to@example.com' }],
			subject: 'Hello',
			'message-html': '<p>Hi</p>',
		});
	});

	it('send: maps every additional field', async () => {
		const { ctx, httpRequestWithAuthentication } = createExecuteMock({
			params: {
				resource: 'email',
				operation: 'send',
				fromEmail: 'from@example.com',
				fromName: 'Sender',
				toEmail: 'to@example.com',
				toName: 'Receiver',
				subject: 'Hello',
				messageText: 'Hi',
				additionalFields: {
					bcc: 'b1@example.com, b2@example.com',
					campaignId: 'cmp-1',
					campaignTags: 'a, b',
					campaignType: 'market',
					cc: 'c1@example.com',
					dryRun: true,
					replyToEmail: 'reply@example.com',
					replyToName: 'Support',
					templateId: 'tpl-1',
					trackOpens: false,
					variables: '{"name": "Ann"}',
				},
			},
		});

		await runExecute(ctx);

		const [, opts] = httpRequestWithAuthentication.mock.calls[0];
		expect(opts.body).toEqual({
			channel: 'email',
			provider: 'sweego',
			from: { email: 'from@example.com', name: 'Sender' },
			recipients: [{ email: 'to@example.com', name: 'Receiver' }],
			subject: 'Hello',
			'message-txt': 'Hi',
			'campaign-id': 'cmp-1',
			'campaign-type': 'market',
			'template-id': 'tpl-1',
			'campaign-tags': ['a', 'b'],
			cc: [{ email: 'c1@example.com' }],
			bcc: [{ email: 'b1@example.com' }, { email: 'b2@example.com' }],
			'reply-to': { email: 'reply@example.com', name: 'Support' },
			'dry-run': true,
			tracking_open: false,
			variables: { name: 'Ann' },
		});
	});

	it('send: accepts variables resolved to an object by an expression', async () => {
		const { ctx, httpRequestWithAuthentication } = createExecuteMock({
			params: {
				resource: 'email',
				operation: 'send',
				fromEmail: 'f@example.com',
				toEmail: 't@example.com',
				subject: 'S',
				additionalFields: { variables: { a: 1 } },
			},
		});

		await runExecute(ctx);

		const [, opts] = httpRequestWithAuthentication.mock.calls[0];
		expect(opts.body.variables).toEqual({ a: 1 });
	});

	it('send: ignores empty or empty-object variables', async () => {
		const { ctx, httpRequestWithAuthentication } = createExecuteMock({
			params: {
				resource: 'email',
				operation: 'send',
				fromEmail: 'f@example.com',
				toEmail: 't@example.com',
				subject: 'S',
				additionalFields: { variables: '{}' },
			},
		});

		await runExecute(ctx);

		const [, opts] = httpRequestWithAuthentication.mock.calls[0];
		expect(opts.body).not.toHaveProperty('variables');
	});

	it.each([
		['not json', 'Variables must be valid JSON'],
		['[1]', 'Variables must be a JSON object'],
		['null', 'Variables must be a JSON object'],
	])('send: rejects the invalid variables %s', async (variables, message) => {
		const { ctx } = createExecuteMock({
			params: {
				resource: 'email',
				operation: 'send',
				fromEmail: 'f@example.com',
				toEmail: 't@example.com',
				subject: 'S',
				additionalFields: { variables },
			},
		});

		await expect(runExecute(ctx)).rejects.toThrow(message);
	});

	it('rejects an unknown operation', async () => {
		const { ctx } = createExecuteMock({ params: { resource: 'email', operation: 'nope' } });
		await expect(runExecute(ctx)).rejects.toThrow('Unknown email operation: nope');
	});
});

describe('Sweego node - sms', () => {
	it('send: posts the minimal body and uppercases the country code', async () => {
		const { ctx, httpRequestWithAuthentication } = createExecuteMock({
			params: {
				resource: 'sms',
				operation: 'send',
				phoneNumber: '+33612345678',
				countryCode: ' fr ',
				message: 'Hello',
				campaignType: 'transac',
			},
			httpImpl: () => ({ transaction_id: 't1' }),
		});

		const out = await runExecute(ctx);

		expect(out[0][0].json).toEqual({ transaction_id: 't1' });
		const [, opts] = httpRequestWithAuthentication.mock.calls[0];
		expect(opts.url).toBe('https://api.sweego.io/send');
		expect(opts.body).toEqual({
			channel: 'sms',
			provider: 'sweego',
			'campaign-type': 'transac',
			recipients: [{ num: '+33612345678', region: 'FR' }],
			'message-txt': 'Hello',
		});
	});

	it('send: maps the sender id and the additional fields', async () => {
		const { ctx, httpRequestWithAuthentication } = createExecuteMock({
			params: {
				resource: 'sms',
				operation: 'send',
				phoneNumber: '0612345678',
				countryCode: 'FR',
				message: 'Hello',
				senderId: 'MYBRAND',
				campaignType: 'market',
				additionalFields: { campaignId: 'cmp-2', shortenUrls: false, bat: true },
			},
		});

		await runExecute(ctx);

		const [, opts] = httpRequestWithAuthentication.mock.calls[0];
		expect(opts.body).toEqual({
			channel: 'sms',
			provider: 'sweego',
			'campaign-type': 'market',
			recipients: [{ num: '0612345678', region: 'FR' }],
			'message-txt': 'Hello',
			'sender-id': 'MYBRAND',
			'campaign-id': 'cmp-2',
			'shorten-urls': false,
			bat: true,
		});
	});

	it('rejects an unknown operation', async () => {
		const { ctx } = createExecuteMock({ params: { resource: 'sms', operation: 'nope' } });
		await expect(runExecute(ctx)).rejects.toThrow('Unknown SMS operation: nope');
	});
});

describe('Sweego node - log', () => {
	const page = (count: number, start = 0) =>
		Array.from({ length: count }, (_, index) => ({ swg_uid: `uid-${start + index}` }));

	it('get: reads a log by its encoded id', async () => {
		const { ctx, httpRequestWithAuthentication } = createExecuteMock({
			params: { resource: 'log', operation: 'get', swgUid: '02-abc/def' },
			httpImpl: () => ({ swg_uid: '02-abc/def', status: 'delivered' }),
		});

		const out = await runExecute(ctx);

		expect(out[0][0].json).toEqual({ swg_uid: '02-abc/def', status: 'delivered' });
		const [, opts] = httpRequestWithAuthentication.mock.calls[0];
		expect(opts.method).toBe('GET');
		expect(opts.url).toBe('https://api.sweego.io/logs/02-abc%2Fdef');
	});

	it('search: sends only the provider and the page size without filters', async () => {
		const { ctx, httpRequestWithAuthentication } = createExecuteMock({
			params: { resource: 'log', operation: 'search', returnAll: false, limit: 5 },
			httpImpl: () => ({ result: page(3) }),
		});

		const out = await runExecute(ctx);

		expect(out[0]).toHaveLength(3);
		const [, opts] = httpRequestWithAuthentication.mock.calls[0];
		expect(opts.method).toBe('POST');
		expect(opts.url).toBe('https://api.sweego.io/logs/all');
		expect(opts.body).toEqual({ provider: 'sweego', size: 5, offset: 0 });
	});

	it('search: maps every filter', async () => {
		const { ctx, httpRequestWithAuthentication } = createExecuteMock({
			params: {
				resource: 'log',
				operation: 'search',
				returnAll: false,
				limit: 10,
				filters: {
					channels: ['sms'],
					endDate: '2026-11-02T00:00:00',
					search: 'ann@example.com',
					senders: 'a.com, b.com',
					startDate: '2026-10-20T00:00:00',
					status: ['delivered', 'queued'],
					transactionId: 'tx-1',
				},
			},
			httpImpl: () => ({ result: [] }),
		});

		await runExecute(ctx);

		const [, opts] = httpRequestWithAuthentication.mock.calls[0];
		expect(opts.body).toEqual({
			provider: 'sweego',
			channel: ['sms'],
			status: ['delivered', 'queued'],
			senders: ['a.com', 'b.com'],
			search_word: 'ann@example.com',
			transaction_id: 'tx-1',
			start_date: '2026-10-20',
			end_date: '2026-11-02',
			size: 10,
			offset: 0,
		});
	});

	it('search: ignores empty channel and status lists', async () => {
		const { ctx, httpRequestWithAuthentication } = createExecuteMock({
			params: {
				resource: 'log',
				operation: 'search',
				returnAll: false,
				limit: 10,
				filters: { channels: [], status: [] },
			},
			httpImpl: () => ({ result: [] }),
		});

		await runExecute(ctx);

		const [, opts] = httpRequestWithAuthentication.mock.calls[0];
		expect(opts.body).toEqual({ provider: 'sweego', size: 10, offset: 0 });
	});

	it('search: returns nothing when the response has no result list', async () => {
		const { ctx } = createExecuteMock({
			params: { resource: 'log', operation: 'search', returnAll: false, limit: 10 },
			httpImpl: () => ({ state: true }),
		});

		const out = await runExecute(ctx);

		expect(out[0]).toEqual([]);
	});

	it('search: pages through all the results with return all', async () => {
		const calls: any[] = [];
		const { ctx } = createExecuteMock({
			params: { resource: 'log', operation: 'search', returnAll: true },
			httpImpl: (opts) => {
				calls.push(opts.body);
				return { result: opts.body.offset === 0 ? page(100) : page(30, 100) };
			},
		});

		const out = await runExecute(ctx);

		expect(out[0]).toHaveLength(130);
		expect(calls.map((body) => [body.size, body.offset])).toEqual([
			[100, 0],
			[100, 100],
		]);
	});

	it('search: stops on an empty page after a full one', async () => {
		const calls: any[] = [];
		const { ctx } = createExecuteMock({
			params: { resource: 'log', operation: 'search', returnAll: true },
			httpImpl: (opts) => {
				calls.push(opts.body.offset);
				return { result: opts.body.offset === 0 ? page(100) : [] };
			},
		});

		const out = await runExecute(ctx);

		expect(out[0]).toHaveLength(100);
		expect(calls).toEqual([0, 100]);
	});

	it('search: requests only what is missing to reach the limit', async () => {
		const calls: any[] = [];
		const { ctx } = createExecuteMock({
			params: { resource: 'log', operation: 'search', returnAll: false, limit: 150 },
			httpImpl: (opts) => {
				calls.push([opts.body.size, opts.body.offset]);
				return { result: page(opts.body.size, opts.body.offset) };
			},
		});

		const out = await runExecute(ctx);

		expect(out[0]).toHaveLength(150);
		expect(calls).toEqual([
			[100, 0],
			[50, 100],
		]);
	});

	it('rejects an unknown operation', async () => {
		const { ctx } = createExecuteMock({ params: { resource: 'log', operation: 'nope' } });
		await expect(runExecute(ctx)).rejects.toThrow('Unknown log operation: nope');
	});
});

describe('Sweego node - execution', () => {
	it('rejects an unknown resource', async () => {
		const { ctx } = createExecuteMock({ params: { resource: 'nope', operation: 'x' } });
		await expect(runExecute(ctx)).rejects.toThrow('Unknown resource: nope');
	});

	it('wraps failures in a NodeOperationError', async () => {
		const { ctx } = createExecuteMock({
			params: { resource: 'email', operation: 'nope' },
		});
		await expect(runExecute(ctx)).rejects.toBeInstanceOf(NodeOperationError);
	});

	it('returns the error as an item with continue on fail', async () => {
		const { ctx } = createExecuteMock({
			items: [{ json: {} }, { json: {} }],
			params: { resource: 'log', operation: 'nope' },
			continueOnFail: true,
		});

		const out = await runExecute(ctx);

		expect(out[0]).toEqual([
			{ json: { error: 'Unknown log operation: nope' }, pairedItem: { item: 0 } },
			{ json: { error: 'Unknown log operation: nope' }, pairedItem: { item: 1 } },
		]);
	});

	it('pairs each result with its input item', async () => {
		const { ctx } = createExecuteMock({
			items: [{ json: {} }, { json: {} }],
			params: { resource: 'log', operation: 'get', swgUid: 'u' },
			httpImpl: () => ({ ok: true }),
		});

		const out = await runExecute(ctx);

		expect(out[0].map((item: any) => item.pairedItem)).toEqual([{ item: 0 }, { item: 1 }]);
	});
});
