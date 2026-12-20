const FETCH_TIMEOUT_MS = 15_000;
const MAX_HTML_BYTES = 900_000;
const USER_AGENT = 'dummy-site-controller/5.1';

function parseWebsiteUrl(value: string): URL {
    try {
        const parsed = new URL(value);

        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            throw new Error(`website_url must be http or https, got "${value}"`);
        }

        return parsed;
    } catch (error: unknown) {
        if (error instanceof Error && error.message.startsWith('website_url must')) {
            throw error;
        }

        throw new Error(`Invalid website_url "${value}"`, { cause: error });
    }
}

function pageFromResponse(parsed: URL, response: Response): Promise<string> {
    if (!response.ok) {
        throw new Error(`Fetch ${parsed.href} failed with HTTP ${response.status}`);
    }

    return response.arrayBuffer().then((buffer) => {
        const bytes = Buffer.from(buffer);

        if (bytes.byteLength > MAX_HTML_BYTES) {
            throw new Error(
                `Page at ${parsed.href} is ${bytes.byteLength} bytes, over the ${MAX_HTML_BYTES} byte ConfigMap limit`,
            );
        }

        return bytes.toString('utf8');
    });
}

export function fetchPage(websiteUrl: string): Promise<string> {
    const parsed = parseWebsiteUrl(websiteUrl);

    return fetch(parsed, {
        headers: {
            'accept': 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
            'user-agent': USER_AGENT,
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    }).then((response) => pageFromResponse(parsed, response));
}
