# 🛡️ Módulo 28: Detección de Dispositivos No Autorizados (Rogue Detector)

- **Severidad:** Medio
- **Control Normativo:** ISO/IEC 27001:2022 · Asset Management — **Control A.5.9** (*Inventory of information and other associated assets*)
- **Orquestación:** Integración nativa con **n8n** + **Nmap** + Clasificación de Riesgo con IA (`POST http://localhost:3000/api/v1/scans/ingest`)
- **Base de Datos:** PostgreSQL (`rogue_detector`) con **Prisma ORM** + Trigger de Inmutabilidad Estricta + Cadena Hash **SHA-256**

---

## 📁 Arquitectura del Proyecto (Capas F · L · D)

```text
rogue_detector/
├── database/
│   └── init.sql                     # DDL SQL nativo + Trigger de inmutabilidad audit_log
├── backend/                         # Capa L + D (Node.js + Express + TypeScript + Prisma)
│   ├── .env                         # DATABASE_URL preconfigurado hacia rogue_detector
│   ├── prisma/
│   │   ├── schema.prisma            # Modelos: Device, Scan, Alert, AuditLog
│   │   └── setup-triggers.ts        # Instala trigger PostgreSQL anti-mutación en audit_log
│   └── src/
│       ├── index.ts                 # Servidor en puerto 3000 + conexión BD
│       ├── app.ts                   # Middlewares de seguridad (Helmet, CORS, RateLimit)
│       ├── config/                  # Validación Zod de entorno y cliente Prisma
│       ├── schemas/validation.ts    # Validación y normalización de MAC/Riesgo/Tipo
│       ├── services/
│       │   ├── diff.service.ts      # Diff Engine transaccional para telemetría n8n
│       │   ├── audit.service.ts     # Bitácora encadenada con SHA-256 y verificador
│       │   └── sse.service.ts       # Stream Server-Sent Events para UI en tiempo real
│       ├── controllers/             # Controladores REST (scans, devices, alerts, audit)
│       └── routes/v1/               # Rutas versionadas /api/v1/*
└── frontend/                        # Capa F (React 18 + TypeScript + Vite + Tailwind CSS)
    └── src/
        ├── components/
        │   ├── Header.tsx           # Estado del stream SSE + indicador del webhook n8n
        │   ├── KpiCards.tsx         # KPIs de cumplimiento ISO 27001 A.5.9
        │   ├── DeviceTable.tsx      # Gestión de activos (Autorizar / Bloquear / Revisión)
        │   ├── AlertsFeed.tsx       # Feed de alertas activas en tiempo real
        │   └── AuditLogViewer.tsx   # Bitácora inmutable y verificador criptográfico SHA-256
        └── services/api.ts          # Cliente REST + suscripción SSE
```

---

## 🚀 Puesta en Marcha Rápida

### 1. Instalar dependencias (Root, Backend y Frontend)
```bash
npm run install:all
```

### 2. Sincronizar esquema en PostgreSQL (`rogue_detector`) e instalar Trigger A.5.9
```bash
npm run db:setup
```

### 3. Limpiar todas las tablas de la base de datos (`TRUNCATE ... CASCADE`)
```bash
npm --prefix backend run db:clean
```

### 4. Iniciar Backend (`:3000`) y Frontend (`:5173`) simultáneamente
```bash
npm run dev
```

- **Consola SOC (Frontend):** http://localhost:5173
- **API Backend & Webhook n8n:** http://localhost:3000/api/v1/scans/ingest
- **Healthcheck:** http://localhost:3000/api/v1/health

---

## 🔌 Endpoints REST API (`/api/v1`)

| Método | Ruta | Descripción |
|---|---|---|
| `POST` | `/api/v1/scans/ingest` | Recibe el payload JSON de **n8n**, ejecuta el **Diff Engine**, crea alertas y audita |
| `GET` | `/api/v1/devices` | Inventario vivo con filtros `?status=`, `?risk_level=`, `?type=`, `?search=` |
| `PATCH` | `/api/v1/devices/:id/status` | Cambia el estado (`autorizado`, `desconocido`, `rogue`) y audita el cambio |
| `GET` | `/api/v1/alerts` | Feed de alertas activas (`?include_resolved=true` opcional) |
| `PATCH` | `/api/v1/alerts/:id/resolve` | Reconoce/resuelve una alerta activa dejándola trazada en `audit_log` |
| `GET` | `/api/v1/audit-log` | Historial inmutable para cumplimiento ISO 27001 A.5.9 |
| `GET` | `/api/v1/audit-log/verify` | Verifica criptográficamente toda la cadena de hashes SHA-256 |
| `GET` | `/api/v1/dashboard/stats` | Métricas KPI consolidadas del inventario y cumplimiento A.5.9 |
| `GET` | `/api/v1/events/stream` | Canal SSE de notificaciones en tiempo real hacia el Frontend |

---

## 🧪 Prueba Rápida de Integración n8n (`curl` / PowerShell)

```powershell
Invoke-RestMethod -Method Post -Uri "http://localhost:3000/api/v1/scans/ingest" -ContentType "application/json" -Body '{
  "subnet": "192.168.1.0/24",
  "data": {
    "scanned_count": 5,
    "devices": [
      {
        "ip": "192.168.1.50",
        "mac": "AA:BB:CC:DD:EE:FF",
        "vendor": "TP-Link",
        "hostname": "Dispositivo-Desconocido",
        "type": "IoT",
        "risk_level": "Alto",
        "scanned_at": "2026-11-04T10:00:00.000Z"
      }
    ]
  }
}'
```
