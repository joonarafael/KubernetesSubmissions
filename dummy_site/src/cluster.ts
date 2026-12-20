import type {
    AppsV1Api,
    CoreV1Api,
    NetworkingV1Api,
    V1ConfigMap,
    V1Deployment,
} from '@kubernetes/client-node';
import { HTML_KEY, type SiteIdentity, URL_ANNOTATION, resourceName } from './site.js';
import { configMapFor, deploymentFor, ingressFor, serviceFor } from './objects.js';
import { createIfMissing, deleteIfPresent, ignoreResult, readExisting } from './kube-helpers.js';

export interface ClusterApis {
    apps: AppsV1Api;
    core: CoreV1Api;
    networking: NetworkingV1Api;
}

interface ConfigMapUpdate {
    apis: ClusterApis;
    existing: V1ConfigMap;
    html: string;
    site: SiteIdentity;
}

function annotationValue(annotations: Record<string, string> | undefined, key: string): string {
    if (typeof annotations !== 'object' || annotations === null) {
        return '';
    }

    const value = annotations[key];

    if (typeof value !== 'string') {
        return '';
    }

    return value;
}

function configMapHtml(configMap: V1ConfigMap): string {
    const { data } = configMap;

    if (typeof data !== 'object' || data === null) {
        return '';
    }

    const html = data[HTML_KEY];

    if (typeof html !== 'string') {
        return '';
    }

    return html;
}

function configMapUrl(configMap: V1ConfigMap): string {
    const { metadata } = configMap;

    if (typeof metadata !== 'object' || metadata === null) {
        return '';
    }

    return annotationValue(metadata.annotations, URL_ANNOTATION);
}

function stampExistingMetadata(existing: V1ConfigMap, site: SiteIdentity): void {
    const current = existing.metadata;
    const next = configMapFor(site, '').metadata;

    if (
        typeof current !== 'object' ||
        current === null ||
        typeof next !== 'object' ||
        next === null
    ) {
        existing.metadata = next;
        return;
    }

    current.annotations = next.annotations;
    current.labels = next.labels;
    current.ownerReferences = next.ownerReferences;
}

function createConfigMap(apis: ClusterApis, site: SiteIdentity, html: string): Promise<void> {
    return createIfMissing(() =>
        apis.core.createNamespacedConfigMap({
            body: configMapFor(site, html),
            namespace: site.namespace,
        }),
    );
}

function replaceConfigMap(update: ConfigMapUpdate): Promise<void> {
    const { apis, existing, html, site } = update;

    stampExistingMetadata(existing, site);
    existing.data = { [HTML_KEY]: html };

    return apis.core
        .replaceNamespacedConfigMap({
            body: existing,
            name: resourceName(site.name),
            namespace: site.namespace,
        })
        .then(ignoreResult);
}

function upsertConfigMap(apis: ClusterApis, site: SiteIdentity, html: string): Promise<void> {
    const name = resourceName(site.name);

    return readExisting(() =>
        apis.core.readNamespacedConfigMap({ name, namespace: site.namespace }),
    ).then((existing) => {
        if (existing === false) {
            return createConfigMap(apis, site, html);
        }

        if (configMapHtml(existing) === html && configMapUrl(existing) === site.websiteUrl) {
            return;
        }

        return replaceConfigMap({ apis, existing, html, site });
    });
}

function templateAnnotations(deployment: V1Deployment): Record<string, string> | undefined {
    const { spec } = deployment;

    if (typeof spec !== 'object' || spec === null) {
        return {};
    }

    const { metadata } = spec.template;

    if (typeof metadata !== 'object' || metadata === null) {
        return {};
    }

    return metadata.annotations;
}

function deploymentUrl(deployment: V1Deployment): string {
    return annotationValue(templateAnnotations(deployment), URL_ANNOTATION);
}

function createDeployment(apis: ClusterApis, site: SiteIdentity): Promise<void> {
    return createIfMissing(() =>
        apis.apps.createNamespacedDeployment({
            body: deploymentFor(site),
            namespace: site.namespace,
        }),
    );
}

function replaceDeployment(
    apis: ClusterApis,
    site: SiteIdentity,
    existing: V1Deployment,
): Promise<void> {
    const desired = deploymentFor(site);
    const desiredMetadata = desired.metadata;
    const existingMetadata = existing.metadata;

    if (
        typeof desiredMetadata === 'object' &&
        desiredMetadata !== null &&
        typeof existingMetadata === 'object' &&
        existingMetadata !== null
    ) {
        desiredMetadata.resourceVersion = existingMetadata.resourceVersion;
    }

    return apis.apps
        .replaceNamespacedDeployment({
            body: desired,
            name: resourceName(site.name),
            namespace: site.namespace,
        })
        .then(ignoreResult);
}

function upsertDeployment(apis: ClusterApis, site: SiteIdentity): Promise<void> {
    const name = resourceName(site.name);

    return readExisting(() =>
        apis.apps.readNamespacedDeployment({ name, namespace: site.namespace }),
    ).then((existing) => {
        if (existing === false) {
            return createDeployment(apis, site);
        }

        if (deploymentUrl(existing) === site.websiteUrl) {
            return;
        }

        return replaceDeployment(apis, site, existing);
    });
}

function upsertService(apis: ClusterApis, site: SiteIdentity): Promise<void> {
    const name = resourceName(site.name);

    return readExisting(() =>
        apis.core.readNamespacedService({ name, namespace: site.namespace }),
    ).then((existing) => {
        if (existing !== false) {
            return;
        }

        return createIfMissing(() =>
            apis.core.createNamespacedService({
                body: serviceFor(site),
                namespace: site.namespace,
            }),
        );
    });
}

function upsertIngress(apis: ClusterApis, site: SiteIdentity): Promise<void> {
    const name = resourceName(site.name);

    return readExisting(() =>
        apis.networking.readNamespacedIngress({ name, namespace: site.namespace }),
    ).then((existing) => {
        if (existing !== false) {
            return;
        }

        return createIfMissing(() =>
            apis.networking.createNamespacedIngress({
                body: ingressFor(site),
                namespace: site.namespace,
            }),
        );
    });
}

export function ensureSiteResources(
    apis: ClusterApis,
    site: SiteIdentity,
    html: string,
): Promise<void> {
    return upsertConfigMap(apis, site, html)
        .then(() => upsertDeployment(apis, site))
        .then(() => upsertService(apis, site))
        .then(() => upsertIngress(apis, site));
}

export function deleteSiteResources(apis: ClusterApis, site: SiteIdentity): Promise<void> {
    const name = resourceName(site.name);
    const { namespace } = site;

    return deleteIfPresent(() => apis.networking.deleteNamespacedIngress({ name, namespace }))
        .then(() => deleteIfPresent(() => apis.core.deleteNamespacedService({ name, namespace })))
        .then(() =>
            deleteIfPresent(() => apis.apps.deleteNamespacedDeployment({ name, namespace })),
        )
        .then(() =>
            deleteIfPresent(() => apis.core.deleteNamespacedConfigMap({ name, namespace })),
        );
}
