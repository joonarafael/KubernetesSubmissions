import { type NatsConnection, type Subscription, connect } from '@nats-io/transport-node';
import { type TodoEvent, eventMessage, parseTodoEvent } from './event.js';
import { forwardMessage } from './forward.js';

const DEFAULT_TODO_SUBJECT = 'todos';
const DEFAULT_QUEUE_GROUP = 'broadcaster';
const INITIAL_RETRY_DELAY_MS = 1000;
const MAX_RETRY_DELAY_MS = 5000;
const RETRY_BACKOFF_FACTOR = 2;

interface MessagingRuntime {
    connection?: NatsConnection;
    subscription?: Subscription;
}

const runtime: MessagingRuntime = {};
let stopping = false;
let receiverUrl = '';
let natsUrl = '';
let shouldForward = true;
let todoSubject = DEFAULT_TODO_SUBJECT;
let queueGroup = DEFAULT_QUEUE_GROUP;

function errorMessage(error: unknown): string {
    if (error instanceof Error) {
        return error.message;
    }

    return 'Unknown error';
}

function podName(): string {
    const value = process.env.POD_NAME;

    if (typeof value !== 'string' || value === '') {
        return 'broadcaster';
    }

    return value;
}

function configuredText(name: string, fallback: string): string {
    const value = process.env[name];

    if (typeof value !== 'string' || value === '') {
        return fallback;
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

export function isMessagingReady(): boolean {
    return Boolean(runtime.connection && runtime.subscription);
}

function readTodoEvent(data: unknown): TodoEvent | false {
    try {
        return parseTodoEvent(data);
    } catch (error: unknown) {
        console.log(`Ignored invalid todo event: ${errorMessage(error)}`);

        return false;
    }
}

function handleTodoMessage(data: unknown): Promise<void> {
    const todoEvent = readTodoEvent(data);

    if (todoEvent === false) {
        return Promise.resolve();
    }

    const message = eventMessage(todoEvent);
    const name = podName();

    console.log(`Received ${todoEvent.action} todo ${todoEvent.id} on ${name}`);
    console.log(message);

    if (!shouldForward) {
        return Promise.resolve();
    }

    return forwardMessage(receiverUrl, message).then(
        () => {
            console.log(`Forwarded ${todoEvent.action} todo ${todoEvent.id} from ${name}`);
        },
        (error: unknown) => {
            console.log(
                `Failed to forward ${todoEvent.action} todo ${todoEvent.id}: ${errorMessage(error)}`,
            );
        },
    );
}

function consumeTodos(subscription: Subscription): void {
    const iterator = subscription[Symbol.asyncIterator]();

    const next = (): void => {
        iterator.next().then(
            (result) => {
                if (result.done) {
                    return;
                }

                handleTodoMessage(result.value.json()).then(next, (error: unknown) => {
                    console.log(`Failed to handle todo event: ${errorMessage(error)}`);
                    next();
                });
            },
            (error: unknown) => {
                if (!stopping) {
                    console.log(`Todo subscription stopped: ${errorMessage(error)}`);
                }
            },
        );
    };

    next();
}

function clearMessaging(): void {
    delete runtime.connection;
    delete runtime.subscription;
}

function attachConnection(connection: NatsConnection): void {
    const subscription = connection.subscribe(todoSubject, { queue: queueGroup });

    runtime.connection = connection;
    runtime.subscription = subscription;

    console.log(`Connected to NATS ${connection.getServer()}`);
    console.log(`Subscribed to ${todoSubject} in queue ${queueGroup}`);

    consumeTodos(subscription);
}

function connectMessaging(url: string, delayMs: number): Promise<void> {
    return connect({
        maxReconnectAttempts: -1,
        name: podName(),
        servers: url,
    })
        .then((connection) => {
            attachConnection(connection);

            return connection.closed().then(
                (error) => {
                    clearMessaging();

                    if (error) {
                        console.log(`NATS connection closed: ${error.message}`);
                    }

                    if (stopping) {
                        return;
                    }

                    return wait(INITIAL_RETRY_DELAY_MS).then(() =>
                        connectMessaging(url, INITIAL_RETRY_DELAY_MS),
                    );
                },
                (error: unknown) => {
                    clearMessaging();

                    console.log(`NATS connection closed: ${errorMessage(error)}`);

                    if (stopping) {
                        return;
                    }

                    return wait(INITIAL_RETRY_DELAY_MS).then(() =>
                        connectMessaging(url, INITIAL_RETRY_DELAY_MS),
                    );
                },
            );
        })
        .catch((error: unknown) => {
            if (stopping) {
                return;
            }

            console.log(`NATS is not ready: ${errorMessage(error)}`);

            return wait(delayMs).then(() => connectMessaging(url, nextDelay(delayMs)));
        });
}

export function startMessaging(url: string, messageUrl: string, forward: boolean): void {
    natsUrl = url;
    receiverUrl = messageUrl;
    shouldForward = forward;
    todoSubject = configuredText('TODO_SUBJECT', DEFAULT_TODO_SUBJECT);
    queueGroup = configuredText('QUEUE_GROUP', DEFAULT_QUEUE_GROUP);

    connectMessaging(natsUrl, INITIAL_RETRY_DELAY_MS).catch((error: unknown) => {
        console.log(`Failed to start NATS connection: ${errorMessage(error)}`);
    });
}

export function stopMessaging(): void {
    stopping = true;

    const { connection, subscription } = runtime;

    if (subscription) {
        subscription.unsubscribe();
    }

    if (connection) {
        connection.drain().catch((error: unknown) => {
            console.log(`Failed to close NATS connection: ${errorMessage(error)}`);
        });
    }
}
