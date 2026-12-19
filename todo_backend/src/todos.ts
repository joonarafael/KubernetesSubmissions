import {
    type StoredTodo,
    isMissingTodoError,
    readTodoRecords,
    storeTodo,
    updateTodoDone,
} from './database.js';
import { publishTodoEvent } from './messages.js';

const TODO_INPUT_ERROR = 'TodoInputError';
const TODO_NOT_FOUND_ERROR = 'TodoNotFoundError';
const TODO_MIN_LENGTH = 1;
const TODO_MAX_LENGTH = 140;
const MIN_TODO_ID = 1;
const MAX_TODO_ID = 2_147_483_647;

export interface TodoItem {
    id: number;
    todo: string;
    done: boolean;
}

function todoItem(record: StoredTodo): TodoItem {
    return {
        done: record.done,
        id: record.id,
        todo: record.todo,
    };
}

export function listTodos(): Promise<TodoItem[]> {
    return readTodoRecords().then((records) => records.map((record) => todoItem(record)));
}

export function todoInputError(message: string): Error {
    const error = new Error(message);
    error.name = TODO_INPUT_ERROR;

    return error;
}

export function isTodoInputError(error: unknown): error is Error {
    return error instanceof Error && error.name === TODO_INPUT_ERROR;
}

export function isTodoNotFoundError(error: unknown): error is Error {
    return error instanceof Error && error.name === TODO_NOT_FOUND_ERROR;
}

function todoNotFoundError(message: string): Error {
    const error = new Error(message);
    error.name = TODO_NOT_FOUND_ERROR;

    return error;
}

export function addTodo(value: string): Promise<TodoItem> {
    const todo = value.trim();

    if (todo.length < TODO_MIN_LENGTH || todo.length > TODO_MAX_LENGTH) {
        throw todoInputError(`Todo must be ${TODO_MIN_LENGTH} to ${TODO_MAX_LENGTH} characters`);
    }

    return storeTodo(todo).then((stored) => {
        const created = todoItem(stored);

        return publishTodoEvent('created', created).then(() => created);
    });
}

export function setTodoDone(id: number, done: boolean): Promise<TodoItem> {
    if (!Number.isSafeInteger(id) || id < MIN_TODO_ID || id > MAX_TODO_ID) {
        throw todoInputError('Invalid todo id');
    }

    return updateTodoDone(id, done).then(
        (updated) => {
            const todo = todoItem(updated);

            return publishTodoEvent('updated', todo).then(() => todo);
        },
        (error: unknown) => {
            if (isMissingTodoError(error)) {
                throw todoNotFoundError('Todo not found');
            }

            throw error;
        },
    );
}
