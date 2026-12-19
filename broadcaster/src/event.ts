const TODO_MIN_LENGTH = 1;
const TODO_MAX_LENGTH = 140;
const MIN_TODO_ID = 1;
const MAX_TODO_ID = 2_147_483_647;

export type TodoAction = 'created' | 'updated';

export interface TodoEvent {
    action: TodoAction;
    done: boolean;
    id: number;
    todo: string;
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

function isTodoAction(value: unknown): value is TodoAction {
    return value === 'created' || value === 'updated';
}

export function parseTodoEvent(value: unknown): TodoEvent {
    if (!isRecord(value)) {
        throw new TypeError('Invalid todo event');
    }

    const { action, done, id, todo } = value;

    if (
        !isTodoAction(action) ||
        typeof done !== 'boolean' ||
        !isTodoId(id) ||
        typeof todo !== 'string' ||
        todo.length < TODO_MIN_LENGTH ||
        todo.length > TODO_MAX_LENGTH
    ) {
        throw new TypeError('Invalid todo event');
    }

    return { action, done, id, todo };
}

export function eventMessage(event: TodoEvent): string {
    if (event.action === 'created') {
        return `A todo was created: ${event.todo}`;
    }

    if (event.done) {
        return `A todo was marked done: ${event.todo}`;
    }

    return `A todo was updated: ${event.todo}`;
}
