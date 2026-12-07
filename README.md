# Rift Tactics

Asistente comunitario de Wild Rift para consultar counters por carril, preparar un draft 5v5 y adaptar builds en 1v1 y 5v5.

## Desarrollo local

Usa Node.js 26 y ejecuta los comandos desde la carpeta que contiene `package.json`.

```bash
npm install
npm run dev
```

Abre [localhost:3000](http://localhost:3000). Antes de publicar, comprueba el linter y la compilación de producción.

```bash
npm run lint
npm run build
```

Puedes abrir la compilación localmente con `npm run start`.

## Actualizar campeones, estadísticas e ítems

Ejecuta en este orden los scripts de sincronización y enriquecimiento.

```bash
npx tsx scripts/sync-champions.ts
npx tsx scripts/enrich-data.ts
```

El primer script actualiza [champions.json](src/data/champions.json) con muestras de Tencent y conserva las anteriores si falla la consulta. El segundo completa etiquetas y counters por carril y valida el catálogo de ítems. Revisa el diff de los JSON y confirma la fecha en el pie de página antes de publicar.

- Edita [scripts/item-catalog.ts](scripts/item-catalog.ts) para actualizar los ítems generados, sus roles y los indicadores de core del catálogo original.
- Edita [src/data/items.json](src/data/items.json) para los datos base de los ítems originales que conserva el generador. Ejecuta `enrich-data.ts` después de cualquiera de los cambios.

## Publicar en GitHub y Vercel

1. Sube el proyecto a un repositorio de GitHub con `package-lock.json`, los scripts y los JSON de `src/data/` en el commit. Puedes usar `git push -u origin HEAD` tras configurar el remoto `origin`.
2. Importa ese repositorio en Vercel. Elige el preset **Next.js** y como **Root Directory** la carpeta que contiene `package.json`. Usa el comando de compilación predeterminado, `npm run build`. La versión de Node se toma de `package.json`. El proyecto funciona sin variables de entorno.
3. Para una actualización, ejecuta los scripts necesarios, revisa los cambios y pasa `npm run lint` y `npm run build`. Sube a GitHub tanto los cambios de origen como los JSON regenerados. Vercel crea una vista previa para otras ramas y publica en producción cuando los cambios llegan a la rama configurada para producción.

Vercel compila con los JSON versionados. La sincronización se ejecuta antes del commit, de modo que el despliegue usa el corte que revisaste. [Integración de Vercel con GitHub](https://vercel.com/docs/git)
