const DEFAULT_GREETER_URL = 'http://greeter-svc:8080/';
const FETCH_TIMEOUT_MS = 2000;
const GREETING_ERROR = 'GreetingError';

export function greeterUrl(value: string | undefined): string {
    if (typeof value !== 'string' || value === '') {
        return DEFAULT_GREETER_URL;
    }

    return value;
}

function errorMessage(error: unknown): string {
    if (error instanceof Error) {
        return error.message;
    }

    return 'Unknown error';
}

export function isGreetingError(error: unknown): error is Error {
    return error instanceof Error && error.name === GREETING_ERROR;
}

function asGreetingError(error: unknown): Error {
    const wrapped = new Error(errorMessage(error));
    wrapped.name = GREETING_ERROR;

    return wrapped;
}

export function readGreeting(url: string): Promise<string> {
    return fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
        .then((response) => {
            if (!response.ok) {
                throw new Error(`Greeter responded with status ${response.status}`);
            }

            return response.text().then((body) => {
                const greeting = body.trim();

                if (greeting === '') {
                    throw new Error('Greeter returned an empty greeting');
                }

                return greeting;
            });
        })
        .catch((error: unknown) => {
            throw asGreetingError(error);
        });
}
