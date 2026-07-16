# Soluciones 6G - PRD

## Vision
Aplicación móvil para Soluciones 6G que gestiona el ciclo completo de servicios de infraestructura y mantenimiento: solicitudes de cliente → asignación de OT → ejecución técnica con evidencias → cierre con aprobación cliente → consolidación financiera (ventas, gastos, flujo de caja, facturación).

## Two Environments (Roles)
- **Operativo (Técnico + Cliente)**: solicitar servicios, ejecutar OTs, registrar actividades con fotos, agregar recursos, cerrar con firma cliente.
- **Administrativo (Admin)**: consolidado de KPIs, gestión de OTs, ventas, gastos, facturación, envío de reportes diarios por email.

## Core Features
1. **Auth JWT + Roles**: admin/tecnico/cliente. Seed automático con 3 usuarios demo.
2. **Solicitudes**: cliente registra necesidad de servicio (infra/mantenimiento).
3. **Órdenes de Trabajo**: admin crea/asigna. Flujo: `asignada → en_ejecucion → cerrada/aprobada`.
4. **Ejecución técnica**: iniciar, registrar actividades (descripción + horas + fotos base64), agregar recursos (material/repuesto/tercerizado con costos).
5. **Cierre**: notas finales + firma cliente + aprobación.
6. **Finanzas admin**: crear ventas, gastos, facturas. Gastos se auto-crean al agregar recursos y al cerrar OT (mano de obra).
7. **Dashboard**: KPIs por periodo (hoy/mes/año) - ventas, gastos, flujo, facturación, OTs.
8. **Reportes email**: SendGrid HTML diario a email personal (fallback modo preview si no hay API key).

## Stack
- Frontend: Expo Router 6 (React Native 0.81), expo-image-picker, base64 images
- Backend: FastAPI + Motor (MongoDB), JWT (PyJWT), bcrypt, SendGrid
- Moneda: COP (peso colombiano)

## Test Credentials
Ver `/app/memory/test_credentials.md`
