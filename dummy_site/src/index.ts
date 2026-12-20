import {
    AppsV1Api,
    CoreV1Api,
    CustomObjectsApi,
    KubeConfig,
    type KubernetesListObject,
    NetworkingV1Api,
    makeInformer,
} from '@kubernetes/client-node';
import { type ClusterApis, deleteSiteResources, ensureSiteResources } from './cluster.js';
import {
    type DummySite,
    GROUP,
    PLURAL,
    type SiteIdentity,
    VERSION,
    isDeleting,
    parseSite,
    siteHost,
    siteKey,
} from './site.js';
import { errorMessage } from './error-message.js';
import { fetchPage } from './page.js';

const kubeConfig = new KubeConfig();
kubeConfig.loadFromDefault();

const customApi = kubeConfig.makeApiClient(CustomObjectsApi);
const apis: ClusterApis = {
    apps: kubeConfig.makeApiClient(AppsV1Api),
    core: kubeConfig.makeApiClient(CoreV1Api),
    networking: kubeConfig.makeApiClient(NetworkingV1Api),
};

const queues = new Map<string, Promise<void>>();

function enqueue(key: string, work: () => Promise<void>): void {
    const previous = queues.get(key);
    let start = Promise.resolve();

    if (previous) {
        start = previous;
    }

    const next = start.then(work, work).catch((error: unknown) => {
        console.log(`DummySite ${key} failed: ${errorMessage(error)}`);
    });

    queues.set(key, next);
}

function listDummySites(): Promise<KubernetesListObject<DummySite>> {
    return customApi
        .listCustomObjectForAllNamespaces({
            group: GROUP,
            resourcePlural: PLURAL,
            version: VERSION,
        })
        .then((result: unknown) => result as KubernetesListObject<DummySite>);
}

function reconcileSite(site: SiteIdentity): Promise<void> {
    console.log(`Copying ${site.websiteUrl} for DummySite ${siteKey(site)}`);

    return fetchPage(site.websiteUrl)
        .then((html) => ensureSiteResources(apis, site, html))
        .then(() => {
            console.log(
                `DummySite ${siteKey(site)} is served at http://${siteHost(site.name)}/ and Service ${site.namespace}/dummysite-${site.name}`,
            );
        });
}

function handleDelete(object: DummySite): void {
    try {
        const site = parseSite(object);

        enqueue(siteKey(site), () => {
            console.log(`Removing resources for DummySite ${siteKey(site)}`);

            return deleteSiteResources(apis, site);
        });
    } catch (error: unknown) {
        console.log(`Ignoring DummySite delete: ${errorMessage(error)}`);
    }
}

function handleUpsert(object: DummySite): void {
    if (isDeleting(object)) {
        handleDelete(object);

        return;
    }

    try {
        const site = parseSite(object);

        enqueue(siteKey(site), () => reconcileSite(site));
    } catch (error: unknown) {
        console.log(`Ignoring DummySite event: ${errorMessage(error)}`);
    }
}

const informer = makeInformer<DummySite>(
    kubeConfig,
    `/apis/${GROUP}/${VERSION}/${PLURAL}`,
    listDummySites,
);

informer.on('add', handleUpsert);
informer.on('update', handleUpsert);
informer.on('delete', handleDelete);
informer.on('error', (error: unknown) => {
    console.log(`DummySite watch error: ${errorMessage(error)}`);
});

function shutdown(): void {
    informer.stop().catch((error: unknown) => {
        console.log(`Failed to stop DummySite controller: ${errorMessage(error)}`);
    });
}

await informer.start();
console.log('DummySite controller started');

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
