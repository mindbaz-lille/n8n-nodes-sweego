import type {
	IDataObject,
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	IWebhookFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

export const SWEEGO_API_BASE = 'https://api.sweego.io';

type SweegoContext =
	| IExecuteFunctions
	| ILoadOptionsFunctions
	| IHookFunctions
	| IWebhookFunctions;

/**
 * Perform an authenticated request on the Sweego REST API.
 * The `Api-Key` header is added by the credential's authentication.
 */
export async function sweegoApiRequest(
	this: SweegoContext,
	method: IHttpRequestMethods,
	resource: string,
	body: IDataObject = {},
	qs: IDataObject = {},
): Promise<any> {
	const options: IHttpRequestOptions = {
		method,
		url: `${SWEEGO_API_BASE}${resource}`,
		headers: {
			'Content-Type': 'application/json',
			Accept: 'application/json',
		},
		qs,
		json: true,
	};

	if (Object.keys(body).length > 0) {
		options.body = body;
	}

	try {
		return await this.helpers.httpRequestWithAuthentication.call(this, 'sweegoApi', options);
	} catch (error) {
		throw new NodeApiError(this.getNode(), error as JsonObject);
	}
}

/**
 * Same as `sweegoApiRequest`, for the routes scoped to the client id of the
 * credential (`/clients/{clientId}/...`).
 */
export async function sweegoClientRequest(
	this: SweegoContext,
	method: IHttpRequestMethods,
	resource: string,
	body: IDataObject = {},
	qs: IDataObject = {},
): Promise<any> {
	const credentials = await this.getCredentials('sweegoApi');
	return sweegoApiRequest.call(this, method, `/clients/${credentials.clientId}${resource}`, body, qs);
}

/** Set `body[key]` only when the value is neither undefined nor an empty string. */
export function setIfFilled(body: IDataObject, key: string, value: unknown): void {
	if (value !== undefined && value !== '') {
		body[key] = value as IDataObject[string];
	}
}

/** Split a comma-separated string into a trimmed list without empty entries. */
export function splitList(value: unknown): string[] {
	return String(value ?? '')
		.split(',')
		.map((entry) => entry.trim())
		.filter((entry) => entry !== '');
}

/** Build a Sweego email recipient, omitting the name when it is empty. */
export function emailRecipient(email: string, name?: string): IDataObject {
	return name ? { email, name } : { email };
}

/** Keep the `YYYY-MM-DD` part of an n8n date-time value (the logs API filters by day). */
export function toApiDate(value: unknown): string {
	return String(value).slice(0, 10);
}
