# Ubuntu deployment

This deployment is isolated under `xtouchvibe/` and does not alter the existing iPhone Manager process, database, port 8000, or PM2 configuration.

## Requirements

- Ubuntu 22.04/24.04
- Docker Engine and Docker Compose plugin
- A domain with DNS pointing to the server
- TLS termination at Nginx or an existing reverse proxy

## Configure

```bash
cd xtouchvibe
cp .env.example .env
```

Set strong unique values for `DATABASE_PASSWORD`, `JWT_SECRET`, and `ADMIN_API_TOKEN`. Do not commit `.env`.

## Start

```bash
docker compose -f deploy/docker-compose.yml --env-file .env up -d --build
docker compose -f deploy/docker-compose.yml --env-file .env exec api npm run migrate
curl http://127.0.0.1:8180/api/v1/health
```

The API container is published only on `127.0.0.1:8180`. Configure the existing TLS proxy to forward `api.xtouchvibe.example` to that address. Do not expose the API container or PostgreSQL directly to the public Internet.

## Operations

```bash
docker compose -f deploy/docker-compose.yml --env-file .env logs -f api
docker compose -f deploy/docker-compose.yml --env-file .env ps
docker compose -f deploy/docker-compose.yml --env-file .env down
```

Back up PostgreSQL before applying future migrations. Store backups and secrets outside Git.
