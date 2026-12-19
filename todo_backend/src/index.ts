import {
    FORM_MEDIA_TYPE,
    HTTP_BAD_REQUEST,
    HTTP_CREATED,
    HTTP_INTERNAL_SERVER_ERROR,
    HTTP_NOT_FOUND,
    HTTP_OK,
    JSON_MEDIA_TYPE,
    discardBody,
    errorMessage,
    mediaType,
    redirect,
    sendJson,
    sendText,
} from './http.js';
import { type IncomingMessage, type ServerResponse, createServer } from 'node:http';
import { type TodoItem, addTodo, isTodoInputError, listTodos, todoInputError } from './todos.js';
import { closeDatabase, openDatabase } from './database.js';
import { closeMessaging, openMessaging } from './messages.js';
import { readBody } from './body.js';
import { tryUpdateTodo } from './update.js';

const DEFAULT_PORT = 8080;
const MAX_PORT = 65_535;
const TODOS_PATH = '/todos';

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

function isTodoBody(value: unknown): value is { todo: unknown } {
    return typeof value === 'object' && value !== null && 'todo' in value;
}

function parseJson(body: string): unknown {
    try {
        return JSON.parse(body) as unknown;
    } catch {
        throw todoInputError('Invalid request body');
    }
}

function todoTextFromJson(body: string): string {
    const value = parseJson(body);

    if (!isTodoBody(value) || typeof value.todo !== 'string') {
        throw todoInputError('Invalid request body');
    }

    return value.todo;
}

function todoTextFromForm(body: string): string {
    const todo = new URLSearchParams(body).get('todo');

    if (todo === null) {
        throw todoInputError('Invalid request body');
    }

    return todo;
}

function todoText(contentType: string | undefined, body: string): string {
    const type = mediaType(contentType);

    if (type === JSON_MEDIA_TYPE) {
        return todoTextFromJson(body);
    }

    if (type === FORM_MEDIA_TYPE) {
        return todoTextFromForm(body);
    }

    throw todoInputError('Invalid request body');
}

function logTodoRequest(outcome: string, detail: string): void {
    console.log(`POST ${TODOS_PATH} ${outcome}: ${detail}`);
}

function rejectionDetail(todo: string, reason: string): string {
    if (todo === '') {
        return reason;
    }

    return `${reason}: ${todo}`;
}

function rejectTodo(response: ServerResponse, todo: string, error: unknown): void {
    const reason = errorMessage(error);

    logTodoRequest('rejected', rejectionDetail(todo, reason));
    sendText(response, HTTP_BAD_REQUEST, `${reason}\n`);
}

function sendTodoFailure(response: ServerResponse, error: unknown): void {
    if (isTodoInputError(error)) {
        rejectTodo(response, '', error);

        return;
    }

    console.log(`Failed to create todo: ${errorMessage(error)}`);
    sendText(response, HTTP_INTERNAL_SERVER_ERROR, 'Failed to create todo\n');
}

function respondCreated(
    response: ServerResponse,
    created: TodoItem,
    formSubmission: boolean,
): void {
    logTodoRequest('accepted', created.todo);

    if (formSubmission) {
        redirect(response, '/');

        return;
    }

    sendJson(response, HTTP_CREATED, created);
}

function sendReadFailure(response: ServerResponse, error: unknown): void {
    console.log(`Failed to read todos: ${errorMessage(error)}`);
    sendText(response, HTTP_INTERNAL_SERVER_ERROR, 'Failed to read todos\n');
}

function handleTodoBody(
    response: ServerResponse,
    contentType: string | undefined,
    body: string,
): Promise<void> {
    const formSubmission = mediaType(contentType) === FORM_MEDIA_TYPE;
    let submitted = '';

    return Promise.resolve()
        .then(() => {
            submitted = todoText(contentType, body);

            return addTodo(submitted);
        })
        .then((created) => {
            respondCreated(response, created, formSubmission);
        })
        .catch((error: unknown) => {
            if (isTodoInputError(error)) {
                rejectTodo(response, submitted, error);

                return;
            }

            throw error;
        });
}

function createTodo(request: IncomingMessage, response: ServerResponse): void {
    const contentType = request.headers['content-type'];

    readBody(request)
        .then((body) => handleTodoBody(response, contentType, body))
        .catch((error: unknown) => {
            sendTodoFailure(response, error);
        });
}

function routeRequest(
    request: IncomingMessage,
    response: ServerResponse,
    pathName: string,
): boolean {
    if (pathName === TODOS_PATH && request.method === 'GET') {
        discardBody(request);
        listTodos().then(
            (todos) => {
                sendJson(response, HTTP_OK, todos);
            },
            (error: unknown) => {
                sendReadFailure(response, error);
            },
        );

        return true;
    }

    if (pathName === TODOS_PATH && request.method === 'POST') {
        createTodo(request, response);

        return true;
    }

    return tryUpdateTodo(request, response, pathName);
}

function handleRequest(request: IncomingMessage, response: ServerResponse): void {
    const pathName = requestPath(request.url);

    if (routeRequest(request, response, pathName)) {
        return;
    }

    discardBody(request);
    sendText(response, HTTP_NOT_FOUND, 'Not found\n');
}

const port = parsePort(process.env.PORT);
const server = createServer(handleRequest);

await openDatabase();

openMessaging();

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
    closeMessaging().catch((error: unknown) => {
        console.log(`Failed to close NATS connection: ${errorMessage(error)}`);
    });
    closeDatabase().catch((error: unknown) => {
        console.log(`Failed to close database connection: ${errorMessage(error)}`);
    });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
