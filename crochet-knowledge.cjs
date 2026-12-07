'use strict';

// Base técnica local de PuntIA derivada del Manual Maestro de Crochet y Diseño de Amigurumis.
// Se carga una sola vez al iniciar Node; no requiere llamadas externas ni lectura de PDF en cada solicitud.

const entries = [
  {
    id: 'abbreviations',
    keywords: ['patron', 'patrón', 'abreviatura', 'idioma', 'ingles', 'inglés', 'español', 'pb', 'aum', 'dis'],
    text: 'DICCIONARIO: AM/anillo = MR (anillo mágico); cad = ch (cadeneta); pb = sc (punto bajo); aum = inc (2 pb en el mismo punto); dis/dism = dec/invdec (unir 2 puntos en 1); pd/pe = sl st; mpa = hdc; pa = dc; pad = tr; BLO = hebra trasera; FLO = hebra delantera; puff/bobble = punto puff; punto cangrejo = reverse sc. Lo entre paréntesis se repite según el multiplicador; el total entre corchetes o al final indica los puntos resultantes.'
  },
  {
    id: 'geometry',
    keywords: ['cabeza', 'esfera', 'redonda', 'bola', 'hexagono', 'hexágono', 'aumento', 'geometria', 'geometría'],
    text: 'GEOMETRÍA: respeta el múltiplo inicial. Con inicio de 6 puntos, añade 6 puntos por vuelta de aumento; con inicio de 8, añade 8. Para evitar hexágonos, escalona los aumentos: por ejemplo, en una vuelta de (2 pb, aum) x 6, desplaza el inicio con 1 pb, luego repite el bloque y termina con 1 pb. Tabla orientativa de cabezas con algodón 4/6 y gancho 2.5–3 mm: mini 24 pb; pequeña 36 pb; mediana 48 pb; grande 60 pb. La altura real depende de hilo, gancho y tensión.'
  },
  {
    id: 'body',
    keywords: ['cuerpo', 'pera', 'torso', 'pierna', 'cadera', 'vestido', 'ropa'],
    text: 'CUERPOS: un cuerpo clásico tipo pera puede alcanzar aproximadamente 75–85% de los puntos máximos de la cabeza; trabajar 4–6 vueltas rectas en la base, después 3–4 vueltas de disminuciones suaves y terminar el cuello en 18 o 24 puntos según la unión con la cabeza. Para unir dos piernas de 12 pb con 3 cadenas a cada lado, el contorno inicial es 12 + 3 + 12 + 3 = 30 pb.'
  },
  {
    id: 'limbs',
    keywords: ['brazo', 'mano', 'dedo', 'pulgar', 'extremidad', 'mascota'],
    text: 'BRAZOS Y MANOS: el brazo suele medir 40–50% del grosor de la pierna. Brazo simple delgado: 8 pb en AM y 9 vueltas rectas; doblar y cerrar con 4 pb atravesando ambos lados. Mano redonda: iniciar 6 pb, aumentar a 12, trabajar 3 vueltas y reducir a 9 para el antebrazo. Pulgar: puede formarse con un punto puff. Dedos articulados: tejer tubos pequeños separados, unirlos y formar la palma.'
  },
  {
    id: 'articulation',
    keywords: ['articul', 'movil', 'móvil', 'sentar', 'girar', 'alambre', 'hueso', 'pose'],
    text: 'ARTICULACIONES: opciones descritas en el manual: unión con hilo resistente; articulaciones plásticas de seguridad; o estructura interna con alambre recubierto y puntas dobladas para evitar perforar el tejido. Seleccionar el método según edad de destino y uso; para bebés/niños pequeños, el manual recomienda unión con hilo y evitar piezas plásticas internas.'
  },
  {
    id: 'finishing',
    keywords: ['acabado', 'ojos', 'relleno', 'color', 'disminucion', 'disminución', 'tension', 'tensión', 'agujero', 'costura'],
    text: 'ACABADO: usar disminución invisible tomando las hebras delanteras de los dos puntos siguientes. En cambio de color, cerrar el último punto con el color nuevo. En tejido espiral, orientar el derecho hacia fuera. Colocar el relleno gradualmente cada 4–5 vueltas, sin sobrecargar. Si se ve el relleno, probar un gancho 0.5–1 mm menor y revisar tensión. El manual sitúa los ojos en el tercio inferior de la cabeza y propone hundimiento suave para dar relieve.'
  },
  {
    id: 'faq',
    keywords: ['tamaño', 'tamano', 'grande', 'pequeño', 'pequeno', 'chenille', 'estambre', 'gancho', 'altura'],
    text: 'ADAPTACIÓN DE TAMAÑO: para cambiar la escala sin recalcular el número de puntos, conservar el patrón y modificar grosor de estambre y gancho. El resultado depende de tensión y material; comunicar medidas como orientativas, nunca garantizadas.'
  }
];

function getCrochetKnowledgeContext(input = '') {
  const query = String(input).toLowerCase();
  const selected = entries.filter(entry => entry.keywords.some(keyword => query.includes(keyword)));
  const chosen = selected.length ? selected : entries.filter(entry => ['abbreviations', 'geometry', 'finishing'].includes(entry.id));
  return chosen.map(entry => '- ' + entry.text).join('\n');
}

module.exports = { getCrochetKnowledgeContext };
