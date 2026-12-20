import { ApiException } from '@kubernetes/client-node';

const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;

export function isApiStatus(error: unknown, status: number): boolean {
    return error instanceof ApiException && error.code === status;
}

export function ignoreResult(value: unknown): void {
    Boolean(value);
}

export function readExisting<Item>(read: () => Promise<Item>): Promise<Item | false> {
    return read().catch((error: unknown) => {
        if (isApiStatus(error, HTTP_NOT_FOUND)) {
            return false;
        }

        throw error;
    });
}

export function createIfMissing(create: () => Promise<unknown>): Promise<void> {
    return create()
        .then(ignoreResult)
        .catch((error: unknown) => {
            if (!isApiStatus(error, HTTP_CONFLICT)) {
                throw error;
            }
        });
}

export function deleteIfPresent(remove: () => Promise<unknown>): Promise<void> {
    return remove()
        .then(ignoreResult)
        .catch((error: unknown) => {
            if (!isApiStatus(error, HTTP_NOT_FOUND)) {
                throw error;
            }
        });
}
