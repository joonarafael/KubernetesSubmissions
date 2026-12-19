# Hourly Wikipedia todo generator.
# Build from the repository root:
#   docker build -f the_project/cron/Dockerfile -t ghcr.io/joonarafael/wikipedia-todo:4.8 .
#   k3d image import ghcr.io/joonarafael/wikipedia-todo:4.8 -c k3s-default
FROM curlimages/curl:8.23.0

USER root
COPY the_project/cron/generate-todo.sh /scripts/generate-todo.sh
RUN chmod 0555 /scripts/generate-todo.sh
USER curl_user

ENTRYPOINT ["/bin/sh", "/scripts/generate-todo.sh"]
