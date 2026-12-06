# Integración de Crochet Pro Universal en PuntIA

## Decisión de arquitectura
PuntIA conserva la experiencia de usuario, cuentas, biblioteca y proyectos. Crochet Pro Universal será el único motor de cálculo geométrico y estructuración de patrones. No se duplicarán generadores equivalentes en Node.js.

## Contrato de integración
- PuntIA (Node.js) valida sesión, permisos, límites y entrada del usuario.
- PuntIA llama al servicio privado Crochet Pro Universal (FastAPI) mediante URL interna y token de servicio.
- El motor devuelve una propuesta estructurada: piezas, rondas, conteos, ensamblaje, advertencias y exportaciones.
- PuntIA conserva el patrón, versión, parámetros, autoría y estado de validación en PostgreSQL.
- La IA generativa puede proponer diseño y lenguaje, pero no puede sobrescribir conteos calculados sin volver a ejecutar el validador determinista.

## Reglas de seguridad
- No exponer CROCHET_AI_ACCESS_TOKEN ni tokens internos al navegador.
- No aceptar URL del motor enviada por el cliente; usar configuración del servidor.
- Aplicar timeout, límite de tamaño, validación de esquema y rate limit.
- No registrar prompts, imágenes ni claves en logs.
- Separar errores de proveedor, errores de validación y errores internos.

## Reglas de calidad
- Un patrón se etiqueta como matemáticamente validado solo si pasa el validador determinista.
- Un patrón no se etiqueta como tejido probado hasta que exista evidencia de tejido físico.
- La tensión, hilo, aguja y medidas de muestra deben formar parte de la calibración.
- Las propuestas de visión requieren revisión humana cuando la confianza esté por debajo del umbral.

## Puertas de aceptación antes de producción
1. Servicio FastAPI desplegado y protegido.
2. Pruebas de contrato Node ↔ FastAPI.
3. Generación de esfera, cilindro, cono, disco y personaje compuesto.
4. Validación de conteos, continuidad de rondas y ensamblaje.
5. Exportación PDF/SVG/ficha comercial.
6. Prueba de persistencia PostgreSQL y restauración de backup.
7. Pruebas de carga, timeout, errores y autenticación.
8. Prueba real de IA con credenciales del propietario.
9. Prueba de aceptación con patrones tejidos de referencia, sin alterar sus instrucciones originales.

## Infraestructura actual por verificar
Hay servicios Render de PuntIA y dos proyectos Railway antiguos con volúmenes y bucket. No borrar ni migrar esos recursos hasta inventariar contenido y generar/restaurar backups verificables. El servicio del motor no está desplegado públicamente todavía.

## Estado
Esta rama contiene el plan de integración y las puertas de aceptación. No representa una integración ya desplegada ni una certificación de producción.
