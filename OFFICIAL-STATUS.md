# PuntIA — control de versión oficial

Fecha de corte: 2026-12-01

## Fuente oficial verificada

La referencia de trabajo más reciente con evidencia de QA disponible es el paquete local **PuntIA 9.42.43 — QA-23**:
- Artefacto: `PuntIA-9.42.43-QA-23-ESCANEO-LIMPIO.zip`
- SHA-256: `a95e2662fd9362f7379ceacd4cd81132cb369e2b1e9c0d634af3f22a5fe3d55b`
- 300 entradas; CRC correcto.
- 179 archivos JavaScript/CJS/MJS comprobados con `node --check`: 0 errores.
- `scripts/audit-release.js`: PASS.
- Regresiones Panda Hamburguesero y guías visuales: PASS.
- Evidencia Yoshi: 30/30 fotografías con hashes SHA-256.
- Instalación de dependencias no terminó dentro del límite de ejecución; no se declara suite completa aprobada.
- Yoshi Golden Fixture permanece bloqueado por falta de patrón fuente completo.
- No hay validación física del Panda, proveedor OpenAI real ni despliegue productivo acreditados.

## Estado de esta rama

Esta rama se creó desde `main` como **rama aislada de consolidación**, no como release productivo. El contenido actual de `main` se identifica como PuntIA 3.1.0 y no es equivalente al paquete QA-23. Por tanto, esta rama NO se declara todavía espejo del paquete QA-23 ni versión lista para producción.

## Reglas de oficialidad

1. No mezclar contenido de Tejilume con PuntIA.
2. No promover ramas de experimento, auditoría o prototipos a producción sin revisión de contenido, dependencias y pruebas.
3. Conservar fixtures, fotografías, hashes, evidencias y reportes de QA; no eliminarlos por parecer duplicados.
4. Mantener `main` intacta hasta que la rama de consolidación tenga el código QA-23 completo, auditoría de diferencias y CI aprobada.
5. No borrar ramas históricas mientras no se haya comprobado que su contenido está integrado o respaldado por una referencia recuperable.
6. No declarar Android APK, OpenAI real, Docker, Railway ni producción aprobados sin ejecución verificable.

## Próximos bloqueos

- Importar el contenido exacto del paquete QA-23 a esta rama y verificar su SHA-256.
- Comparar cada módulo útil de las ramas históricas contra la fuente QA-23; rescatar solo cambios con pruebas y sin contaminación de producto.
- Separar o descartar los componentes identificados como Tejilume.
- Ejecutar instalación limpia, suite completa, build Android y preflight de despliegue.
- Abrir PR hacia `main` solo después de superar los controles anteriores.

Este documento registra el estado comprobado; no sustituye los artefactos de código ni constituye una aprobación de producción.
