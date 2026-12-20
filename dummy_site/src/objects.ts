import {
    HTML_KEY,
    HTTP_PORT,
    NGINX_IMAGE,
    type SiteIdentity,
    URL_ANNOTATION,
    ownerReference,
    resourceName,
    siteHost,
    siteLabels,
} from './site.js';
import type { V1ConfigMap, V1Deployment, V1Ingress, V1Service } from '@kubernetes/client-node';

function metadataFor(site: SiteIdentity): {
    annotations: Record<string, string>;
    labels: Record<string, string>;
    name: string;
    namespace: string;
    ownerReferences: ReturnType<typeof ownerReference>[];
} {
    return {
        annotations: {
            [URL_ANNOTATION]: site.websiteUrl,
        },
        labels: siteLabels(site.name),
        name: resourceName(site.name),
        namespace: site.namespace,
        ownerReferences: [ownerReference(site)],
    };
}

export function configMapFor(site: SiteIdentity, html: string): V1ConfigMap {
    return {
        apiVersion: 'v1',
        data: {
            [HTML_KEY]: html,
        },
        kind: 'ConfigMap',
        metadata: metadataFor(site),
    };
}

function nginxContainer(): {
    image: string;
    name: string;
    ports: { containerPort: number; name: string }[];
    volumeMounts: { mountPath: string; name: string; readOnly: boolean }[];
} {
    return {
        image: NGINX_IMAGE,
        name: 'nginx',
        ports: [
            {
                containerPort: HTTP_PORT,
                name: 'http',
            },
        ],
        volumeMounts: [
            {
                mountPath: '/usr/share/nginx/html',
                name: 'html',
                readOnly: true,
            },
        ],
    };
}

export function deploymentFor(site: SiteIdentity): V1Deployment {
    const labels = siteLabels(site.name);
    const name = resourceName(site.name);

    return {
        apiVersion: 'apps/v1',
        kind: 'Deployment',
        metadata: metadataFor(site),
        spec: {
            replicas: 1,
            selector: {
                matchLabels: labels,
            },
            template: {
                metadata: {
                    annotations: {
                        [URL_ANNOTATION]: site.websiteUrl,
                    },
                    labels,
                },
                spec: {
                    containers: [nginxContainer()],
                    volumes: [
                        {
                            configMap: {
                                name,
                            },
                            name: 'html',
                        },
                    ],
                },
            },
        },
    };
}

export function serviceFor(site: SiteIdentity): V1Service {
    return {
        apiVersion: 'v1',
        kind: 'Service',
        metadata: metadataFor(site),
        spec: {
            ports: [
                {
                    name: 'http',
                    port: HTTP_PORT,
                    targetPort: HTTP_PORT,
                },
            ],
            selector: siteLabels(site.name),
            type: 'ClusterIP',
        },
    };
}

export function ingressFor(site: SiteIdentity): V1Ingress {
    const name = resourceName(site.name);

    return {
        apiVersion: 'networking.k8s.io/v1',
        kind: 'Ingress',
        metadata: metadataFor(site),
        spec: {
            ingressClassName: 'traefik',
            rules: [
                {
                    host: siteHost(site.name),
                    http: {
                        paths: [
                            {
                                backend: {
                                    service: {
                                        name,
                                        port: {
                                            number: HTTP_PORT,
                                        },
                                    },
                                },
                                path: '/',
                                pathType: 'Prefix',
                            },
                        ],
                    },
                },
            ],
        },
    };
}
