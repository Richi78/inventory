# ==============================================================================
# Makefile para el Backend y Base de Datos (Celiciosa)
# ==============================================================================

.PHONY: help up down restart recreate status logs setup reset-db db-push db-seed db-force-reset studio dev test

help:
	@echo "Comandos disponibles:"
	@echo "  make up         - Inicia el contenedor de PostgreSQL en segundo plano"
	@echo "  make down       - Detiene el contenedor de PostgreSQL"
	@echo "  make restart    - Reinicia el contenedor de PostgreSQL"
	@echo "  make recreate   - Elimina y vuelve a crear el contenedor desde cero (borra volumenes)"
	@echo "  make status     - Muestra el estado del contenedor de Docker"
	@echo "  make logs       - Sigue los logs del contenedor de PostgreSQL en vivo"
	@echo "  make setup      - Levanta Docker, sincroniza tablas y carga datos iniciales (seed)"
	@echo "  make reset-db   - Recrea Docker desde cero, sincroniza tablas y carga datos iniciales"
	@echo "  make db-push        - Sincroniza el esquema de Prisma con PostgreSQL"
	@echo "  make db-seed        - Carga los usuarios (admin/usuario) e insumos de prueba"
	@echo "  make db-force-reset - Borra todas las tablas de la BD actual (ej. Supabase), aplica el esquema y ejecuta seed"
	@echo "  make studio     - Abre Prisma Studio en el navegador"
	@echo "  make dev        - Inicia el servidor backend en modo desarrollo"
	@echo "  make test       - Ejecuta los tests del backend"

up:
	docker-compose up -d

down:
	docker-compose down

restart:
	docker-compose restart

recreate:
	docker-compose down -v
	docker-compose up -d --force-recreate

status:
	docker-compose ps

logs:
	docker-compose logs -f

db-push:
	pnpm db:push

db-seed:
	pnpm db:seed

# Reinicia por completo la BD actual (ideal para Supabase/BD remota, BORRA TODOS LOS DATOS)
db-force-reset:
	pnpm exec prisma db push --force-reset
	pnpm db:seed
	@echo "Base de datos reiniciada (--force-reset) y poblada con exito."

setup: up
	@echo "Esperando a que PostgreSQL este listo..."
	pnpm db:push
	pnpm db:seed
	@echo "Setup completado con exito."

reset-db: recreate
	@echo "Esperando a que PostgreSQL este listo..."
	pnpm db:push
	pnpm db:seed
	@echo "Base de datos reiniciada y poblada con exito."

studio:
	pnpm db:studio

dev:
	pnpm dev

test:
	pnpm test
