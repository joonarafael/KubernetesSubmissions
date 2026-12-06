import { type IncomingMessage, type ServerResponse, createServer } from 'node:http';
import { closeDatabase, openDatabase, readPingCount, recordPing } from './database.js';

const DEFAULT_PORT = 8080;
const MAX_PORT = 65_535;
const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;
const HTTP_SERVICE_UNAVAILABLE = 503;
const ROOT_PATH = '/';
const PINGPONG_PATH = '/pingpong';
const PINGS_PATH = '/pings';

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

function errorMessage(error: unknown): string {
    if (error instanceof Error) {
        return error.message;
    }

    return 'Unknown error';
}

const port = parsePort(process.env.PORT);

function sendText(response: ServerResponse, status: number, body: string): void {
    response.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' });
    response.end(body);
}

function sendDatabaseError(response: ServerResponse, error: unknown): void {
    console.log(`Failed to use ping counter: ${errorMessage(error)}`);

    sendText(response, HTTP_SERVICE_UNAVAILABLE, 'Ping count is not available\n');
}

function handleGet(response: ServerResponse, pathName: string): void {
    // Load balancer health checks request / even when user traffic is routed to /pingpong.
    if (pathName === ROOT_PATH) {
        readPingCount()
            .then(() => {
                sendText(response, HTTP_OK, 'ok\n');
            })
            .catch((error: unknown) => {
                sendDatabaseError(response, error);
            });

        return;
    }

    if (pathName === PINGS_PATH) {
        readPingCount()
            .then((count) => {
                sendText(response, HTTP_OK, `${count}\n`);
            })
            .catch((error: unknown) => {
                sendDatabaseError(response, error);
            });

        return;
    }

    if (pathName === PINGPONG_PATH) {
        recordPing()
            .then((count) => {
                sendText(response, HTTP_OK, `pong ${count}\n`);
            })
            .catch((error: unknown) => {
                sendDatabaseError(response, error);
            });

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

await openDatabase();

server.listen(port, '0.0.0.0', () => {
    const address = server.address();
    let boundPort = port;

    if (typeof address === 'object' && address !== null) {
        boundPort = address.port;
    }

    console.log(`Server started in port ${boundPort}`);
});

function shutdown(): void {
    server.close();
    closeDatabase().catch((error: unknown) => {
        console.log(`Failed to close database connection: ${errorMessage(error)}`);
    });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
