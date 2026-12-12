# Daily pg_dump of the todo database, uploaded to Cloud Storage.
# Image is published in Artifact Registry. Build and push from the repository root:
#   docker build -f the_project/backup/Dockerfile -t todo-backup:1.0 .
#   docker tag todo-backup:1.0 europe-north1-docker.pkg.dev/project-7dd55253-1ffb-44d9-8de/dwk/todo-backup:1.0
#   docker push europe-north1-docker.pkg.dev/project-7dd55253-1ffb-44d9-8de/dwk/todo-backup:1.0
FROM postgres:18.6

USER root

RUN apt-get update \
    && apt-get install -y --no-install-recommends curl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY the_project/backup/backup.sh /scripts/backup.sh
RUN chmod 0555 /scripts/backup.sh

USER postgres

# The base image CMD is "postgres". Clear it so the server does not start.
ENTRYPOINT ["/bin/sh", "/scripts/backup.sh"]
CMD ["backup"]
