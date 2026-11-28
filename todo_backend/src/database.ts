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

const CREATE_TODOS_SQL = `CREATE TABLE IF NOT EXISTS todos (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    todo text NOT NULL
)`;

const LIST_TODOS_SQL = `SELECT todo
FROM todos
ORDER BY id`;

const INSERT_TODO_SQL = `INSERT INTO todos (todo)
VALUES ($1)
RETURNING todo`;

interface TodoRow {
    todo: string;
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

function storedTodo(value: string): string {
    if (value !== '') {
        return value;
    }

    throw new Error('Todo row is invalid');
}

function todoFromResult(result: QueryResult<TodoRow>): string {
    if (result.rows.length === EMPTY_ROW_COUNT) {
        throw new Error('Todo row is missing');
    }

    return storedTodo(result.rows[FIRST_ROW_INDEX].todo);
}

function todosFromResult(result: QueryResult<TodoRow>): string[] {
    return result.rows.map((row) => storedTodo(row.todo));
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
    return pool.query(CREATE_TODOS_SQL);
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

export function readTodoTexts(): Promise<string[]> {
    return pool.query<TodoRow>(LIST_TODOS_SQL).then((result) => todosFromResult(result));
}

export function storeTodo(todo: string): Promise<string> {
    return pool.query<TodoRow>(INSERT_TODO_SQL, [todo]).then((result) => todoFromResult(result));
}
