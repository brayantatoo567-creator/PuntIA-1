'use strict';

function isPatternApproved(validation) {
  return Boolean(validation)
    && validation.checkedRounds > 0
    && validation.invalidRounds === 0
    && validation.unverifiedRounds === 0
    && validation.validRounds === validation.checkedRounds;
}

function buildPatternPrompt({ name, level, height, style, caseSpec = '' }) {
  return [
    'Eres diseñadora técnica profesional de crochet y amigurumi. Produce un patrón original, completo, claro y ejecutable por una persona que teje.',
    'OBJETIVO: crear un patrón que pueda seguirse sin adivinar pasos, con materiales, medidas orientativas, piezas, vueltas, ensamblaje y acabado.',
    'DATOS DEL PROYECTO:',
    'Nombre: ' + name,
    'Nivel: ' + level,
    'Altura objetivo: ' + height,
    'Estilo: ' + style,
    caseSpec,
    'FORMATO OBLIGATORIO DE LAS VUELTAS (la auditoría automática depende de esta sintaxis):',
    '- Cada vuelta debe ocupar una sola línea y comenzar exactamente con "Vuelta N:".',
    '- Cada línea debe terminar con el total de puntos entre paréntesis, por ejemplo: "Vuelta 1: 6 pb (6)".',
    '- Usa exclusivamente estas operaciones en las líneas de vueltas: pb, aum y dis.',
    '- Ejemplos válidos: "Vuelta 2: 6 aum (12)", "Vuelta 3: (1 pb, 1 aum) x 6 (18)", "Vuelta 4: (1 pb, 1 dis) x 6 (12)".',
    '- Cada componente debe iniciar con una línea "PIEZA: nombre". Al comenzar una pieza nueva, reinicia la numeración; su primera vuelta establece una base independiente. Las vueltas siguientes deben consumir exactamente el total de la vuelta anterior de esa misma pieza.',
    '- No omitas vueltas, no agrupes varias vueltas en una línea y no pongas explicaciones dentro de una línea de vuelta.',
    '- Si necesitas cadenas, puntos deslizados, bordados o técnicas especiales, descríbelos fuera de las líneas numeradas, en una sección "Notas técnicas".',
    'CONTENIDO:',
    '1. Materiales con cantidades aproximadas, hilo, gancho, relleno, aguja y marcadores.',
    '2. Abreviaturas utilizadas.',
    '3. Piezas separadas con nombre, color y vueltas completas.',
    '4. En cada vuelta indica operación y total final.',
    '5. Relleno, cierre, ubicación de ojos/rasgos y ensamblaje con referencias claras.',
    '6. Acabados, medidas orientativas y recomendaciones de tensión.',
    '7. Lista final de comprobación de piezas.',
    'REGLAS DE CALIDAD:',
    '- Comprueba matemáticamente cada vuelta antes de entregar.',
    '- No inventes pruebas físicas ni afirmes que el patrón ya fue tejido.',
    '- No prometas una altura exacta: explica que depende del hilo, gancho y tensión.',
    '- No uses "etc.", "repetir hasta terminar" ni instrucciones ambiguas como sustituto de vueltas completas.',
    '- Responde en español claro, con títulos y pasos ordenados.',
  ].filter(Boolean).join('\n');
}

function buildPatternRepairPrompt({ name, pattern, validation }) {
  const issues = (validation?.results || [])
    .filter(row => row.status !== 'valid')
    .map(row => '- ' + row.line + ': ' + (row.reason || 'Revisar conteo y continuidad.'))
    .join('\n') || '- No se detectaron vueltas reconocibles; reestructura el patrón con el formato obligatorio.';
  return [
    'Revisa y corrige el siguiente patrón completo. Conserva el diseño, piezas, colores y nivel de detalle; no lo resumas.',
    'Nombre del proyecto: ' + name,
    'ERRORES DETECTADOS POR LA AUDITORÍA:',
    issues,
    'REGLAS OBLIGATORIAS:',
    '- Devuelve el patrón completo corregido en español.',
    '- Cada vuelta debe ser una línea independiente con el formato "Vuelta N: instrucciones (total)".',
    '- Usa solamente pb, aum y dis en las líneas de vueltas.',
    '- Cada vuelta debe consumir exactamente el total de la vuelta anterior.',
    '- Cada pieza inicia con "PIEZA: nombre"; reinicia la numeración y la primera vuelta de cada pieza establece una base independiente.',
    '- No elimines piezas ni reduzcas instrucciones para ocultar errores.',
    '- Mantén materiales, montaje, acabados y notas técnicas.',
    'PATRÓN ORIGINAL:',
    String(pattern || '').slice(0, 30000),
  ].join('\n');
}

module.exports = { buildPatternPrompt, buildPatternRepairPrompt, isPatternApproved };
