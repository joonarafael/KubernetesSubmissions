const FETCH_TIMEOUT_MS = 5000;
const BOT_USER = 'bot';

export interface GenericPayload {
    message: string;
    user: string;
}

function requiredUrl(value: string | undefined): string {
    if (typeof value !== 'string' || value === '') {
        throw new Error('MESSAGE_URL is not configured');
    }

    return value;
}

export function messageUrl(value: string | undefined): string {
    return requiredUrl(value);
}

export function forwardingEnabled(value: string | undefined): boolean {
    if (typeof value !== 'string' || value === '') {
        return true;
    }

    if (value === 'true') {
        return true;
    }

    if (value === 'false') {
        return false;
    }

    throw new Error(`Invalid FORWARD_MESSAGES "${value}". Expected true or false.`);
}

export function genericPayload(message: string): GenericPayload {
    return {
        message,
        user: BOT_USER,
    };
}

export function forwardMessage(url: string, message: string): Promise<void> {
    return fetch(url, {
        body: JSON.stringify(genericPayload(message)),
        headers: {
            'accept': 'application/json',
            'content-type': 'application/json',
        },
        method: 'POST',
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    }).then((response) => {
        if (!response.ok) {
            throw new Error(`Message receiver responded with status ${response.status}`);
        }
    });
}
