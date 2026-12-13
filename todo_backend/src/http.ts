import type { IncomingMessage, ServerResponse } from 'node:http';

export const HTTP_OK = 200;
export const HTTP_CREATED = 201;
export const HTTP_SEE_OTHER = 303;
export const HTTP_BAD_REQUEST = 400;
export const HTTP_NOT_FOUND = 404;
export const HTTP_INTERNAL_SERVER_ERROR = 500;
export const JSON_MEDIA_TYPE = 'application/json';
export const FORM_MEDIA_TYPE = 'application/x-www-form-urlencoded';

const HEADER_SEPARATOR = ';';
const HEADER_START = 0;

export function mediaType(header: string | undefined): string {
    if (typeof header !== 'string' || header === '') {
        return '';
    }

    const separatorIndex = header.indexOf(HEADER_SEPARATOR);
    let raw = header;

    if (separatorIndex >= HEADER_START) {
        raw = header.slice(HEADER_START, separatorIndex);
    }

    return raw.trim().toLowerCase();
}

export function errorMessage(error: unknown): string {
    if (error instanceof Error) {
        return error.message;
    }

    return 'Unknown error';
}

export function sendText(response: ServerResponse, status: number, body: string): void {
    response.writeHead(status, {
        'cache-control': 'no-store',
        'content-type': 'text/plain; charset=utf-8',
    });
    response.end(body);
}

export function sendJson(response: ServerResponse, status: number, body: unknown): void {
    response.writeHead(status, {
        'cache-control': 'no-store',
        'content-type': 'application/json; charset=utf-8',
    });
    response.end(`${JSON.stringify(body)}\n`);
}

export function redirect(response: ServerResponse, location: string): void {
    response.writeHead(HTTP_SEE_OTHER, {
        'cache-control': 'no-store',
        'content-type': 'text/plain; charset=utf-8',
        location,
    });
    response.end('See other\n');
}

export function discardBody(request: IncomingMessage): void {
    request.resume();
}
