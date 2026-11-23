import type { INodeProperties } from 'n8n-workflow';

export const smsOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: {
			show: {
				resource: ['sms'],
			},
		},
		options: [
			{
				name: 'Send',
				value: 'send',
				action: 'Send an SMS',
				description: 'Send a transactional or marketing SMS',
			},
		],
		default: 'send',
	},
];

const showSend = {
	resource: ['sms'],
	operation: ['send'],
};

export const smsFields: INodeProperties[] = [
	{
		displayName: 'Phone Number',
		name: 'phoneNumber',
		type: 'string',
		placeholder: '+33612345678',
		default: '',
		required: true,
		description: 'Recipient phone number, in national or international format',
		displayOptions: { show: showSend },
	},
	{
		displayName: 'Country Code',
		name: 'countryCode',
		type: 'string',
		placeholder: 'FR',
		default: 'FR',
		required: true,
		description:
			'ISO 3166-1 alpha-2 country code of the number (FR, BE, CH...). Sending to the US and Canada requires a Toll Free Number.',
		displayOptions: { show: showSend },
	},
	{
		displayName: 'Message',
		name: 'message',
		type: 'string',
		typeOptions: { rows: 4 },
		default: '',
		required: true,
		description: 'Text of the SMS',
		displayOptions: { show: showSend },
	},
	{
		displayName: 'Sender ID',
		name: 'senderId',
		type: 'string',
		default: '',
		description:
			'Sender ID configured in your Sweego account. Optional with a single Sender ID, but recommended.',
		displayOptions: { show: showSend },
	},
	{
		displayName: 'Campaign Type',
		name: 'campaignType',
		type: 'options',
		options: [
			{ name: 'Marketing', value: 'market' },
			{ name: 'Transactional', value: 'transac' },
		],
		default: 'transac',
		required: true,
		description: 'Type of campaign',
		displayOptions: { show: showSend },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: showSend },
		options: [
			{
				displayName: 'Campaign ID',
				name: 'campaignId',
				type: 'string',
				default: '',
				description: 'Custom campaign identifier, for your own tracking',
			},
			{
				displayName: 'Shorten URLs',
				name: 'shortenUrls',
				type: 'boolean',
				default: true,
				description: 'Whether to shorten the URLs found in the message',
			},
			{
				displayName: 'Test Mode (BAT)',
				name: 'bat',
				type: 'boolean',
				default: false,
				description:
					'Whether to send the SMS as a test. It counts against your quota and is delivered to the BAT number configured in your Sweego account, not to the recipient above.',
			},
		],
	},
];
