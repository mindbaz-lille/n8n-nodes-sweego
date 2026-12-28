import { createHmac, timingSafeEqual } from 'crypto';

import type {
	IDataObject,
	IHookFunctions,
	ILoadOptionsFunctions,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes } from 'n8n-workflow';

import { SWEEGO_API_BASE, sweegoClientRequest } from '../Sweego/GenericFunctions';

// Sweego channel identifiers (`GET /channels`).
const CHANNEL_IDS: { [key: string]: number } = { email: 1, sms: 2 };

/** `email_sent` / `soft-bounce` -> `Email Sent` / `Soft Bounce`. */
function prettifyEventType(eventType: string): string {
	return eventType
		.split(/[_-]/)
		.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
		.join(' ');
}

/**
 * Check a Sweego webhook signature: HMAC-SHA256 of `{id}.{timestamp}.{body}`,
 * keyed by the base64-decoded secret, compared in base64.
 */
export function isValidSignature(
	secret: string,
	webhookId: string,
	timestamp: string,
	signatureHeader: string,
	rawBody: string,
): boolean {
	const expected = createHmac('sha256', Buffer.from(secret, 'base64'))
		.update(`${webhookId}.${timestamp}.${rawBody}`)
		.digest('base64');

	// The header can carry several space-separated signatures, optionally
	// prefixed by their version (`v1,<signature>`).
	return signatureHeader
		.split(' ')
		.map((entry) => (entry.includes(',') ? entry.slice(entry.indexOf(',') + 1) : entry))
		.some((candidate) => {
			const a = Buffer.from(candidate);
			const b = Buffer.from(expected);
			return a.length === b.length && timingSafeEqual(a, b);
		});
}

/**
 * Delete the webhook stored in the static data from Sweego. A webhook that is
 * already gone counts as deleted; any other failure is logged and reported.
 */
async function removeStoredWebhook(this: IHookFunctions): Promise<boolean> {
	const webhookData = this.getWorkflowStaticData('node');

	if (webhookData.webhookUuid === undefined) {
		return true;
	}

	try {
		await sweegoClientRequest.call(this, 'DELETE', `/webhooks/${webhookData.webhookUuid}`);
	} catch (error) {
		if ((error as { httpCode?: string }).httpCode !== '404') {
			this.logger.error(`Sweego webhook deletion failed: ${(error as Error).message}`);
			return false;
		}
	}

	delete webhookData.webhookUuid;
	delete webhookData.secretKey;
	return true;
}

/**
 * Sweego Trigger — registers its webhook through the Sweego webhook API when
 * the workflow is activated (`POST /clients/{clientId}/webhooks`) and removes it
 * when the workflow is deactivated. Incoming events are verified with the
 * webhook signature secret.
 */
