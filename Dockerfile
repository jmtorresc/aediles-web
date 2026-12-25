# syntax=docker/dockerfile:1.7
#
# Aplicación web de Aediles: compilación con Node y servicio estático con nginx sin root.
# La misma imagen vale para cualquier entorno: la configuración llega por variables de entorno
# al arrancar (AEDILES_API_URL, AEDILES_CLIENT_ID, AEDILES_WS_URL).

ARG NODE_VERSION=26
ARG NGINX_VERSION=1.31

FROM node:${NODE_VERSION}-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund --ignore-scripts
COPY . .
RUN npm run build

FROM nginx:${NGINX_VERSION}-alpine AS prod

# Parches de seguridad de Alpine que la imagen base aún no trae
RUN apk upgrade --no-cache

# nginx sin privilegios: escucha en 8080 y escribe solo en /tmp y en la configuración generada
RUN set -eux; \
    rm -f /etc/nginx/conf.d/default.conf; \
    sed -i 's#^pid .*#pid /tmp/nginx.pid;#; s#^user .*##' /etc/nginx/nginx.conf; \
    sed -i 's#http {#http {\n    server_tokens off;\n    client_body_temp_path /tmp/client_body;\n    proxy_temp_path /tmp/proxy;\n    fastcgi_temp_path /tmp/fastcgi;\n    uwsgi_temp_path /tmp/uwsgi;\n    scgi_temp_path /tmp/scgi;#' /etc/nginx/nginx.conf; \
    chown -R nginx:nginx /etc/nginx/conf.d /var/cache/nginx

COPY --chown=root:root docker/default.conf.template /etc/nginx/templates/default.conf.template
COPY --chown=root:root docker/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build --chown=root:root /app/dist /usr/share/nginx/html

ENV AEDILES_API_URL=http://localhost:8000 \
    AEDILES_WS_URL=ws://localhost:8080 \
    AEDILES_CLIENT_ID=01a24600-0000-7000-8000-00000000a001 \
    NGINX_ENVSUBST_FILTER=^AEDILES_

USER nginx
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
