import type { INodeProperties } from 'n8n-workflow';

export const logOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: {
			show: {
				resource: ['log'],
			},
		},
		options: [
			{
				name: 'Get',
				value: 'get',
				action: 'Get a log',
				description: 'Get the details of a message from its ID',
			},
			{
				name: 'Search',
				value: 'search',
				action: 'Search logs',
				description: 'Search the delivery logs of emails and SMS',
			},
		],
		default: 'search',
	},
];

export const logFields: INodeProperties[] = [
	// Get
	{
		displayName: 'Message ID',
		name: 'swgUid',
		type: 'string',
		default: '',
		required: true,
		description: 'Sweego message ID (swg_uid), as returned by Send or by Search logs',
		displayOptions: {
			show: {
				resource: ['log'],
				operation: ['get'],
			},
		},
	},

	// Search
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: {
			show: {
				resource: ['log'],
				operation: ['search'],
			},
		},
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: {
			show: {
				resource: ['log'],
				operation: ['search'],
				returnAll: [false],
			},
		},
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: {
			show: {
				resource: ['log'],
				operation: ['search'],
			},
		},
		options: [
			{
				displayName: 'Channels',
				name: 'channels',
				type: 'multiOptions',
				options: [
					{ name: 'Email', value: 'email' },
					{ name: 'SMS', value: 'sms' },
				],
				default: [],
				description: 'Channels to search. Both when empty.',
			},
			{
				displayName: 'End Date',
				name: 'endDate',
				type: 'dateTime',
				default: '',
				description: 'Last day to include. Defaults to today.',
			},
			{
				displayName: 'Search',
				name: 'search',
				type: 'string',
				default: '',
				description: 'Searches in the message ID and in the recipients (email address or phone number)',
			},
			{
				displayName: 'Senders',
				name: 'senders',
				type: 'string',
				default: '',
				description: 'Comma-separated email sender domains or SMS Sender IDs',
			},
			{
				displayName: 'Start Date',
				name: 'startDate',
				type: 'dateTime',
				default: '',
				description: 'First day to include. Defaults to 7 days ago.',
			},
			{
				displayName: 'Status',
				name: 'status',
				type: 'multiOptions',
				options: [
					{ name: 'Delivered', value: 'delivered' },
					{ name: 'New', value: 'new' },
					{ name: 'Queued', value: 'queued' },
					{ name: 'Stopped', value: 'stopped' },
					{ name: 'Undelivered', value: 'undelivered' },
				],
				default: [],
				description: 'Message statuses to keep. All when empty.',
			},
			{
				displayName: 'Transaction ID',
				name: 'transactionId',
				type: 'string',
				default: '',
				description: 'Transaction ID returned by Send',
			},
		],
	},
];