export class SweegoTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Sweego Trigger',
		name: 'sweegoTrigger',
		icon: { light: 'file:sweego.svg', dark: 'file:sweego.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["channel"]}}',
		description: 'Starts a workflow when a Sweego email or SMS event occurs',
		defaults: {
			name: 'Sweego Trigger',
		},
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'sweegoApi',
				required: true,
			},
		],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName: 'Channel',
				name: 'channel',
				type: 'options',
				required: true,
				options: [
					{ name: 'Email', value: 'email' },
					{ name: 'SMS', value: 'sms' },
				],
				default: 'email',
				description: 'Which kind of message the events come from',
			},
			{
				displayName: 'Event Names or IDs',
				name: 'events',
				type: 'multiOptions',
				required: true,
				typeOptions: {
					loadOptionsMethod: 'getEventTypes',
					loadOptionsDependsOn: ['channel'],
				},
				default: [],
				description: 'Email open and click events can arrive up to 10 minutes late. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					{
						displayName: 'Domain Names or IDs',
						name: 'domains',
						type: 'multiOptions',
						typeOptions: {
							loadOptionsMethod: 'getDomains',
						},
						default: [],
						displayOptions: {
							show: {
								'/channel': ['email'],
							},
						},
						description: 'Only watch these verified sending domains, all of them when empty. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
					},
					{
						displayName: 'Verify Signature',
						name: 'verifySignature',
						type: 'boolean',
						default: true,
						description:
							'Whether to check the Sweego signature of each event and reject the ones that do not match',
					},
				],
			},
		],
	};

	methods = {
		loadOptions: {
			// Event types of the selected channel. The per-channel route of the API
			// is not usable, so the full list is fetched and filtered here.
			async getEventTypes(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const channel = this.getCurrentNodeParameter('channel') as string;
				const events = (await this.helpers.httpRequest({
					method: 'GET',
					url: `${SWEEGO_API_BASE}/channels/webhooks/events`,
					json: true,
				})) as IDataObject[];

				return events
					.filter((event) => event.channel_id === CHANNEL_IDS[channel])
					.map((event) => ({
						name: prettifyEventType(String(event.event_type)),
						value: event.id as number,
					}));
			},

			// Verified domains of the client.
			async getDomains(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const domains = (await sweegoClientRequest.call(
					this,
					'GET',
					'/domains',
					{},
					{ is_verified: true },
				)) as IDataObject[];

				return domains.map((domain) => ({
					name: String(domain.domain),
					value: domain.uuid as string,
				}));
			},
		},
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const webhookData = this.getWorkflowStaticData('node');

				if (webhookData.webhookUuid === undefined) {
					return false;
				}

				try {
					const webhook = await sweegoClientRequest.call(
						this,
						'GET',
						`/webhooks/${webhookData.webhookUuid}`,
					);

					// A webhook registered for another URL (test mode, new tunnel or
					// WEBHOOK_URL) would never reach this workflow: register it again.
					return webhook?.endpoint_url === this.getNodeWebhookUrl('default');
				} catch (error) {
					// The webhook was removed from Sweego: register it again.
					if ((error as { httpCode?: string }).httpCode === '404') {
						delete webhookData.webhookUuid;
						delete webhookData.secretKey;
						return false;
					}
					throw new NodeApiError(this.getNode(), error as JsonObject);
				}
			},

			async create(this: IHookFunctions): Promise<boolean> {
				// Drop the webhook left over from a previous registration, if any.
				await removeStoredWebhook.call(this);

				const channel = this.getNodeParameter('channel') as string;
				const eventTypeIds = (this.getNodeParameter('events') as Array<number | string>).map(Number);

				const event: IDataObject = {
					event_channel: CHANNEL_IDS[channel],
					event_type_ids: eventTypeIds,
				};

				// The API requires the domain list for emails; empty means all domains.
				if (channel === 'email') {
					const options = this.getNodeParameter('options', {}) as IDataObject;
					event.domain_uuids = (options.domains as string[] | undefined) ?? [];
				}

				const response = await sweegoClientRequest.call(this, 'POST', '/webhooks', {
					name: `n8n ${channel}`,
					endpoint_url: this.getNodeWebhookUrl('default'),
					enabled: true,
					events: [event],
				});

				if (response?.uuid === undefined) {
					return false;
				}

				this.getWorkflowStaticData('node').webhookUuid = response.uuid;
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				return removeStoredWebhook.call(this);
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const body = this.getBodyData() as IDataObject;
		const options = this.getNodeParameter('options', {}) as IDataObject;

		// On unless explicitly turned off in the options.
		if (options.verifySignature !== false) {
			const headers = this.getHeaderData();
			const rawBody = (this.getRequestObject() as unknown as { rawBody?: Buffer }).rawBody;
			const webhookData = this.getWorkflowStaticData('node');

			// The secret is fetched once, on the first event, then kept.
			if (webhookData.secretKey === undefined && webhookData.webhookUuid !== undefined) {
				const secret = await sweegoClientRequest.call(
					this,
					'GET',
					`/webhooks/${webhookData.webhookUuid}/secret`,
				);
				webhookData.secretKey = secret?.secret_key;
			}

			const valid =
				typeof webhookData.secretKey === 'string' &&
				rawBody !== undefined &&
				isValidSignature(
					webhookData.secretKey,
					String(headers['webhook-id'] ?? ''),
					String(headers['webhook-timestamp'] ?? ''),
					String(headers['webhook-signature'] ?? ''),
					rawBody.toString('utf8'),
				);

			if (!valid) {
				this.getResponseObject().status(401).send('Invalid signature');
				return { noWebhookResponse: true };
			}
		}

		return {
			workflowData: [this.helpers.returnJsonArray(body)],
		};
	}
}
