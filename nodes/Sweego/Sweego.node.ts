import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import {
	emailRecipient,
	setIfFilled,
	splitList,
	sweegoApiRequest,
	toApiDate,
} from './GenericFunctions';
import { emailFields, emailOperations } from './EmailDescription';
import { logFields, logOperations } from './LogDescription';
import { smsFields, smsOperations } from './SmsDescription';

// Page size used when searching logs (the API accepts up to 500).
const LOGS_PAGE_SIZE = 100;

export class Sweego implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Sweego',
		name: 'sweego',
		icon: { light: 'file:sweego.svg', dark: 'file:sweego.dark.svg' },
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Send emails and SMS with Sweego and search your message logs',
		defaults: {
			name: 'Sweego',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'sweegoApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Email', value: 'email' },
					{ name: 'Log', value: 'log' },
					{ name: 'SMS', value: 'sms' },
				],
				default: 'email',
			},
			...emailOperations,
			...emailFields,
			...smsOperations,
			...smsFields,
			...logOperations,
			...logFields,
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		const resource = this.getNodeParameter('resource', 0) as string;
		const operation = this.getNodeParameter('operation', 0) as string;

		for (let i = 0; i < items.length; i++) {
			try {
				let result: IDataObject | IDataObject[];

				if (resource === 'email') {
					result = await handleEmail.call(this, operation, i);
				} else if (resource === 'sms') {
					result = await handleSms.call(this, operation, i);
				} else if (resource === 'log') {
					result = await handleLog.call(this, operation, i);
				} else {
					throw new NodeOperationError(this.getNode(), `Unknown resource: ${resource}`, {
						itemIndex: i,
					});
				}

				const asArray = Array.isArray(result) ? result : [result];
				for (const entry of asArray) {
					returnData.push({ json: entry, pairedItem: { item: i } });
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}

		return [returnData];
	}
}

/** Parse a JSON object entered in the UI (string) or resolved by an expression (object). */
function parseJsonObject(
	this: IExecuteFunctions,
	value: unknown,
	label: string,
	itemIndex: number,
): IDataObject {
	if (value === undefined || value === '') {
		return {};
	}

	let parsed: unknown = value;
	if (typeof value === 'string') {
		try {
			parsed = JSON.parse(value);
		} catch {
			throw new NodeOperationError(this.getNode(), `${label} must be valid JSON`, { itemIndex });
		}
	}

	if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
		throw new NodeOperationError(this.getNode(), `${label} must be a JSON object`, { itemIndex });
	}

	return parsed as IDataObject;
}

