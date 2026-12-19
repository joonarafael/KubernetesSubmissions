import { type IncomingMessage, type Server, type ServerResponse, createServer } from 'node:http';
import { forwardingEnabled, messageUrl } from './forward.js';
import { isMessagingReady, startMessaging, stopMessaging } from './messaging.js';

const DEFAULT_PORT = 8080;
const MAX_PORT = 65_535;
const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;
const HTTP_SERVICE_UNAVAILABLE = 503;
const HEALTH_PATH = '/healthz';

interface Runtime {
    server?: Server;
}

const runtime: Runtime = {};
let stopping = false;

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

function requiredText(name: string, value: string | undefined): string {
    if (typeof value !== 'string' || value === '') {
        throw new Error(`${name} is not configured`);
    }

    return value;
}

function sendText(response: ServerResponse, status: number, body: string): void {
    response.writeHead(status, {
        'cache-control': 'no-store',
        'content-type': 'text/plain; charset=utf-8',
    });
    response.end(body);
}

function handleRequest(request: IncomingMessage, response: ServerResponse): void {
    const pathName = requestPath(request.url);

    request.resume();

    if (request.method === 'GET' && pathName === HEALTH_PATH) {
        if (isMessagingReady()) {
            sendText(response, HTTP_OK, 'ok\n');

            return;
        }

        sendText(response, HTTP_SERVICE_UNAVAILABLE, 'unhealthy\n');

        return;
    }

    sendText(response, HTTP_NOT_FOUND, 'Not found\n');
}

function stopProcess(): void {
    if (stopping) {
        return;
    }

    stopping = true;

    const { server } = runtime;

    if (server) {
        server.close();
        server.closeAllConnections();
    }

    stopMessaging();
}

const port = parsePort(process.env.PORT);
const natsUrl = requiredText('NATS_URL', process.env.NATS_URL);
const shouldForward = forwardingEnabled(process.env.FORWARD_MESSAGES);
let receiverUrl = '';

if (shouldForward) {
    receiverUrl = messageUrl(process.env.MESSAGE_URL);
}

const server = createServer(handleRequest);

runtime.server = server;

server.listen(port, '0.0.0.0', () => {
    const address = server.address();
    let boundPort = port;

    if (typeof address === 'object' && address !== null) {
        boundPort = address.port;
    }

    if (shouldForward) {
        console.log(`Message receiver ${receiverUrl}`);
    } else {
        console.log('Forwarding disabled; todo messages are logged only');
    }

    console.log(`Server started in port ${boundPort}`);
});

startMessaging(natsUrl, receiverUrl, shouldForward);

process.on('SIGTERM', stopProcess);
process.on('SIGINT', stopProcess);
