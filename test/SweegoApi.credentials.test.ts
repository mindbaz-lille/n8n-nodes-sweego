import { SweegoApi } from '../credentials/SweegoApi.credentials';

describe('SweegoApi credentials', () => {
	const credentials = new SweegoApi();

	it('asks for the api key (masked) and the client id', () => {
		const names = credentials.properties.map((property) => property.name);
		expect(names).toEqual(['apiKey', 'clientId']);
		expect(credentials.properties[0].typeOptions).toEqual({ password: true });
	});

	it('sends the api key in the Api-Key header', () => {
		expect(credentials.authenticate).toEqual({
			type: 'generic',
			properties: { headers: { 'Api-Key': '={{$credentials.apiKey}}' } },
		});
	});

	it('tests the credentials by listing the domains of the client', () => {
		expect(credentials.test.request).toEqual({
			baseURL: 'https://api.sweego.io',
			url: '=/clients/{{$credentials.clientId}}/domains',
			method: 'GET',
		});
	});
});