async function handleEmail(
	this: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<IDataObject> {
	if (operation !== 'send') {
		throw new NodeOperationError(this.getNode(), `Unknown email operation: ${operation}`, {
			itemIndex: i,
		});
	}

	const body: IDataObject = {
		channel: 'email',
		provider: 'sweego',
		from: emailRecipient(
			this.getNodeParameter('fromEmail', i) as string,
			this.getNodeParameter('fromName', i, '') as string,
		),
		recipients: [
			emailRecipient(
				this.getNodeParameter('toEmail', i) as string,
				this.getNodeParameter('toName', i, '') as string,
			),
		],
		subject: this.getNodeParameter('subject', i) as string,
	};

	setIfFilled(body, 'message-html', this.getNodeParameter('messageHtml', i, ''));
	setIfFilled(body, 'message-txt', this.getNodeParameter('messageText', i, ''));

	const additional = this.getNodeParameter('additionalFields', i, {}) as IDataObject;

	setIfFilled(body, 'campaign-id', additional.campaignId);
	setIfFilled(body, 'campaign-type', additional.campaignType);
	setIfFilled(body, 'template-id', additional.templateId);

	const tags = splitList(additional.campaignTags);
	if (tags.length > 0) {
		body['campaign-tags'] = tags;
	}

	for (const key of ['cc', 'bcc']) {
		const addresses = splitList(additional[key]);
		if (addresses.length > 0) {
			body[key] = addresses.map((address) => emailRecipient(address));
		}
	}

	if (additional.replyToEmail) {
		body['reply-to'] = emailRecipient(
			additional.replyToEmail as string,
			additional.replyToName as string | undefined,
		);
	}

	if (additional.dryRun !== undefined) {
		body['dry-run'] = additional.dryRun;
	}

	if (additional.trackOpens !== undefined) {
		body.tracking_open = additional.trackOpens;
	}

	const variables = parseJsonObject.call(this, additional.variables, 'Variables', i);
	if (Object.keys(variables).length > 0) {
		body.variables = variables;
	}

	return sweegoApiRequest.call(this, 'POST', '/send', body);
}

async function handleSms(
	this: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<IDataObject> {
	if (operation !== 'send') {
		throw new NodeOperationError(this.getNode(), `Unknown SMS operation: ${operation}`, {
			itemIndex: i,
		});
	}

	const countryCode = (this.getNodeParameter('countryCode', i) as string).trim().toUpperCase();

	const body: IDataObject = {
		channel: 'sms',
		provider: 'sweego',
		'campaign-type': this.getNodeParameter('campaignType', i) as string,
		recipients: [
			{
				num: this.getNodeParameter('phoneNumber', i) as string,
				region: countryCode,
			},
		],
		'message-txt': this.getNodeParameter('message', i) as string,
	};

	setIfFilled(body, 'sender-id', this.getNodeParameter('senderId', i, ''));

	const additional = this.getNodeParameter('additionalFields', i, {}) as IDataObject;

	setIfFilled(body, 'campaign-id', additional.campaignId);

	if (additional.shortenUrls !== undefined) {
		body['shorten-urls'] = additional.shortenUrls;
	}

	if (additional.bat !== undefined) {
		body.bat = additional.bat;
	}

	return sweegoApiRequest.call(this, 'POST', '/send', body);
}

async function handleLog(
	this: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'get') {
		const swgUid = this.getNodeParameter('swgUid', i) as string;
		return sweegoApiRequest.call(this, 'GET', `/logs/${encodeURIComponent(swgUid)}`);
	}

	if (operation === 'search') {
		return searchLogs.call(this, i);
	}

	throw new NodeOperationError(this.getNode(), `Unknown log operation: ${operation}`, {
		itemIndex: i,
	});
}

/** Search `/logs/all`, paging through the results until the limit is reached. */
async function searchLogs(this: IExecuteFunctions, i: number): Promise<IDataObject[]> {
	const returnAll = this.getNodeParameter('returnAll', i) as boolean;
	const limit = returnAll ? Infinity : (this.getNodeParameter('limit', i) as number);
	const filters = this.getNodeParameter('filters', i, {}) as IDataObject;

	const body: IDataObject = { provider: 'sweego' };

	const channels = (filters.channels as string[] | undefined) ?? [];
	if (channels.length > 0) {
		body.channel = channels;
	}

	const status = (filters.status as string[] | undefined) ?? [];
	if (status.length > 0) {
		body.status = status;
	}

	const senders = splitList(filters.senders);
	if (senders.length > 0) {
		body.senders = senders;
	}

	setIfFilled(body, 'search_word', filters.search);
	setIfFilled(body, 'transaction_id', filters.transactionId);

	if (filters.startDate) {
		body.start_date = toApiDate(filters.startDate);
	}

	if (filters.endDate) {
		body.end_date = toApiDate(filters.endDate);
	}

	const results: IDataObject[] = [];

	for (;;) {
		const size = Math.min(LOGS_PAGE_SIZE, limit - results.length);
		const response = await sweegoApiRequest.call(this, 'POST', '/logs/all', {
			...body,
			size,
			offset: results.length,
		});

		const page = (response.result as IDataObject[] | undefined) ?? [];
		results.push(...page);

		// A short page means there is nothing left to fetch.
		if (page.length < size || results.length >= limit) {
			return results.slice(0, limit);
		}
	}
}
