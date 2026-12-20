import type { KubernetesObject, V1OwnerReference } from '@kubernetes/client-node';

export const GROUP = 'stable.dwk';
export const VERSION = 'v1';
export const PLURAL = 'dummysites';
export const KIND = 'DummySite';
export const API_VERSION = `${GROUP}/${VERSION}`;
export const DEFAULT_NAMESPACE = 'default';
export const RESOURCE_PREFIX = 'dummysite-';
export const HTML_KEY = 'index.html';
export const URL_ANNOTATION = 'stable.dwk/website-url';
export const HOST_SUFFIX = 'dummysite.local';
export const NGINX_IMAGE = 'nginx:1.27-alpine';
export const HTTP_PORT = 80;
export const APP_LABEL = 'dummy-site';
export const MANAGED_BY_LABEL = 'dummy-site-controller';

const DNS_LABEL = /^[a-z0-9](?:[-a-z0-9]*[a-z0-9])?$/u;
const MAX_DNS_LABEL = 63;

export interface DummySite extends KubernetesObject {
    spec?: {
        website_url?: string;
    };
}

export interface SiteIdentity {
    name: string;
    namespace: string;
    uid: string;
    websiteUrl: string;
}

export function resourceName(siteName: string): string {
    return `${RESOURCE_PREFIX}${siteName}`;
}

export function siteHost(siteName: string): string {
    return `${siteName}.${HOST_SUFFIX}`;
}

export function siteLabels(siteName: string): Record<string, string> {
    return {
        'app.kubernetes.io/instance': siteName,
        'app.kubernetes.io/managed-by': MANAGED_BY_LABEL,
        'app.kubernetes.io/name': APP_LABEL,
    };
}

export function ownerReference(site: SiteIdentity): V1OwnerReference {
    return {
        apiVersion: API_VERSION,
        controller: true,
        kind: KIND,
        name: site.name,
        uid: site.uid,
    };
}

function requiredText(label: string, value: string | undefined): string {
    if (typeof value !== 'string' || value.trim() === '') {
        throw new Error(`${label} is missing`);
    }

    return value.trim();
}

function metadataText(
    metadata: DummySite['metadata'],
    field: 'name' | 'namespace' | 'uid',
): string | undefined {
    if (typeof metadata !== 'object' || metadata === null) {
        return '';
    }

    return metadata[field];
}

function websiteUrlFrom(object: DummySite): string {
    const { spec } = object;

    if (typeof spec !== 'object' || spec === null) {
        throw new Error('website_url is missing');
    }

    return requiredText('website_url', spec.website_url);
}

function namespaceFrom(object: DummySite): string {
    const namespaceValue = metadataText(object.metadata, 'namespace');

    if (typeof namespaceValue === 'string' && namespaceValue.trim() !== '') {
        return namespaceValue.trim();
    }

    return DEFAULT_NAMESPACE;
}

function assertSiteName(name: string): void {
    if (!DNS_LABEL.test(name) || name.length > MAX_DNS_LABEL) {
        throw new Error(`DummySite name "${name}" is not a DNS label`);
    }

    if (resourceName(name).length > MAX_DNS_LABEL) {
        throw new Error(`DummySite name "${name}" is too long for generated resource names`);
    }
}

export function parseSite(object: DummySite): SiteIdentity {
    const name = requiredText('DummySite name', metadataText(object.metadata, 'name'));
    const uid = requiredText('DummySite uid', metadataText(object.metadata, 'uid'));

    assertSiteName(name);

    return {
        name,
        namespace: namespaceFrom(object),
        uid,
        websiteUrl: websiteUrlFrom(object),
    };
}

export function isDeleting(object: DummySite): boolean {
    const { metadata } = object;

    if (typeof metadata !== 'object' || metadata === null) {
        return false;
    }

    return Boolean(metadata.deletionTimestamp);
}

export function siteKey(site: Pick<SiteIdentity, 'name' | 'namespace'>): string {
    return `${site.namespace}/${site.name}`;
}
