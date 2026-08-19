# ─────────────────────────────────────────────────────────────────────────────
#  Imagen para probar fichaje en un ordenador, sin instalar Node ni PostgreSQL.
#
#  No se usa en Railway (allí se construye con Nixpacks): es solo para levantar
#  el sistema entero con `docker compose up`.
# ─────────────────────────────────────────────────────────────────────────────
FROM node:22-slim

# Prisma necesita openssl para conectarse a la base de datos.
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Primero solo los manifiestos y el esquema: así Docker reutiliza la capa de
# dependencias mientras no cambien, y reconstruir es cuestión de segundos.
# El esquema hace falta porque al instalar se genera el cliente de Prisma.
COPY package.json package-lock.json ./
COPY server/package.json ./server/package.json
COPY web/package.json ./web/package.json
COPY server/prisma ./server/prisma
RUN npm ci

COPY . .
RUN npm run build

EXPOSE 3000
CMD ["npm", "run", "start:local"]
