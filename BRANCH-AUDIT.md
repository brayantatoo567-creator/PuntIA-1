# Auditoría de ramas y activos — PuntIA

Fecha: 2026-12-02
Rama de consolidación: `release/puntia-9.42.43-qa23`

## Comparación con main

Se compararon las siguientes ramas con `main`. Las ramas divergentes no son intercambiables ni se deben fusionar completas sin revisión:

| Rama | Adelante / atrás respecto a main | Dictamen |
|---|---:|---|
| `feat/android-capacitor-build` | 10 / 27 | Rescatable: workflow Android y configuración Capacitor. Requiere revisar URL backend, build y seguridad antes de integrarlo. |
| `feat/cuaderno-patrones-propios` | 14 / 7 | Rescatable: biblioteca/cuaderno y pruebas. Preservar fotos fuente y estados de transcripción parcial; no elevar a patrón validado. |
| `feat/persistent-project-library` | 9 / 6 | Rescatable: almacén de proyectos con archivo/PostgreSQL y pruebas por usuario. Requiere revisar autenticación/autorización de userId y migración. |
| `feature/motor-tejido-verificable` | 3 / 27 | Rescatable como módulo independiente. Incluye aritmética determinista, advertencias explícitas de falta de prueba física y 5 tests. No está integrado ni aprobado en esta rama. |
| `fix/puntia-release-readiness` | 20 / 23 | No importar paquete completo: su package.json reduce la suite a Panda y cálculo matemático, por lo que puede eliminar cobertura. Revisar workflow y cambios individualmente. |
| `fix/puntia-pattern-flow` | 2 / 60 | No promover sin inspección adicional; rama muy retrasada y divergente. |
| `release/mvp-beta-2026-11` | 264 / 27 | No oficial para PuntIA: README identifica explícitamente TEJILUME 1.1 y rutas/configuración de producto diferentes. Mantener aislada como legado hasta extracción selectiva de cambios neutrales. |

## Activos valiosos que deben preservarse

1. Motor de tejido verificable y sus pruebas.
2. Biblioteca/cuaderno de patrones propios y referencias a fotografías originales.
3. Persistencia de proyectos y pruebas por usuario.
4. Workflow Android/Capacitor, condicionado a validar API HTTPS y backend real.
5. Evidencias QA-16 a QA-23, hashes, manifiestos y fixtures. No eliminarlos por duplicidad aparente.

## Elementos no oficiales / no promovibles

- Identidad, marca, rutas y configuración específicas de TEJILUME.
- Flujos de producto no relacionados con PuntIA.
- Builds o despliegues que apunten a servicios de validación sin confirmar que son los endpoints oficiales.
- Pruebas simuladas descritas como si fueran pruebas reales de OpenAI.
- Patrones transcritos parcialmente presentados como terminados o físicamente verificados.

## Política de eliminación

No se eliminó ninguna rama histórica ni archivo fuente en esta auditoría. La conexión disponible permite crear y actualizar ramas/archivos, pero no expone una operación de borrado de ramas. Además, no se debe eliminar una rama mientras contenga cambios únicos no rescatados. Las ramas Tejilume y experimentales quedan clasificadas como no oficiales y aisladas, no como fuente de release.

## Siguiente control obligatorio

Antes de promover a `main`:
- traer el árbol completo del paquete QA-23 y verificar su hash;
- extraer selectivamente los activos listados arriba;
- ejecutar pruebas unitarias y de integración completas;
- revisar control de acceso y persistencia multiusuario;
- ejecutar build Android y pruebas en dispositivo;
- validar backend/OpenAI y despliegue real por separado.

**Estado:** auditoría comparativa de ramas completada; consolidación de código y limpieza destructiva pendientes. No es una aprobación de producción.
