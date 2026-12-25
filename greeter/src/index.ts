import { type IncomingMessage, type ServerResponse, createServer } from 'node:http';

const DEFAULT_PORT = 8080;
const MAX_PORT = 65_535;
const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;
const ROOT_PATH = '/';
const HEALTH_PATH = '/health';
const DEFAULT_GREETING = 'hello';

function parsePort(value: string | undefined): number {
    if (typeof value !== 'string' || value === '') {
        return DEFAULT_PORT;
    }

    if (!/^\d{1,5}$/u.test(value)) {
        throw new Error(`Invalid PORT "${value}". Expected an integer from 0 to ${MAX_PORT}.`);
    }

    const port = Number(value);

    if (port > MAX_PORT) {
        throw new Error(`Invalid PORT "${value}". Expected an integer from 0 to ${MAX_PORT}.`);
    }

    return port;
}

function requestPath(url = '/'): string {
    try {
        return new URL(url, 'http://127.0.0.1').pathname;
    } catch {
        return '';
    }
}

function greetingText(value: string | undefined): string {
    if (typeof value !== 'string' || value === '') {
        return DEFAULT_GREETING;
    }

    return value;
}

const port = parsePort(process.env.PORT);
const greeting = greetingText(process.env.GREETING);

function sendText(response: ServerResponse, status: number, body: string): void {
    response.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' });
    response.end(body);
}

function handleGet(response: ServerResponse, pathName: string): void {
    if (pathName === HEALTH_PATH) {
        sendText(response, HTTP_OK, 'ok\n');

        return;
    }

    if (pathName === ROOT_PATH) {
        sendText(response, HTTP_OK, `${greeting}\n`);

        return;
    }

    sendText(response, HTTP_NOT_FOUND, 'Not found\n');
}

function handleRequest(request: IncomingMessage, response: ServerResponse): void {
    if (request.method !== 'GET') {
        sendText(response, HTTP_NOT_FOUND, 'Not found\n');

        return;
    }

    handleGet(response, requestPath(request.url));
}

const server = createServer(handleRequest);

server.listen(port, '0.0.0.0', () => {
    const address = server.address();
    let boundPort = port;

    if (typeof address === 'object' && address !== null) {
        boundPort = address.port;
    }

    console.log(`Greeting: ${greeting}`);
    console.log(`Server started in port ${boundPort}`);
});

function shutdown(): void {
    server.close();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
