const FETCH_TIMEOUT_MS = 2000;
const TODO_READ_ERROR = 'TodoReadError';
const TODO_MIN_LENGTH = 1;
const TODO_MAX_LENGTH = 140;
const MIN_TODO_ID = 1;
const MAX_TODO_ID = 2_147_483_647;

export function todoBackendUrl(value: string | undefined): string {
    if (typeof value !== 'string' || value === '') {
        throw new Error('TODO_BACKEND_URL is not configured');
    }

    return value;
}

export interface TodoItem {
    id: number;
    todo: string;
    done: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isTodoId(value: unknown): value is number {
    return (
        typeof value === 'number' &&
        Number.isSafeInteger(value) &&
        value >= MIN_TODO_ID &&
        value <= MAX_TODO_ID
    );
}

function isTodoItem(value: unknown): value is TodoItem {
    if (!isRecord(value)) {
        return false;
    }

    const { id, todo, done } = value;

    return (
        isTodoId(id) &&
        typeof todo === 'string' &&
        todo.length >= TODO_MIN_LENGTH &&
        todo.length <= TODO_MAX_LENGTH &&
        typeof done === 'boolean'
    );
}

function parseJson(content: string): unknown {
    try {
        return JSON.parse(content) as unknown;
    } catch {
        throw new Error('Invalid todo list');
    }
}

function parseTodos(content: string): TodoItem[] {
    const value = parseJson(content);

    if (!Array.isArray(value)) {
        throw new TypeError('Invalid todo list');
    }

    return value.map((item) => {
        if (!isTodoItem(item)) {
            throw new TypeError('Invalid todo list');
        }

        return item;
    });
}

function errorMessage(error: unknown): string {
    if (error instanceof Error) {
        return error.message;
    }

    return 'Unknown error';
}

export function todoErrorMessage(error: unknown): string {
    return errorMessage(error);
}

function asTodoReadError(error: unknown): Error {
    const wrapped = new Error(errorMessage(error));
    wrapped.name = TODO_READ_ERROR;

    return wrapped;
}

export function readTodos(url: string): Promise<TodoItem[]> {
    return fetch(url, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    })
        .then((response) => {
            if (!response.ok) {
                throw new Error(`Todo backend responded with status ${response.status}`);
            }

            return response.text().then((body) => parseTodos(body));
        })
        .catch((error: unknown) => {
            throw asTodoReadError(error);
        });
}
