#!/bin/sh
# Asks Wikipedia for one random article, then stores "Read <URL>" through the todo backend.
# Special:Random answers with a redirect; the article URL is the Location target.
# The backend accepts todos of at most 140 characters, so a very long title is skipped.
set -eu

RANDOM_PAGE_URL='https://en.wikipedia.org/wiki/Special:Random'
USER_AGENT='KubernetesSubmissions-todo-cron/1.0 (DevOps with Kubernetes course exercise)'

TODO_PREFIX='Read '
TODO_MAX_LENGTH=140

MAX_ATTEMPTS=8
CURL_MAX_TIME=20

if [ -z "${TODO_BACKEND_URL:-}" ]; then
  echo 'TODO_BACKEND_URL is not configured' >&2
  exit 1
fi

attempt=0
while [ "$attempt" -lt "$MAX_ATTEMPTS" ]; do
  attempt=$((attempt + 1))

  if ! meta=$(curl -sS --max-time "$CURL_MAX_TIME" -o /dev/null -w '%{http_code} %{redirect_url}' \
    -A "$USER_AGENT" \
    --max-redirs 0 \
    "$RANDOM_PAGE_URL"); then
    echo "Failed to reach Wikipedia (attempt ${attempt})" >&2
    continue
  fi

  status=${meta%% *}
  location=${meta#* }

  case "$status" in
    301 | 302 | 303 | 307 | 308) ;;
    *)
      echo "Wikipedia responded with status ${status} (attempt ${attempt})" >&2
      continue
      ;;
  esac

  case "$location" in
    //*) location="https:${location}" ;;
  esac

  case "$location" in
    https://en.wikipedia.org/wiki/*) ;;
    *)
      echo "Unexpected Wikipedia location: ${location} (attempt ${attempt})" >&2
      continue
      ;;
  esac

  case "$location" in
    https://en.wikipedia.org/wiki/Special:Random | https://en.wikipedia.org/wiki/Special:Random[?]*)
      echo "Location is still Special:Random (attempt ${attempt})" >&2
      continue
      ;;
  esac

  todo="${TODO_PREFIX}${location}"

  if [ "${#todo}" -gt "$TODO_MAX_LENGTH" ]; then
    echo "Skipping article that does not fit in ${TODO_MAX_LENGTH} characters (attempt ${attempt})" >&2
    continue
  fi

  printf '%s' "$todo" | sed 's/\\/\\\\/g; s/"/\\"/g' > /tmp/todo-escaped.txt
  {
    printf '%s' '{"todo":"'
    cat /tmp/todo-escaped.txt
    printf '%s' '"}'
  } > /tmp/todo-request.json

  if ! code=$(curl -sS --max-time "$CURL_MAX_TIME" -o /tmp/todo-response.txt -w '%{http_code}' \
    -X POST \
    -H 'content-type: application/json' \
    -H 'accept: application/json' \
    --data-binary @/tmp/todo-request.json \
    --max-redirs 0 \
    "$TODO_BACKEND_URL"); then
    echo 'Failed to reach the todo backend' >&2
    exit 1
  fi

  if [ "$code" = '201' ]; then
    echo "Created todo: ${todo}"
    exit 0
  fi

  echo "Todo backend responded with status ${code}" >&2
  cat /tmp/todo-response.txt >&2 || true
  exit 1
done

echo 'Could not create a Wikipedia todo' >&2
exit 1
