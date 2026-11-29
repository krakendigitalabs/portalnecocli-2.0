# Checklist de Producción y Puesta a Punto — Portal Necoclí 2.0

> Generado a partir de la auditoría técnica del repositorio (`tsc --noEmit`, `vitest run`, `biome check`, `next build`, revisión de rutas, reglas y variables de entorno).

---

## P0 — Bloqueantes Críticos para Producción (Operación y Seguridad)

- [ ] **Configurar Rate Limiting (Upstash Redis):** Agregar `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN` en `.env.local` y en las variables de entorno de Vercel (actualmente el sistema registra `[RateLimit] Upstash Redis no configurado; límites de peticiones desactivados`).
- [ ] **Persistencia Real de Tiquetes Marítimos en Firestore:**
  - [ ] Guardar cada pre-reserva generada en `app/actions/maritime-booking.ts` dentro de Firestore (colección `maritime_tickets` o `reservations`).
  - [ ] Actualizar `app/(public)/reservas-maritimas/tiquete/[ticketId]/page.tsx` para consultar el tiquete desde Firestore por `ticketId` en lugar de reconstruirlo desde `searchParams`.
- [ ] **Seguridad y Ambientes antes del Despliegue:**
  - [ ] Desactivar `ENABLE_DASHBOARD_PREVIEWS` en producción (asegurar valor `false` o eliminar variable en Vercel).
  - [ ] Proteger o eliminar la ruta de diagnóstico `app/firebase-test/page.tsx` y el archivo temporal `test-booking.ts` en la raíz.
  - [ ] Verificar despliegue actualizado de `firestore.rules` en Firebase Console y validar colecciones de marketplace, reservas y escrow.
  - [ ] Validar en Wompi que las llaves de producción (`NEXT_PUBLIC_WOMPI_KEY`, `WOMPI_INTEGRITY_SECRET`, `WOMPI_EVENTS_SECRET`) reemplacen las de pruebas en el entorno `Production` de Vercel.
- [ ] **Observabilidad y Monitoreo (Regla Obligatoria):**
  - [ ] Instalar y configurar **Sentry** (`@sentry/nextjs`) para captura automática de excepciones en cliente, servidor y Server Actions.

---

## P1 — Calidad de Código, Linter y Reglas del Proyecto

- [ ] **Resolver Errores de Biome (`npm run lint`):**
  - [ ] Corregir los errores de linter y formato reportados por `npx @biomejs/biome check` (338 errores / 146 advertencias actuales: imports sin ordenar, `noArrayIndexKey`, `useButtonType`, `useParseIntRadix`, `useTemplate`, parámetros sin usar).
  - [ ] Asegurar que `npm run lint` termine con código de salida `0` para desbloquear el pipeline de CI.
- [ ] **Eliminar Tipado Débil (`Cero any`):**
  - [ ] Reemplazar `: any` y `as any` en capa de datos y acciones: `lib/dashboards/data.ts`, `lib/actions/ai.ts`, `lib/rides/ride-actions.ts`, `lib/rides/ride-operations.ts`, `lib/email/resend.ts`, `data/driverService.ts`, `data/reservationService.ts`.
  - [ ] Reemplazar `any` en API routes y acciones: `app/actions/bonus.ts`, `app/actions/drivers.ts`, `app/actions/newsletter.ts`, `app/actions/ticket-actions.ts`, `app/api/favorites/route.ts`.
  - [ ] Reemplazar `any` en componentes UI: `components/checkout/wompi-button.tsx`, `components/dashboards/*`, `components/driver/driver-register-form.tsx`, `components/marketplace/business-card.tsx`, `components/ui/swipe-button.tsx`, `app/driver/driver-dashboard-client.tsx`.
- [ ] **Optimización de Imágenes (`next/image`):**
  - [ ] Reemplazar etiquetas `<img />` nativas por `<Image />` de `next/image` en componentes UI:
    - `components/layout/main-header.tsx`
    - `components/layout/main-footer.tsx`
    - `components/layout/mobile-nav.tsx`
    - `components/marketplace/maritime-booking-widget.tsx` (línea 419)
    - `components/marketplace/packages-section.tsx`
    - `components/marketplace/external-tours-section.tsx`
    - `components/marketplace/featured-business-card.tsx`
    - `components/marketplace/logo-marquee.tsx`
    - `components/marketplace/photo-gallery.tsx`
    - `components/blog/calendario-cultural-gastronomico-necocli.tsx`
    - `app/tickets/[ticketId]/page.tsx`
- [ ] **Mantenimiento de Dependencias:**
  - [ ] Ejecutar `npx update-browserslist-db@latest` (Browserslist reporta base de datos con 7 meses de antigüedad).

---

## P2 — Pruebas End-to-End (E2E) y Validación Funcional

- [ ] **Pruebas E2E con Playwright (`playwright.config.ts`):**
  - [ ] Ejecutar y verificar `tests/e2e/booking.spec.ts` y `tests/e2e/login-routes.spec.ts`.
  - [ ] Ampliar cobertura E2E para el flujo completo de **Reservas Marítimas** (`Sol y Playa S.A.S` vs `El Caribe S.A.S`, selección de Día de Sol $210k / $270k, validación de pasajeros y generación de tiquete).
  - [ ] Cubrir flujo E2E de **Checkout / Ticket Escrow** con Wompi en modo sandbox.
- [ ] **Validación de Integraciones Externas en Vivo:**
  - [ ] Probar envío real de correos con `RESEND_API_KEY` (reservas marítimas, contacto y registro de conductores).
  - [ ] Probar webhooks de Google Sheets (`GOOGLE_SHEETS_WEBHOOK_SOLPLAYA` y `GOOGLE_SHEETS_WEBHOOK_CARIBE`).
  - [ ] Probar webhook de Wompi (`POST /api/webhooks/wompi`) con transacción de prueba real desde el dashboard de Wompi Sandbox.
  - [ ] Verificar lectura de métricas reales de GA4 (`GA4_PROPERTY_ID` + `GOOGLE_APPLICATION_CREDENTIALS_JSON`) en el panel SuperAdmin.
- [ ] **Internacionalización (i18n):**
  - [ ] Definir e implementar diccionario de traducciones (ej. `next-intl` o módulo de diccionarios tipado) si se requiere soporte multi-idioma en la interfaz pública.
