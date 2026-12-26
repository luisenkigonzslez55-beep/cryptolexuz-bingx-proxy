# Ajustes de indicadores y patrones: inventario
Base: CRYPTOLEXUZ después del PR #111. Solo los controles marcados como Fase 1 están incluidos en este borrador. Una opción sugerida no supone que ya exista ni que deba cambiar sus valores por defecto. Los parámetros de gráfica nunca alimentan el escáner ni las operaciones.

## Indicadores
| Herramienta | Qué hay o qué calcula | Ajustes útiles |
| --- | --- | --- |
| MA | Período, grosor, color, visibilidad y agregar/eliminar líneas en el engrane | Conservar los controles existentes |
| EMA | Igual que MA, con medias exponenciales | Conservar los controles existentes |
| Volumen | Barras de volumen en la gráfica; lectura frente a 20 velas | Color/contraste de barras, altura; si se agrega media, que sea visual |
| RSI | Período 14 y guías 30/50/70; divergencia visual comparte valores | Período y guías, color; desacoplar lectura gráfica de divergencias y escáner |
| ADX | Período 14, ADX/+DI/−DI y referencia de fuerza 25 | Período, umbral visual y mostrar DI; no cambiar el filtro del escáner |
| AO | Medias simples de 5/34 del precio medio | Rápida y lenta, colores alrededor de cero; separar del análisis |
| FVG | Huecos de tres velas; vista enfocada/extendida y filtro de tamaño de zona | Cantidad arriba/abajo, mínimo relativo a ATR, transparencia y extensión |
| IFVG | Inversión de FVG manejada por la misma capa gráfica | Cantidad, extensión y color propios; conservar lógica de inversión |
| Liquidez | Capas de niveles y barridos agrupadas en su módulo | Alcance, número de niveles y visibilidad por tipo; mantener capas diferenciadas |
| Barridos | Herramienta de niveles/sesión y capa indicadora de marcas; no son lo mismo | Separar sesión/temporalidad del plan de la sensibilidad y estilo de marcas |
| Soportes | Zonas/niveles sobre pivotes y reacciones | Cantidad, grosor, color y alcance; no quitar o cambiar de lugar el botón |
| Resistencias | Contraparte de Soportes | Ajustes independientes, sin mover el botón |
| BOLL | 20 cierres y multiplicador 2 | **Fase 1:** período y desviaciones |
| SAR | Factor inicial .02, paso .02, tope .20 | **Fase 1:** los tres factores con límites |
| MACD | EMAs 12/26 y señal 9; tres series | **Fase 1:** rápida, lenta y señal; lenta mayor que rápida |
| KDJ | Rango 9; suavizado K/D 3/3; J derivada | **Fase 1:** rango, K y D. Posterior: visibilidad por línea |
| Williams %R | Rango de 14 velas | **Fase 1:** período. Posterior: guías −80/−20 y color |
| CCI | Precio típico, período 20 y constante .015 | **Fase 1:** período. Posterior: guías y color |
| SKDJ | Rango 9, dos suavizados de K y D de 3; selector solo K/K+D y divergencias existentes | **Fase 1:** rango, primer/segundo suavizado K y D; conservar selector y divergencias donde están |
| Squeeze Momentum | Ventana 20, banda ×2, Keltner ×1.5 y regresión | Ventana y multiplicadores; no tratarlo como el botón de patrón sin revisar su cálculo aparte |
| VWAP | Precio típico ponderado por volumen desde el inicio del día UTC | Color; ancla de sesión solo si el historial alcanza para calcularla |
| LSR · Bybit | Relación largo/corto recibida de Bybit; depende de cobertura del exchange | Intervalos que el proveedor sí entregue, colores y líneas; no inventar cifras ni períodos incompatibles |
| Fibonacci | Selector para niveles automáticos en su engrane | Reutilizar controles; no crear otro Fib |
| Estructura | BOS/CHoCH y escalera a partir de pivotes | Sensibilidad de pivotes, mostrar cada marca y límite visual; no afectar Macumba |
| Perfil de volumen | Lado, ancho, niveles de precio, POC, área de valor, opacidad | Reutilizar su panel; exponer colores solo sin quitar lo existente |
| Rangos | Cajas fijas, lateral/amplio, zonas grises, penúltima vela, mirada atrás, línea central, bordes y extensión | Mantener controles y capas; no mezclar con Order Blocks |
| Vela anterior | Selector de 15m/30m/4h/diaria/semanal/mensual y quitar líneas | Estilo y visibilidad de niveles dentro de la herramienta, sin tocar valores |

