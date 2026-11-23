import type { INodeProperties } from 'n8n-workflow';

export const emailOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: {
			show: {
				resource: ['email'],
			},
		},
		options: [
			{
				name: 'Send',
				value: 'send',
				action: 'Send an email',
				description: 'Send a transactional or marketing email',
			},
		],
		default: 'send',
	},
];

const showSend = {
	resource: ['email'],
	operation: ['send'],
};

export const emailFields: INodeProperties[] = [
	{
		displayName: 'From Email',
		name: 'fromEmail',
		type: 'string',
		placeholder: 'name@example.com',
		default: '',
		required: true,
		description:
			'Sender address. Its domain must be verified in your Sweego account and allowed for your API key.',
		displayOptions: { show: showSend },
	},
	{
		displayName: 'From Name',
		name: 'fromName',
		type: 'string',
		default: '',
		description: 'Sender display name',
		displayOptions: { show: showSend },
	},
	{
		displayName: 'To Email',
		name: 'toEmail',
		type: 'string',
		placeholder: 'name@example.com',
		default: '',
		required: true,
		description: 'Recipient address',
		displayOptions: { show: showSend },
	},
	{
		displayName: 'To Name',
		name: 'toName',
		type: 'string',
		default: '',
		description: 'Recipient display name',
		displayOptions: { show: showSend },
	},
	{
		displayName: 'Subject',
		name: 'subject',
		type: 'string',
		default: '',
		required: true,
		description: 'Email subject',
		displayOptions: { show: showSend },
	},
	{
		displayName: 'Message HTML',
		name: 'messageHtml',
		type: 'string',
		typeOptions: { rows: 5 },
		default: '',
		description:
			'HTML version of the message. At least one of Message HTML, Message Text or Template ID is required.',
		displayOptions: { show: showSend },
	},
	{
		displayName: 'Message Text',
		name: 'messageText',
		type: 'string',
		typeOptions: { rows: 5 },
		default: '',
		description: 'Plain text version of the message',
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
				displayName: 'BCC',
				name: 'bcc',
				type: 'string',
				default: '',
				description: 'Comma-separated list of blind carbon copy addresses',
			},
			{
				displayName: 'Campaign ID',
				name: 'campaignId',
				type: 'string',
				default: '',
				description: 'Custom campaign identifier, for your own tracking',
			},
			{
				displayName: 'Campaign Tags',
				name: 'campaignTags',
				type: 'string',
				default: '',
				description:
					'Comma-separated tags (5 max). Each tag is 1 to 20 characters, letters, digits and hyphens only.',
			},
			{
				displayName: 'Campaign Type',
				name: 'campaignType',
				type: 'options',
				options: [
					{ name: 'Marketing', value: 'market' },
					{ name: 'Newsletter', value: 'newsletter' },
					{ name: 'Transactional', value: 'transac' },
				],
				default: 'transac',
				description: 'Type of campaign',
			},
			{
				displayName: 'CC',
				name: 'cc',
				type: 'string',
				default: '',
				description: 'Comma-separated list of carbon copy addresses',
			},
			{
				displayName: 'Dry Run',
				name: 'dryRun',
				type: 'boolean',
				default: false,
				description: 'Whether to validate the request without sending the message',
			},
			{
				displayName: 'Reply-To Email',
				name: 'replyToEmail',
				type: 'string',
				placeholder: 'name@example.com',
				default: '',
				description: 'Address that replies are sent to',
			},
			{
				displayName: 'Reply-To Name',
				name: 'replyToName',
				type: 'string',
				default: '',
				description: 'Display name of the reply-to address',
			},
			{
				displayName: 'Template ID',
				name: 'templateId',
				type: 'string',
				default: '',
				description: 'ID of a template saved in Sweego, to use instead of Message HTML',
			},
			{
				displayName: 'Track Opens',
				name: 'trackOpens',
				type: 'boolean',
				default: true,
				description: 'Whether to track email opens',
			},
			{
				displayName: 'Variables',
				name: 'variables',
				type: 'json',
				default: '{}',
				description: 'Variables of the template, as a JSON object. Ignored without a template.',
			},
		],
	},
];
