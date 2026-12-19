# KubernetesSubmissions

Repository for the [DevOps with Kubernetes (2026)](https://courses.mooc.fi/org/uh-cs/courses/devops-with-kubernetes-2026) MOOC; exercise returns and local notes.

## Quick reference

Handy commands from the course material ([First deploy](https://courses.mooc.fi/org/uh-cs/courses/devops-with-kubernetes-2026/chapter-2/first-deploy)). Prefer **declarative** YAML (`kubectl apply -f`) over imperative one-offs when you can.

### Shell setup

```bash
# Bash completion (add to ~/.bashrc)
source <(kubectl completion bash)

# Zsh
source <(kubectl completion zsh)
```

Docker CLI -> kubectl cheat sheet: [kubernetes.io/docs/reference/kubectl/docker-cli-to-kubectl/](https://kubernetes.io/docs/reference/kubectl/docker-cli-to-kubectl/).

### k3d: Local cluster

Course default: **2 agent nodes**, cluster name `k3s-default`, kubectl context `k3d-k3s-default`.

```bash
# Create cluster (tested in material with k3d v5.8.3)
k3d cluster create -a 2

# List / inspect
k3d cluster list
docker ps --filter name=k3d
k3d kubeconfig get k3s-default

# Point kubectl at the cluster
kubectl config use-context k3d-k3s-default
kubectl cluster-info

# Pause / resume (saves CPU/RAM when not exercising)
k3d cluster stop
k3d cluster start

# Remove cluster entirely
k3d cluster delete
```

**Tips**

- Do **not** run `k3d` with `sudo` (kubeconfig may end up outside `~/.kube`).
- If you get permission errors, fix [Docker post-install](https://docs.docker.com/engine/install/linux-postinstall/) (user in `docker` group).
- **Local images** (k3d only): `k3d image import <image>`, then set `imagePullPolicy: IfNotPresent` or `Never` on the deployment (`kubectl edit deployment <name>`).

### kubectl — context & discovery

```bash
kubectl config current-context
kubectl config get-contexts
kubectl config use-context k3d-k3s-default

kubectl get nodes
kubectl get all                    # current namespace
kubectl get pods -A                # all namespaces
kubectl get deployments
kubectl get replicasets

kubectl explain pod                # built-in docs
kubectl explain deployment.spec
```

### Deploy & manage workloads

**Imperative** (fine for learning; prefer YAML later):

```bash
kubectl create deployment hashgenerator-dep --image=jakousa/dwk-app1

kubectl scale deployment/hashgenerator-dep --replicas=4
kubectl set image deployment/hashgenerator-dep hashgenerator=jakousa/dwk-app1:<tag>

kubectl delete deployment hashgenerator-dep
```

**Declarative** (preferred):

```bash
kubectl apply -f manifests/deployment.yaml
kubectl delete -f manifests/deployment.yaml

# Remote manifest (course example)
kubectl apply -f https://raw.githubusercontent.com/kubernetes-hy/material-example/master/app1/manifests/deployment.yaml
```

Minimal deployment skeleton (`manifests/deployment.yaml`):

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: hashgenerator-dep
spec:
  replicas: 1
  selector:
    matchLabels:
      app: hashgenerator
  template:
    metadata:
      labels:
        app: hashgenerator
    spec:
      containers:
        - name: hashgenerator
          image: jakousa/dwk-app1
```

Use **image tags** (not only `latest`) so rollouts pull new versions when you change the manifest.

### Logs, exec, debug

```bash
kubectl get pods
kubectl logs <pod-name>
kubectl logs -f <pod-name>              # follow
kubectl logs -f deployment/<name>       # pick a pod from the deployment

kubectl describe pod <pod-name>
kubectl describe deployment <name>

kubectl exec -it <pod-name> -- sh       # or /bin/sh, bash if present
```

### Docker (app dev, before K8s)

```bash
docker run jakousa/dwk-app1
docker build -t <user>/<image>:<tag> .
docker push <user>/<image>:<tag>
```

### Course links

| Resource             | URL                                                                   |
| -------------------- | --------------------------------------------------------------------- |
| Course               | https://courses.mooc.fi/org/uh-cs/courses/devops-with-kubernetes-2026 |
| Example apps         | https://github.com/kubernetes-hy/material-example                     |
| Submissions template | https://github.com/mluukkai/KubernetesSubmissions                     |
| Google Cloud Console | https://console.cloud.google.com                                      |

---

## Laptop and cloud lifecycle

Runbook for this checkout: get the laptop and Google Cloud ready, then shut them down. The cloud project is `project-7dd55253-1ffb-44d9-8de`. The cluster name is `dwk-cluster` in `europe-north1-b` (4 × `e2-small`, 32 GB `pd-balanced` boot disks). Images live in Artifact Registry at `europe-north1-docker.pkg.dev/project-7dd55253-1ffb-44d9-8de/dwk`. GitHub Actions deploys with workload identity; that binding stays when the cluster is deleted.

### Open the laptop

```bash
docker info
kubectl version --client
gcloud version

# Local cluster from an earlier session
k3d cluster list
k3d cluster start          # if k3s-default exists and is stopped
kubectl config use-context k3d-k3s-default
kubectl cluster-info
```

A new local cluster is `k3d cluster create -a 2` (context `k3d-k3s-default`). See [k3d: Local cluster](#k3d-local-cluster).

### Sign in to gcloud

`gcloud auth login` is your user. It is separate from Application Default Credentials, which client libraries use.

```bash
gcloud auth login
gcloud auth list                 # starred row is the active account
gcloud config set project project-7dd55253-1ffb-44d9-8de
gcloud config set compute/zone europe-north1-b
gcloud config set compute/region europe-north1
gcloud config list

# Docker push/pull against Artifact Registry
gcloud auth configure-docker europe-north1-docker.pkg.dev --quiet

# Only if a local tool needs ADC (kubectl with the GKE plugin uses `gcloud auth login`)
gcloud auth application-default login
```

Sign out on a shared machine. This removes stored user credentials; it does not delete cloud resources.

```bash
gcloud auth list
gcloud auth revoke joonarafael@gmail.com   # one account
gcloud auth revoke --all                   # every user credential on this machine
gcloud auth application-default revoke     # ADC, if you created them
```

### Bring the cloud cluster up

Skip this when `gcloud container clusters list` already shows `dwk-cluster` in `RUNNING`.

```bash
gcloud container clusters create dwk-cluster \
  --zone=europe-north1-b \
  --num-nodes=4 \
  --machine-type=e2-small \
  --disk-type=pd-balanced \
  --disk-size=32

gcloud container clusters update dwk-cluster \
  --location=europe-north1-b \
  --gateway-api=standard

gcloud container clusters get-credentials dwk-cluster --zone=europe-north1-b
kubectl config current-context
kubectl get nodes
```

Leaving `--cluster-version` unset takes the current regular-channel default.

Workloads are gone after a delete. Postgres and the todo image disk use `standard-rwo` with reclaim policy `Delete`, so that data is gone too. Gateway addresses will be new. From the repository root:

```bash
# Chapter exercises (log-output, ping-pong) into namespace exercises
kubectl apply -f manifests/namespace.yaml
kubectl apply -f log_output/manifests/ -f ping_pong/manifests/

# Course project (todo app, API, Postgres, Wikipedia cron, gateway)
kubectl apply -k .
```

Each manifest file has the same apply order in its header if a one-shot directory apply complains about ordering. Re-run the apply once the Gateway API CRDs are installed.

A push that touches `the_project/**` or `todo_backend/**` also deploys the project through `.github/workflows/main.yaml`. That workflow fails until `dwk-cluster` exists again. Published images stay in Artifact Registry across deletes.

Switch kubectl between laptop and cloud explicitly:

```bash
kubectl config get-contexts
kubectl config use-context k3d-k3s-default
kubectl config use-context gke_project-7dd55253-1ffb-44d9-8de_europe-north1-b_dwk-cluster
```

### Close the laptop

Stop the local cluster so it releases CPU and RAM. `k3d cluster start` brings the same cluster back, including workloads.

```bash
kubectl config use-context k3d-k3s-default
k3d cluster stop
```

Then pick one cloud option below. GKE has no pause. The zonal cluster management fee is covered by the free tier (one zonal standard cluster per billing account). Credits pay for nodes, disks, public IPv4 addresses, and load balancers.

Figures below are list prices around December 2026, converted roughly to euros. Check the remaining balance in the Cloud console before a long break. Confirm the billing account will not charge a card after the credits reach zero.

| What you leave up                    | About                                   | €270 lasts                 |
| ------------------------------------ | --------------------------------------- | -------------------------- |
| As created: 4 nodes and 2 gateways   | €3.50–4 / day, ~€110 / month            | about 2–2.5 months of 24/7 |
| Nodes scaled to 0, gateways still up | ~€1 / day (two global forwarding rules) | many months                |
| Cluster deleted                      | cents for images in Artifact Registry   | the rest of the course     |

#### Same day — leave the cluster

Fine for a few hours. Four `e2-small` nodes plus the `exercises` and `project` global HTTP gateways are the spend. Public sites:

- exercises gateway (was `34.49.216.61` before the 2026-12-06 delete)
- project gateway (was `8.233.86.136`)

Those addresses change after a delete and recreate. Read them with `kubectl get gateway -A`.

#### Back tomorrow — scale to zero

Keeps the same gateway addresses, Postgres data, and todo image disk. Virtual machines, boot disks, and node public IPs stop billing. The two load balancers stay at about €1 / day. The control plane stays up and is covered by the free tier.

```bash
# Park
gcloud container clusters resize dwk-cluster \
  --node-pool=default-pool \
  --num-nodes=0 \
  --zone=europe-north1-b \
  --quiet

# Next session
gcloud container clusters resize dwk-cluster \
  --node-pool=default-pool \
  --num-nodes=4 \
  --zone=europe-north1-b \
  --quiet

gcloud container clusters get-credentials dwk-cluster --zone=europe-north1-b
kubectl get nodes
kubectl get pods -A
```

#### Away for a week — delete the cluster

Course's own advice. Deleting removes nodes, boot disks, gateways, and PVCs. Workload identity, the Artifact Registry repository, and the GitHub secrets stay.

```bash
gcloud container clusters delete dwk-cluster --zone=europe-north1-b
```

The API returns while the delete is still running. Watch it, then check for leftovers. Orphaned forwarding rules and disks keep billing after the cluster is gone.

```bash
gcloud container operations list --zone=europe-north1-b
gcloud container clusters list

gcloud compute forwarding-rules list
gcloud compute addresses list
gcloud compute disks list
```

An address with status `RESERVED` and no user is billing. A `pd-balanced` disk in `READY` that no longer belongs to a node or PVC is billing. Delete those leftovers in the console, or with `gcloud compute addresses delete` and `gcloud compute disks delete` once you have confirmed they are not in use.

Next session starts at [Bring the cloud cluster up](#bring-the-cloud-cluster-up).

### Security while the cluster is up

- Both apps are on the public internet. The HTTPRoutes do not pin a hostname. Postgres Services are ClusterIP only.
- The Kubernetes API has a public address and authorized networks are unset. Calls still need the Google identity from `gcloud auth login`.
- The default VPC allows SSH (22) and RDP (3389) from `0.0.0.0/0`, and each node has a public IP.
- `github-actions-sa` has `roles/container.admin`. Anyone who can run a workflow in the GitHub repo can administer the cluster.

For a multi-day break, delete the cluster. Scale to zero when you want the same URLs and database the next day.

---

## Exercise 3.9 — DBaaS vs DIY

### Pros and cons

**DIY: Postgres in the cluster**

- One set of manifests for k3d and GKE. No second product to create, stop, or delete.
- At this size the database is noise next to the four nodes. The 100Mi disk is cents per month.
- The Service is cluster-internal. There is no public Postgres address.
- You choose the exact image and the moment it restarts.
- You can exec into the pod and inspect the data directory.
- Security patches, minor updates, and major upgrades are manual.
- One replica and one ReadWriteOnce disk. A node loss waits on the disk attaching elsewhere.
- Backups do not exist until they are built. Deleting the cluster deletes the data.
- The pod has no resource requests, so it competes with the app on an `e2-small`.
- A full disk, a bad upgrade, or a corrupt volume is repaired by hand.

**DBaaS: Cloud SQL**

- Operating-system and PostgreSQL security patches are applied on a window you set.
- Automated daily backups and optional point-in-time recovery, with restore from the console.
- Disk autoresize, monitoring, and high availability without a second StatefulSet.
- The database survives deletion of `dwk-cluster`. The PVC does not.
- About €8 / month for the smallest shared-core instance, plus a few euros for disk, before high availability.
- Shared-core tiers have no Cloud SQL SLA. High availability is about twice the instance price, and it is still a separate system to shut down.
- Private networking is extra setup. A public IP is a new place to lock down, and an idle public address has its own hourly charge.
- The app on GKE and the laptop cluster no longer share `POSTGRES_HOST=todo-db`. Local development needs its own Postgres.
- Major upgrades, database users, and network exposure stay your job.

---

## Exercise 3.12 — logs for a new todo

`dwk-cluster` already sends workload stdout to Cloud Logging. Application logs for the project are in Kubernetes Engine, on the `todo-backend` deployment, under the Logs tab (Workload logs).

The picture is that view after creating `Exercise 3.12: new todo at 2026-12-12T10:11:03Z`. The backend line is `POST /todos accepted: ...`.

![todo-backend log when a new todo is created](images/exercise-3.12-new-todo-logs.png)

---

## Exercise 4.3 - Prometheus

The following query shows the number of pods created by StatefulSets in `prometheus` namespace:

```promql
sum(kube_pod_info{namespace="prometheus", created_by_kind="StatefulSet"})
```

---

## Exercise 4.7 — Baby steps to GitOps

Log-output is deployed by ArgoCD from `log_output/` on `master`. A push that touches the app starts build & deploy to GHCR.
ArgoCD then pulls the new desired state.

The image lives on GHCR so the local k3d cluster can pull it. Artifact Registry stays private, and GKE is not required/used for this exercise.

```bash
# Tools used on this machine
kustomize version    # v5.8.3 in ~/.local/bin
argocd version --client

# ArgoCD on the local cluster
kubectl create namespace argocd
kubectl apply -n argocd --server-side --force-conflicts -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml
kubectl patch svc argocd-server -n argocd -p '{"spec": {"type": "LoadBalancer"}}'
kubectl apply -n argocd -f log_output/application.yaml

# UI. k3d already binds host ports 80/443 for Traefik, so the
# ArgoCD LoadBalancer stays Pending. Port-forward instead.
kubectl port-forward svc/argocd-server -n argocd 8080:443
# admin password:
kubectl get -n argocd secret argocd-initial-admin-secret -o jsonpath='{.data.password}' | base64 -d; echo

# Local image, until GHCR has a public tag
docker build -f log_output/Dockerfile -t ghcr.io/joonarafael/log-output:2.1 .
k3d image import ghcr.io/joonarafael/log-output:2.1 -c k3s-default
kubectl apply -k log_output
```

---

## Local environment (this machine)

| Tool             | Version (when documented) |
| ---------------- | ------------------------- |
| k3d              | v5.9.0                    |
| kubectl client   | v1.37.2                   |
| k3s (in cluster) | v1.35.5+k3s1              |
| kustomize        | v5.8.3                    |
| Argo CD CLI      | v3.6.7                    |

**Cluster `k3s-default`** was running with Traefik, CoreDNS, and a `hashgenerator-dep` deployment.