## Patrones y controles de gráfica
| Herramienta | Regla o control real | Qué tendría sentido configurar |
| --- | --- | --- |
| Divergencias RSI | Pivotes comparados contra sus valores RSI | Distancia, diferencia mínima y alcista/bajista; no heredar silenciosamente el período visual del RSI |
| Squeeze (Patrones) | Detector de compresión/momento del motor de patrones | Ventana, bandas y visibilidad; mantenerlo identificado frente al oscilador |
| Order Blocks | Desde #111: cantidad por lado, color, intensidad, rotos; detecta vela opuesta antes de impulso con volumen | Mantener dos tonos y separar apariencia de criterio de detección |
| Directrices | Detector de pivotes y máximo de líneas ya configurable | Sensibilidad y longevidad; no duplicar el máximo existente |
| Canal ascendente | Directrices de la misma dirección y geometría de canal | Ventana, toques, color y máximo de canales |
| Canal descendente | Contraparte del ascendente | Mismos controles independientes |
| Cuña descendente | Tres máximos y tres mínimos; pendiente y contracción | Tolerancia, ventana, mostrar potencial/rotura; no quitar el selector Cuñas |
| Cuña ascendente | Variante ascendente del mismo detector | Mismos controles independientes |
| Doble techo | Dos máximos, separación de 5–75 velas y tolerancia .8%; revisa pivote intermedio | Separación y tolerancia; mostrar solo confirmados opcional |
| Doble suelo | Mismo cálculo aplicado a mínimos | Controles separados del doble techo |
| Triple techo/suelo | Tres pivotes similares; tolerancia .8%; ambos viven bajo Triple | Selección techo/suelo, tolerancia y mínimo de separación |
| HCH | Cinco pivotes alternados con validación de cabeza/hombros | Simetría, prominencia, ruptura de clavicular |
| HCH invertido | Mismo detector con tipos de pivote invertidos | Umbrales separados, potencial/confirmado |
| Ondas 1–2–3 | Secuencia de pivotes del motor de ondas | Ventana y filtro de amplitud; no mezclar con señales |
| Corrección ABC | Secuencia de tres tramos y pivotes | Amplitud, ventana y etiqueta |
| Triángulo ABCDE | Pivotes y estimación/proyección separadas | Ventana, convergencia y mostrar proyección aparte |
| Zig-Zag | Variante de la corrección en el motor de ondas | Tolerancias y visibilidad de etiquetas |
| Plana / Flat | Variante de la corrección ABC | Tolerancias de retroceso y visibilidad |
| Diagonal | Botón deshabilitado por el motor actual | No dar ajustes de una detección que no está habilitada |
| Zonas de acumulación | Base buscada en ventanas de 24 a 48 velas y extremos robustos | Ventanas, toques y extensión, manteniendo criterio inicial |
| Patrones de velas | Menú de selección distinto del listado de patrones automáticos | Tamaño mínimo de cuerpo/mecha y mostrar solo velas cerradas donde corresponda |

Los cambios de la Fase 1 se aplican con el engrane de **Indicadores**, sin activar automáticamente un indicador, sin publicar y sin cambiar los valores predeterminados. Falta comprobar interacción táctil en el teléfono.
