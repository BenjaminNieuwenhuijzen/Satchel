# Basisimage; overschrijf met --build-arg om een eigen registry of mirror te gebruiken.
ARG NODE_IMAGE=node:22-bookworm-slim

FROM ${NODE_IMAGE} AS base
ENV NEXT_TELEMETRY_DISABLED=1

# --- Afhankelijkheden -------------------------------------------------------
FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# --- Build ------------------------------------------------------------------
FROM base AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# --- Pandoc -----------------------------------------------------------------
# De officiële release in plaats van het Debian-pakket: alleen die kan binnen
# de sandbox (--sandbox) ook DOCX, ODT en EPUB schrijven.
FROM base AS pandoc
ARG TARGETARCH
ARG PANDOC_VERSION=3.9
ARG PANDOC_SHA256_AMD64=872a10c7ec29d5278831d855b11bd4ade0df4d5ec9a089a3197bc63a37eb4003
ARG PANDOC_SHA256_ARM64=e09b97d7313bd417a35bde6c747c458486ec84f696e1cfd0f8c527cd69c89433
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*
RUN set -eu; \
    case "${TARGETARCH}" in \
      amd64) sum="${PANDOC_SHA256_AMD64}" ;; \
      arm64) sum="${PANDOC_SHA256_ARM64}" ;; \
      *) echo "Geen pandoc-release voor ${TARGETARCH}" >&2; exit 1 ;; \
    esac; \
    curl -fsSL -o /tmp/pandoc.tar.gz \
      "https://github.com/jgm/pandoc/releases/download/${PANDOC_VERSION}/pandoc-${PANDOC_VERSION}-linux-${TARGETARCH}.tar.gz"; \
    echo "${sum}  /tmp/pandoc.tar.gz" | sha256sum -c -; \
    tar -xzf /tmp/pandoc.tar.gz -C /tmp; \
    install -m 0755 "/tmp/pandoc-${PANDOC_VERSION}/bin/pandoc" /usr/local/bin/pandoc

# --- Runtime ----------------------------------------------------------------
FROM base AS runner

# Conversieprogramma's plus lettertypen die qua maatvoering overeenkomen met
# de gangbare Office-lettertypen (Arial, Times New Roman, Calibri, Cambria).
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      libreoffice-writer libreoffice-calc libreoffice-impress libreoffice-draw \
      ffmpeg poppler-utils tini \
      fonts-liberation2 fonts-dejavu-core fonts-noto-core \
      fonts-crosextra-carlito fonts-crosextra-caladea \
 && rm -rf /var/lib/apt/lists/*
COPY --from=pandoc /usr/local/bin/pandoc /usr/local/bin/pandoc

WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    DATA_DIR=/data
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
RUN mkdir -p /data && chown node:node /data

USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"

# tini ruimt verweesde kindprocessen van conversieprogramma's op.
ENTRYPOINT ["tini", "--"]
CMD ["node", "server.js"]
