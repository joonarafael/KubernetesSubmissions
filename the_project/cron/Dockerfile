# Hourly Wikipedia todo generator. Image is published in Artifact Registry.
# Build and push from the repository root:
#   docker build -f the_project/cron/Dockerfile -t wikipedia-todo:2.9 .
#   docker tag wikipedia-todo:2.9 europe-north1-docker.pkg.dev/project-7dd55253-1ffb-44d9-8de/dwk/wikipedia-todo:2.9
#   docker push europe-north1-docker.pkg.dev/project-7dd55253-1ffb-44d9-8de/dwk/wikipedia-todo:2.9
FROM curlimages/curl:8.23.0

USER root
COPY the_project/cron/generate-todo.sh /scripts/generate-todo.sh
RUN chmod 0555 /scripts/generate-todo.sh
USER curl_user

ENTRYPOINT ["/bin/sh", "/scripts/generate-todo.sh"]
