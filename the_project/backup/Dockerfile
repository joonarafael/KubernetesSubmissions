# Daily pg_dump of the todo database, uploaded to Cloud Storage.
# Build from the repository root:
#   docker build -f the_project/backup/Dockerfile -t ghcr.io/joonarafael/todo-backup:4.8 .
#   k3d image import ghcr.io/joonarafael/todo-backup:4.8 -c k3s-default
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
