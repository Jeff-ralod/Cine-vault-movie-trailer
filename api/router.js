const server = require('../server');

module.exports = (request, response) => {
  const requestUrl = new URL(request.url, `https://${request.headers.host || 'localhost'}`);
  const route = (requestUrl.searchParams.get('route') || '').replace(/^\/+/, '');
  requestUrl.searchParams.delete('route');
  request.url = `/api/${route}${requestUrl.search}`;
  server.emit('request', request, response);
};
