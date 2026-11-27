# Backend de Inventario (Express + PostgreSQL + Prisma ORM + RBAC)

Backend para la gestión de inventario, desarrollado con **Express**, **TypeScript**, **PostgreSQL** (Docker o Supabase) mediante **Prisma ORM** y control de acceso basado en roles (**RBAC**) con validación **Zod**.

---

## 🛠️ Comandos de Docker con Makefile

Dentro de `inventory/backend/` tienes un **Makefile** listo para controlar tu contenedor y base de datos con comandos simples:

```bash
cd inventory/backend
```

| Comando | Descripción |
|---|---|
| `make up` | Inicia el contenedor de PostgreSQL en segundo plano (`docker-compose up -d`). |
| `make down` | Detiene el contenedor de PostgreSQL (`docker-compose down`). |
| `make restart` | Reinicia el contenedor. |
| `make recreate` | Elimina el contenedor y su volumen persistente, y lo vuelve a crear desde cero. |
| `make setup` | Levanta el contenedor, sincroniza las tablas (`db:push`) y carga los datos de prueba (`db:seed`). |
| `make reset-db` | Recrea el contenedor desde cero, vuelve a crear las tablas y carga los datos semilla. |
| `make status` | Muestra el estado del contenedor (`docker-compose ps`). |
| `make logs` | Muestra los logs en vivo de PostgreSQL (`docker-compose logs -f`). |
| `make db-push` | Sincroniza el esquema de Prisma con la base de datos PostgreSQL. |
| `make db-seed` | Inserta los usuarios (`admin`/`usuario`) y los insumos del taller. |
| `make studio` | Abre Prisma Studio en tu navegador (`http://localhost:5555`). |
| `make dev` | Inicia el servidor backend en modo desarrollo. |
| `make test` | Ejecuta la suite de pruebas automáticas. |

---

## 🗄️ Modelos en Prisma (`prisma/schema.prisma`)

1. **`User` (`users`):**
   - `id` (UUID), `name`, `email` (único), `passwordHash`, `role` (`"admin"` | `"user"`), timestamps.
2. **`Item` (`items`):**
   - `id` (UUID), `name`, `category`, `quantity` (Float), `unit`, `minThreshold`, `maxThreshold`, `createdAt`, `updatedAt`, relación a movimientos.
3. **`StockMovement` (`stock_movements`):**
   - `id` (UUID), `itemId` (relación a `Item`), `type` (`"in"` | `"out"` | `"set"`), `amount`, `previousQuantity`, `newQuantity`, `reason`, timestamps.

---

## 📍 Configuración en `.env`

```ini
PORT=4000
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173

# Docker local (puerto 5432):
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/inventario_db?schema=public

# Si usas Supabase (puerto 6543):
# DATABASE_URL=postgresql://postgres.xxxxxxxx:[TU-CONTRASEÑA]@aws-0-us-east-1.pooler.supabase.com:6543/postgres

JWT_SECRET=super-secreto-inventario-jwt-2026
```

---

## 🔐 Matriz de Permisos RBAC

| Acción | Endpoint | `admin` | `user` |
|---|---|:---:|:---:|
| **Consultar inventario** | `GET /api/items` y `GET /api/items/:id` | ✅ Permitido | ✅ Permitido |
| **Registrar compras / retiros** | `POST /api/items/:id/adjust` | ✅ Permitido | ✅ Permitido |
| **Crear nuevos insumos** | `POST /api/items` | ✅ Permitido | ❌ Denegado (403) |
| **Editar insumos y umbrales** | `PUT /api/items/:id` | ✅ Permitido | ❌ Denegado (403) |
| **Eliminar insumos** | `DELETE /api/items/:id` | ✅ Permitido | ❌ Denegado (403) |
| **Listar usuarios** | `GET /api/auth/users` | ✅ Permitido | ❌ Denegado (403) |
