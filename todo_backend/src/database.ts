import { Pool, type QueryResult } from 'pg';

const MAX_PORT = 65_535;
const MIN_PORT = 1;
const CONNECTION_TIMEOUT_MS = 2000;
const STATEMENT_TIMEOUT_MS = 5000;
const POOL_MAX_CLIENTS = 2;
const INITIAL_RETRY_DELAY_MS = 1000;
const MAX_RETRY_DELAY_MS = 5000;
const RETRY_BACKOFF_FACTOR = 2;
const EMPTY_ROW_COUNT = 0;
const FIRST_ROW_INDEX = 0;
const MISSING_TODO_ERROR = 'MissingTodoError';

const MIN_TODO_ID = 1;
const MAX_TODO_ID = 2_147_483_647;

const CREATE_TODOS_SQL = `CREATE TABLE IF NOT EXISTS todos (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    todo text NOT NULL
)`;

// Volumes created before the done column still have the original table.
const ENSURE_DONE_COLUMN_SQL = `ALTER TABLE todos
ADD COLUMN IF NOT EXISTS done boolean NOT NULL DEFAULT false`;

const LIST_TODOS_SQL = `SELECT id, todo, done
FROM todos
ORDER BY id`;

const INSERT_TODO_SQL = `INSERT INTO todos (todo)
VALUES ($1)
RETURNING id, todo, done`;

const UPDATE_TODO_DONE_SQL = `UPDATE todos
SET done = $2
WHERE id = $1
RETURNING id, todo, done`;

interface TodoRow {
    id: number;
    todo: string;
    done: boolean;
}

export interface StoredTodo {
    id: number;
    todo: string;
    done: boolean;
}

function errorMessage(error: unknown): string {
    if (error instanceof Error) {
        return error.message;
    }

    return 'Unknown error';
}

function requiredText(name: string, value: string | undefined): string {
    if (typeof value !== 'string' || value === '') {
        throw new Error(`${name} is not configured`);
    }

    return value;
}

function requiredPort(name: string, value: string | undefined): number {
    const text = requiredText(name, value);

    if (!/^\d{1,5}$/u.test(text)) {
        throw new Error(
            `Invalid ${name} "${text}". Expected an integer from ${MIN_PORT} to ${MAX_PORT}.`,
        );
    }

    const port = Number(text);

    if (port < MIN_PORT || port > MAX_PORT) {
        throw new Error(
            `Invalid ${name} "${text}". Expected an integer from ${MIN_PORT} to ${MAX_PORT}.`,
        );
    }

    return port;
}

function wait(delayMs: number): Promise<void> {
    return new Promise((resolve) => {
        setTimeout(resolve, delayMs);
    });
}

function nextDelay(currentDelayMs: number): number {
    const increasedDelayMs = currentDelayMs * RETRY_BACKOFF_FACTOR;

    if (increasedDelayMs > MAX_RETRY_DELAY_MS) {
        return MAX_RETRY_DELAY_MS;
    }

    return increasedDelayMs;
}

function storedTodo(row: TodoRow): StoredTodo {
    if (!Number.isSafeInteger(row.id) || row.id < MIN_TODO_ID || row.id > MAX_TODO_ID) {
        throw new Error('Todo row is invalid');
    }

    if (typeof row.todo !== 'string' || row.todo === '' || typeof row.done !== 'boolean') {
        throw new Error('Todo row is invalid');
    }

    return {
        done: row.done,
        id: row.id,
        todo: row.todo,
    };
}

function todoFromResult(result: QueryResult<TodoRow>): StoredTodo {
    if (result.rows.length === EMPTY_ROW_COUNT) {
        throw new Error('Todo row is missing');
    }

    return storedTodo(result.rows[FIRST_ROW_INDEX]);
}

function todosFromResult(result: QueryResult<TodoRow>): StoredTodo[] {
    return result.rows.map((row) => storedTodo(row));
}

function missingTodoError(): Error {
    const error = new Error('Todo not found');
    error.name = MISSING_TODO_ERROR;

    return error;
}

export function isMissingTodoError(error: unknown): error is Error {
    return error instanceof Error && error.name === MISSING_TODO_ERROR;
}

function updatedTodo(result: QueryResult<TodoRow>): StoredTodo {
    if (result.rows.length === EMPTY_ROW_COUNT) {
        throw missingTodoError();
    }

    return storedTodo(result.rows[FIRST_ROW_INDEX]);
}

const pool = new Pool({
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
    database: requiredText('POSTGRES_DB', process.env.POSTGRES_DB),
    host: requiredText('POSTGRES_HOST', process.env.POSTGRES_HOST),
    max: POOL_MAX_CLIENTS,
    password: requiredText('POSTGRES_PASSWORD', process.env.POSTGRES_PASSWORD),
    port: requiredPort('POSTGRES_PORT', process.env.POSTGRES_PORT),
    query_timeout: STATEMENT_TIMEOUT_MS,
    statement_timeout: STATEMENT_TIMEOUT_MS,
    user: requiredText('POSTGRES_USER', process.env.POSTGRES_USER),
});

pool.on('error', (error: Error) => {
    console.log(`Postgres client error: ${error.message}`);
});

function ensureSchema(): Promise<unknown> {
    return pool.query(CREATE_TODOS_SQL).then(() => pool.query(ENSURE_DONE_COLUMN_SQL));
}

export function openDatabase(delayMs = INITIAL_RETRY_DELAY_MS): Promise<void> {
    return ensureSchema()
        .then(() => {
            console.log('Connected to Postgres');
        })
        .catch((error: unknown) => {
            console.log(`Postgres is not ready: ${errorMessage(error)}`);

            return wait(delayMs).then(() => openDatabase(nextDelay(delayMs)));
        });
}

export function closeDatabase(): Promise<void> {
    return pool.end();
}

export function readTodoRecords(): Promise<StoredTodo[]> {
    return pool.query<TodoRow>(LIST_TODOS_SQL).then((result) => todosFromResult(result));
}

export function storeTodo(todo: string): Promise<StoredTodo> {
    return pool.query<TodoRow>(INSERT_TODO_SQL, [todo]).then((result) => todoFromResult(result));
}

export function updateTodoDone(id: number, done: boolean): Promise<StoredTodo> {
    return pool
        .query<TodoRow>(UPDATE_TODO_DONE_SQL, [id, done])
        .then((result) => updatedTodo(result));
}
