# Sistema Contable — Plan de Cuentas + Libro Diario

Aplicación web sobre **MySQL/MariaDB (XAMPP)**, con backend Node.js/Express y frontend React/Vite.

## Estructura

```
Ec. Empresarial/
├─ SistemaContable.sql   ← script único de la base (ejecutar primero)
├─ backend/              ← API REST (Express + mysql2)
└─ frontend/             ← interfaz (React + Vite)
```

## Puesta en marcha

### 1. Base de datos
1. Abrí el **panel de control de XAMPP** y arrancá **MySQL**.
2. Ejecutá `SistemaContable.sql` completo, desde **phpMyAdmin** (pestaña SQL) o
   desde **MySQL Workbench** (conexión a `localhost:3306`, usuario `root`).
   > El script empieza con `DROP DATABASE IF EXISTS PlanDeCuentas;`, así que se
   > puede re-ejecutar cuando quieras para volver al estado de demo.

### 2. Backend
```powershell
cd backend
# Revisar .env (usuario root y su contraseña)
npm run dev          # http://localhost:3000
```

### 3. Frontend
```powershell
cd frontend
npm run dev          # http://localhost:5173
```

El frontend reenvía `/api` al backend mediante el proxy de Vite.

## Configuración (`backend/.env`)

| Variable      | Descripción                                  |
|---------------|----------------------------------------------|
| `DB_HOST`     | `localhost`                                  |
| `DB_PORT`     | `3306`                                        |
| `DB_USER`     | `root`                                        |
| `DB_PASSWORD` | Contraseña de root (en XAMPP suele ser vacía)|
| `DB_DATABASE` | `PlanDeCuentas`                              |
| `PORT`        | Puerto de la API (`3000`)                    |

## Endpoints de la API

| Método | Ruta                                   | Función de la base           |
|--------|----------------------------------------|------------------------------|
| GET    | `/api/cuentas`                         | SP_ConsultarCuentas          |
| POST   | `/api/cuentas`                         | SP_AltaCuenta                |
| PUT    | `/api/cuentas/:codigo`                 | SP_ModificarCuenta           |
| DELETE | `/api/cuentas/:codigo`                 | SP_BajaCuenta                |
| GET    | `/api/ejercicios`                      | tabla Ejercicio              |
| POST   | `/api/ejercicios`                      | SP_AbrirEjercicio            |
| PUT    | `/api/ejercicios/:id/cerrar`           | SP_CerrarEjercicio           |
| GET    | `/api/asientos?idEjercicio=`           | vw_AsientosCabecera          |
| GET    | `/api/asientos/:idEjercicio/:numero`   | SP_ConsultarLibroDiario      |
| POST   | `/api/asientos`                        | SP_RegistrarAsiento          |
| POST   | `/api/asientos/:idEj/:numero/error`    | SP_MarcarError               |
| GET    | `/api/saldos`                          | vw_SaldosPorCuenta           |

## Requisitos
- **MySQL/MariaDB 10.2+** (probado en MariaDB 10.4.32 de XAMPP).
- **Node.js 18+** (probado en Node 22).
