const { Readable, Writable } = require('node:stream');
const server = require('../../server');

exports.handler = async (event) => new Promise((resolve) => {
  const requestUrl = new URL(event.rawUrl || `https://${event.headers?.host || 'localhost'}${event.path || '/'}`);
  let pathname = requestUrl.pathname;
  if (!pathname.startsWith('/api/')) {
    pathname = pathname.replace(/^\/.netlify\/functions\/api/, '/api');
  }
  const request = Readable.from(event.body ? [Buffer.from(event.body, event.isBase64Encoded ? 'base64' : 'utf8')] : []);
  request.url = `${pathname}${requestUrl.search}`;
  request.method = event.httpMethod || 'GET';
  request.headers = event.headers || {};

  const chunks = [];
  let statusCode = 200;
  let headers = {};
  const response = new Writable({ write(chunk, encoding, callback) { chunks.push(Buffer.from(chunk)); callback(); } });
  response.writeHead = (status, responseHeaders = {}) => { statusCode = status; headers = responseHeaders; };
  response.on('finish', () => resolve({ statusCode, headers, body: Buffer.concat(chunks).toString('utf8') }));

  server.emit('request', request, response);
});
