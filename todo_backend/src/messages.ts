import { type NatsConnection, connect } from '@nats-io/transport-node';

const DEFAULT_TODO_SUBJECT = 'todos';
const INITIAL_RETRY_DELAY_MS = 1000;
const MAX_RETRY_DELAY_MS = 5000;
const RETRY_BACKOFF_FACTOR = 2;

export type TodoAction = 'created' | 'updated';

export interface TodoEvent {
    action: TodoAction;
    done: boolean;
    id: number;
    todo: string;
}

interface MessagingRuntime {
    connection?: NatsConnection;
}

interface TodoSnapshot {
    done: boolean;
    id: number;
    todo: string;
}

const runtime: MessagingRuntime = {};

function errorMessage(error: unknown): string {
    if (error instanceof Error) {
        return error.message;
    }

    return 'Unknown error';
}

function natsUrl(): string {
    const value = process.env.NATS_URL;

    if (typeof value !== 'string') {
        return '';
    }

    return value;
}

function todoSubject(): string {
    const value = process.env.TODO_SUBJECT;

    if (typeof value !== 'string' || value === '') {
        return DEFAULT_TODO_SUBJECT;
    }

    return value;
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

function todoEvent(action: TodoAction, todo: TodoSnapshot): TodoEvent {
    return {
        action,
        done: todo.done,
        id: todo.id,
        todo: todo.todo,
    };
}

function clearConnection(): void {
    delete runtime.connection;
}

function watchConnection(connection: NatsConnection): void {
    connection.closed().then(
        (error) => {
            clearConnection();

            if (error) {
                console.log(`NATS connection closed: ${error.message}`);
            }
        },
        (error: unknown) => {
            clearConnection();
            console.log(`NATS connection closed: ${errorMessage(error)}`);
        },
    );
}

function connectMessaging(url: string, delayMs: number): Promise<void> {
    return connect({
        maxReconnectAttempts: -1,
        name: 'todo-backend',
        servers: url,
    })
        .then((connection) => {
            runtime.connection = connection;
            console.log(`Connected to NATS ${connection.getServer()}`);
            watchConnection(connection);
        })
        .catch((error: unknown) => {
            console.log(`NATS is not ready: ${errorMessage(error)}`);

            return wait(delayMs).then(() => connectMessaging(url, nextDelay(delayMs)));
        });
}

export function openMessaging(): void {
    const url = natsUrl();

    if (url === '') {
        console.log('NATS_URL is not configured; todo events will not be published');

        return;
    }

    connectMessaging(url, INITIAL_RETRY_DELAY_MS).catch((error: unknown) => {
        console.log(`Failed to start NATS connection: ${errorMessage(error)}`);
    });
}

export function closeMessaging(): Promise<void> {
    const { connection } = runtime;

    if (!connection) {
        return Promise.resolve();
    }

    clearConnection();

    return connection.drain();
}

export function publishTodoEvent(action: TodoAction, todo: TodoSnapshot): Promise<void> {
    const { connection } = runtime;

    if (!connection) {
        console.log(`Skipped NATS publish for ${action} todo ${todo.id}: not connected`);

        return Promise.resolve();
    }

    try {
        connection.publish(todoSubject(), JSON.stringify(todoEvent(action, todo)));
    } catch (error: unknown) {
        console.log(`Failed to publish ${action} todo ${todo.id}: ${errorMessage(error)}`);

        return Promise.resolve();
    }

    return connection.flush().then(
        () => {
            console.log(`Published ${action} todo ${todo.id}`);
        },
        (error: unknown) => {
            console.log(`Failed to publish ${action} todo ${todo.id}: ${errorMessage(error)}`);
        },
    );
}
