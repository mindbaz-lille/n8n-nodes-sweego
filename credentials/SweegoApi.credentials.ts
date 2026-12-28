import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	Icon,
	INodeProperties,
} from 'n8n-workflow';

/**
 * Sweego API authentication.
 *
 * A static API key sent in the `Api-Key` header, plus the client id (UUID),
 * which is part of the path of the webhook and domain routes.
 */
export class SweegoApi implements ICredentialType {
	name = 'sweegoApi';

	displayName = 'Sweego API';

	documentationUrl = 'https://learn.sweego.io/docs/auth/api_keys';

	icon: Icon = { light: 'file:sweego.svg', dark: 'file:sweego.dark.svg' };

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description:
				'Your Sweego API key. Create it in your Sweego portal, from Home > Email > Continue to credentials.',
		},
		{
			displayName: 'Client ID',
			name: 'clientId',
			type: 'string',
			default: '',
			required: true,
			description:
				'Your Sweego client identifier (also called Client UUID). You can find it in the Sweego web app, under Settings > My account.',
		},
	];

	// Inject the API key into every request.
	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				'Api-Key': '={{$credentials.apiKey}}',
			},
		},
	};

	// Lightweight credential test: lists the domains of the client, which
	// validates the key and the client id without requiring webhook rights.
	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.sweego.io',
			url: '=/clients/{{$credentials.clientId}}/domains',
			method: 'GET',
		},
	};
}
