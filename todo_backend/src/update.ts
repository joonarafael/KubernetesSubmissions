import {
    HTTP_BAD_REQUEST,
    HTTP_INTERNAL_SERVER_ERROR,
    HTTP_NOT_FOUND,
    HTTP_OK,
    JSON_MEDIA_TYPE,
    errorMessage,
    mediaType,
    sendJson,
    sendText,
} from './http.js';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { isTodoInputError, isTodoNotFoundError, setTodoDone, todoInputError } from './todos.js';
import { readBody } from './body.js';

const TODOS_PATH = '/todos';
const TODO_ITEM_PREFIX = `${TODOS_PATH}/`;
const MIN_TODO_ID = 1;
const MAX_TODO_ID = 2_147_483_647;
const TODO_ID_PATTERN = /^\d{1,10}$/u;

function isDoneUpdate(value: unknown): value is { done: boolean } {
    return (
        typeof value === 'object' &&
        value !== null &&
        'done' in value &&
        typeof value.done === 'boolean'
    );
}

function todoId(pathName: string): number {
    return Number(pathName.slice(TODO_ITEM_PREFIX.length));
}

function isTodoItemPath(pathName: string): boolean {
    if (!pathName.startsWith(TODO_ITEM_PREFIX)) {
        return false;
    }

    const rawId = pathName.slice(TODO_ITEM_PREFIX.length);

    if (!TODO_ID_PATTERN.test(rawId)) {
        return false;
    }

    const id = todoId(pathName);

    return Number.isSafeInteger(id) && id >= MIN_TODO_ID && id <= MAX_TODO_ID;
}

function parseJson(body: string): unknown {
    try {
        return JSON.parse(body) as unknown;
    } catch {
        throw todoInputError('Invalid request body');
    }
}

function doneFlag(body: string): boolean {
    const value = parseJson(body);

    if (!isDoneUpdate(value)) {
        throw todoInputError('Invalid request body');
    }

    return value.done;
}

function logTodoUpdate(id: number, outcome: string, detail: string): void {
    console.log(`PUT ${TODOS_PATH}/${id} ${outcome}: ${detail}`);
}

function sendUpdateFailure(response: ServerResponse, id: number, error: unknown): void {
    if (isTodoInputError(error)) {
        logTodoUpdate(id, 'rejected', errorMessage(error));
        sendText(response, HTTP_BAD_REQUEST, `${errorMessage(error)}\n`);

        return;
    }

    if (isTodoNotFoundError(error)) {
        logTodoUpdate(id, 'rejected', errorMessage(error));
        sendText(response, HTTP_NOT_FOUND, `${errorMessage(error)}\n`);

        return;
    }

    console.log(`Failed to update todo ${id}: ${errorMessage(error)}`);
    sendText(response, HTTP_INTERNAL_SERVER_ERROR, 'Failed to update todo\n');
}

function handleTodoUpdate(response: ServerResponse, id: number, body: string): Promise<void> {
    const done = doneFlag(body);

    return setTodoDone(id, done).then((updated) => {
        logTodoUpdate(id, 'accepted', `done=${updated.done}`);
        sendJson(response, HTTP_OK, updated);
    });
}

function updateTodo(request: IncomingMessage, response: ServerResponse, id: number): void {
    const contentType = request.headers['content-type'];

    readBody(request)
        .then((body) => {
            if (mediaType(contentType) !== JSON_MEDIA_TYPE) {
                throw todoInputError('Invalid request body');
            }

            return handleTodoUpdate(response, id, body);
        })
        .catch((error: unknown) => {
            sendUpdateFailure(response, id, error);
        });
}

export function tryUpdateTodo(
    request: IncomingMessage,
    response: ServerResponse,
    pathName: string,
): boolean {
    if (request.method !== 'PUT' || !isTodoItemPath(pathName)) {
        return false;
    }

    updateTodo(request, response, todoId(pathName));

    return true;
}
