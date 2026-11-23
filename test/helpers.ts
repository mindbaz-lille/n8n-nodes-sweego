import type { INode } from 'n8n-workflow';

/** Minimal INode used by the n8n error classes in tests. */
export function mockNode(): INode {
	return {
		id: 'test-node',
		name: 'Sweego',
		type: 'n8n-nodes-sweego.sweego',
		typeVersion: 1,
		position: [0, 0],
		parameters: {},
	};
}

export const DEFAULT_CREDENTIALS = { apiKey: 'secret', clientId: 'client-1' };

type ParamValue = unknown | ((index: number) => unknown);

interface ExecuteMockOptions {
	items?: Array<{ json: Record<string, unknown> }>;
	params?: Record<string, ParamValue>;
	credentials?: Record<string, unknown>;
	httpImpl?: (options: any) => unknown;
	continueOnFail?: boolean;
}

/** Build a mock IExecuteFunctions covering everything the node touches. */
export function createExecuteMock(options: ExecuteMockOptions) {
	const {
		items = [{ json: {} }],
		params = {},
		credentials = DEFAULT_CREDENTIALS,
		httpImpl = () => ({}),
		continueOnFail = false,
	} = options;

	const httpRequestWithAuthentication = jest.fn(async function (
		this: unknown,
		_name: string,
		requestOptions: any,
	) {
		return httpImpl(requestOptions);
	});

	const ctx = {
		getInputData: jest.fn(() => items),
		getNodeParameter: jest.fn((name: string, index: number, fallback?: unknown) => {
			const value = params[name];
			const resolved = typeof value === 'function' ? (value as Function)(index) : value;
			return resolved === undefined ? fallback : resolved;
		}),
		getCredentials: jest.fn(async () => credentials),
		getNode: jest.fn(() => mockNode()),
		continueOnFail: jest.fn(() => continueOnFail),
		helpers: {
			httpRequestWithAuthentication,
		},
	};

	return { ctx, httpRequestWithAuthentication };
}

interface HookMockOptions {
	params?: Record<string, unknown>;
	credentials?: Record<string, unknown>;
	staticData?: Record<string, unknown>;
	webhookUrl?: string;
	httpImpl?: (options: any) => unknown;
}

/** Build a mock IHookFunctions for the trigger webhook lifecycle. */
export function createHookMock(options: HookMockOptions = {}) {
	const {
		params = { channel: 'email', events: [1, 2], domains: [] },
		credentials = DEFAULT_CREDENTIALS,
		staticData = {},
		webhookUrl = 'https://n8n.example.com/webhook/abc',
		httpImpl = () => ({}),
	} = options;

	const httpRequestWithAuthentication = jest.fn(async function (
		this: unknown,
		_name: string,
		requestOptions: any,
	) {
		return httpImpl(requestOptions);
	});

	const ctx = {
		getWorkflowStaticData: jest.fn(() => staticData),
		getNodeWebhookUrl: jest.fn(() => webhookUrl),
		getNodeParameter: jest.fn((name: string, fallback?: unknown) => {
			const value = params[name];
			return value === undefined ? fallback : value;
		}),
		getCredentials: jest.fn(async () => credentials),
		getNode: jest.fn(() => mockNode()),
		logger: { error: jest.fn(), warn: jest.fn(), info: jest.fn(), debug: jest.fn() },
		helpers: { httpRequestWithAuthentication },
	};

	return { ctx, httpRequestWithAuthentication, staticData };
}

interface LoadOptionsMockOptions {
	channel?: string;
	events?: unknown[];
	domains?: unknown[];
	credentials?: Record<string, unknown>;
}

/** Build a mock ILoadOptionsFunctions for the trigger dropdowns. */
export function createLoadOptionsMock(options: LoadOptionsMockOptions = {}) {
	const {
		channel = 'email',
		events = [],
		domains = [],
		credentials = DEFAULT_CREDENTIALS,
	} = options;

	const httpRequest = jest.fn(async () => events);
	const httpRequestWithAuthentication = jest.fn(async () => domains);

	const ctx = {
		getCurrentNodeParameter: jest.fn(() => channel),
		getCredentials: jest.fn(async () => credentials),
		getNode: jest.fn(() => mockNode()),
		helpers: { httpRequest, httpRequestWithAuthentication },
	};

	return { ctx, httpRequest, httpRequestWithAuthentication };
}

interface WebhookMockOptions {
	body?: Record<string, unknown>;
	headers?: Record<string, string>;
	rawBody?: Buffer;
	params?: Record<string, unknown>;
	staticData?: Record<string, unknown>;
	credentials?: Record<string, unknown>;
	httpImpl?: (options: any) => unknown;
}

/** Build a mock IWebhookFunctions for the incoming event handler. */
export function createWebhookMock(options: WebhookMockOptions = {}) {
	const {
		body = { event_type: 'email_sent' },
		headers = {},
		rawBody,
		params = {},
		staticData = {},
		credentials = DEFAULT_CREDENTIALS,
		httpImpl = () => ({}),
	} = options;

	const httpRequestWithAuthentication = jest.fn(async function (
		this: unknown,
		_name: string,
		requestOptions: any,
	) {
		return httpImpl(requestOptions);
	});

	const send = jest.fn();
	const status = jest.fn(() => ({ send }));

	const ctx = {
		getBodyData: jest.fn(() => body),
		getHeaderData: jest.fn(() => headers),
		getRequestObject: jest.fn(() => ({ rawBody })),
		getResponseObject: jest.fn(() => ({ status })),
		getNodeParameter: jest.fn((name: string, fallback?: unknown) => {
			const value = params[name];
			return value === undefined ? fallback : value;
		}),
		getWorkflowStaticData: jest.fn(() => staticData),
		getCredentials: jest.fn(async () => credentials),
		getNode: jest.fn(() => mockNode()),
		helpers: {
			httpRequestWithAuthentication,
			returnJsonArray: (data: unknown) =>
				(Array.isArray(data) ? data : [data]).map((json) => ({ json })),
		},
	};

	return { ctx, httpRequestWithAuthentication, staticData, status, send };
}
