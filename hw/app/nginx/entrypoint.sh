#!/bin/sh
set -eu

: "${AI_API_KEY:?AI_API_KEY is required}"
case "$AI_API_KEY" in
    *[!A-Za-z0-9._~+/=-]*) echo 'Invalid bearer token' >&2; exit 1 ;;
esac

mkdir -p /var/log/hw
# Literal map keys ignore case. Use a case-sensitive regex with a quoted token.
(
    umask 077
    cat > /etc/nginx/hw_key.conf <<KEY
map \$http_authorization \$hw_auth_ok {
    default 0;
    "~^Bearer \Q${AI_API_KEY}\E\$" 1;
}
KEY
)
unset AI_API_KEY
cp /etc/nginx/nginx.conf.template /etc/nginx/nginx.conf
exec "$@"
