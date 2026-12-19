# PrintCost MX

Calculadora de cotización FDM para México. Importa uno o varios G-code de texto, obtiene consumo y duración de cada placa y combina esos datos con tu perfil de costos. Todo se procesa en el navegador con un Web Worker; no hay backend, cuentas, servicios de pago ni dependencias npm.

## Ejecutar

Requiere Node.js 18+.

```sh
npm start
npm test
```

Abre http://localhost:5173. El sitio es estático, sin comando de compilación.

## GitHub Pages
En **Settings → Pages**, elige **Deploy from a branch**, rama **main**, carpeta **/(root)** y guarda. El archivo `.nojekyll` permite publicar los recursos tal cual; GitHub Pages actualiza el sitio automáticamente después de cada push a main. No se necesita un workflow personalizado.

## Privacidad
El código público contiene únicamente ejemplos sintéticos, no configuraciones reales de usuarios, credenciales, archivos privados ni cotizaciones. El navegador procesa G-code con un Web Worker y guarda preferencias de costos en localStorage; no utiliza telemetría ni API de terceros. La política CSP impide conexiones fetch/XHR/WebSocket desde la aplicación. Los enlaces de consulta abren fuentes externas sólo al pulsarlos. En dispositivos compartidos usa Restablecer o borra los datos del sitio. localStorage no está cifrado y es compartido por páginas bajo el mismo origen; no guardes secretos. GitHub puede registrar las visitas al sitio como proveedor de hosting. Las extensiones y otros scripts del mismo origen no están bajo control de la app.

## Uso
1. Exporta el G-code desde Creality Print, OrcaSlicer, PrusaSlicer, Cura o Bambu Studio.
2. Arrastra o selecciona uno o varios archivos G-code; puedes añadir más después y quitar cualquier placa. Revisa el peso y el tiempo de cada una (si falta alguno, captura los valores del slicer). No se calcula una cotización incompleta si falta un dato de alguna placa. Para probar, usa el ejemplo de tres placas. El archivo de examples es una muestra sintética **no imprimible**.
3. Configura tu rollo, impresora, tarifa CFE, mantenimiento, mano de obra, riesgo, consumibles y demás gastos. Los ajustes persisten localmente; el archivo y los datos de cada trabajo no.
4. Indica cuántas piezas finales contiene el pedido; tres placas pueden ser partes de una sola pieza. Todos los costos y el precio son por pedido completo; también se informa el costo unitario.
5. Consulta el desglose, punto de equilibrio y precio sugerido. Ajusta el precio final y descarga la cotización en CSV.

## Método de cálculo
- Filamento: (gramos del slicer + desperdicio adicional no incluido) × precio / peso neto del rollo. Si sólo hay longitud, se convierte usando sección circular, diámetro y densidad.
- Electricidad: kWh medidos (preferidos), o (potencia promedio de impresora + accesorios) × horas / 1000 más precalentamiento adicional por placa. Multiplicar por tarifa marginal CFE en MXN/kWh.
- Depreciación: (precio de adquisición − valor residual) / vida productiva estimada × horas.
- Mantenimiento y gastos generales: costo por hora × horas; no duplicar el costo de refacciones ya incluido en la depreciación.
- Trabajo: minutos activos × tarifa por hora / 60. Preparación y trabajo repetible se multiplican por placa; diseño y acabado son por pedido. El trabajo repetible por intento se registra por separado; no duplicarlo en preparación/acabado.
- Fallos: costos repetibles × p / (1 − p), con p como probabilidad de fallo de un intento completo independiente. Reserva conservadora; puede sobreestimar si usualmente los fallos ocurren temprano.
- Se suman empaque, licencias, envío y consumibles. Costo total no incluye comisión ni IVA trasladado.
- Sea C el costo total, f la comisión porcentual sobre el pago final, F comisión fija, t IVA y m margen objetivo sobre el subtotal sin IVA. El subtotal deseado para ese margen es (C + F) / (1 − f(1 + t) − m). La utilidad es subtotal − costo − comisión. IVA trasladado no es utilidad.
- El precio recomendado debe alcanzar el margen objetivo **y** una utilidad mínima igual al máximo del mínimo por pedido y utilidad objetivo por hora de máquina × duración. Se redondea hacia arriba el pago final al cliente. Los escenarios de 20%, 40% y 60% son comparativos y no aplican el mínimo por hora.
- IVA e ISR: la simulación contempla IVA trasladado opcional y utilidad antes de ISR. Introduce costos netos de IVA acreditable cuando corresponda. No calcula retenciones, declaraciones ni acreditamientos; consulta a tu contador.

## México y supuestos iniciales

Moneda MXN, formato es-MX, unidades métricas. Perfil de ejemplo Ender-3 V3 SE, rollo PLA de 1 kg a $350, vida útil 5000 h, precio de equipo $4500, consumo medio 100 W, CFE $1.50/kWh, mantenimiento $1/h, mano de obra $60/h y 10% de fallos. Son **valores editables ilustrativos**, no tarifas oficiales, mediciones reales, precios de mercado ni predicciones de fallos. La tarifa CFE depende de bloque marginal, temporada, localidad, subsidio y categoría; puede aumentar si el consumo conduce a DAC. Usa tu recibo, no el valor de ejemplo. Las tarifas no se actualizan automáticamente. La potencia nominal oficial de la Ender-3 V3 SE es 350 W y no equivale al consumo promedio real.

Fuentes consultadas:
- [CFE: tarifa Doméstica de Alto Consumo](https://www.cfe.gob.mx/hogar/infcliente/Documents/tarifaaltoconsumo.pdf).
- [CFE: categorías y ajustes tarifarios, informe 2024](https://www.cfe.gob.mx/finanzas/reportes-financieros/Reportes%20Anuales%20Documentos/Reporte%20Anual%202024.pdf).
- [Creality: especificaciones Ender-3 V3 SE](https://www.creality.com/support/creality-ender-3-v3-se).
- [SAT: artículo 1 de Ley de IVA](https://wwwmat.sat.gob.mx/articulo/19848/articulo-1).
- [PrusaSlicer: ejemplos reales de campos de G-code](https://github.com/prusa3d/PrusaSlicer/issues/13915).
- [OrcaSlicer: comentarios de tiempo y material](https://github.com/OrcaSlicer/OrcaSlicer/issues/6065).

## Alcance
Los formatos se detectan por sus comentarios, no se ejecuta G-code. La precisión depende de la estimación del slicer; no se simula cinemática o temperatura, ni se garantiza la compatibilidad de todas las versiones. No soporta G-code binario BGCODE/archivos comprimidos. Si una o varias placas tienen materiales distintos o múltiples herramientas, revisa la advertencia y usa un costo ponderado por gramo; no calcula el costo por bobina individual. No se guardan modelos ni cotizaciones históricas en un servidor. Pruebas unitarias con muestras sintéticas basadas en formatos documentados.

## Estructura
- `src/gcode.js`: analizador de metadatos y conversión de longitud.
- `src/plates.js`: agregación de placas y conversión de consumos por archivo.
- `src/worker.js`: procesamiento de archivos sin congelar la interfaz.
- `src/cost.js`: motor de costos independiente de la interfaz.
- `src/app.js`: formulario, estado local y exportación.
- `tests/`: pruebas unitarias.
