# Motor informativo 2.1 — auditoría del 30 de diciembre de 2026

- Señales de 5m/15m: tendencia de 1h obligatoria, además de alineación, ADX, volumen, ruptura al cierre y ATR. Las condiciones parciales se mantienen en observación. No se reducen los umbrales ni se amplía el stop para maquillar resultados.
- Indicadores evaluados únicamente con velas que habían cerrado en el momento de la vela disparadora, sin incorporar información posterior. Si los datos de una temporalidad están atrasados, no se contabilizan como confirmación.
- Un aviso nuevo no se genera si el cierre se detecta con más de 120 segundos de retraso. Se registra al terminar de evaluar cada activo, sin esperar terminar todos los mercados.
- El registro nuevo tiene fecha real de aviso. La verificación de entrada empieza en la primera vela completa de 1m posterior al aviso; la activación hipotética requiere tocar la entrada. Si no ocurre en 30 minutos, queda como no activada, no como pérdida. Si el orden de entrada/objetivo/stop no se puede establecer o faltan velas, queda como no verificable.
- Historial antiguo intacto; los nuevos registros se identifican con 2.1 para medirlos aparte. No se ejecutan órdenes y la aplicación debe estar abierta y visible para generar avisos.

## Reproducción exploratoria
Velas públicas de BingX de los 14 activos configurados, con más historia para BTC, ETH y oro. Se evaluaron 4,443 cierres candidatos en 5m/15m: 51 señales candidatas del motor anterior. Sin deduplicar señales superpuestas, sin comisiones, sin deslizamiento, sin considerar operaciones realmente ejecutadas. Simulando el aviso diez segundos después del cierre y verificación a partir del minuto siguiente: 30 stops, 13 TP2, 5 no activadas, 1 pendiente, 1 activada y 1 no verificable. Exigir tendencia de 1h mantuvo los 13 TP2 y dejó 26 stops; 4 pasaron a observación.
Comprobación adicional en una ventana anterior de BTC, ETH y oro (4,659 cierres, 73 candidatas antiguas): 41 stops y 16 TP2 con el motor anterior bajo iguales condiciones de tiempo; 38 stops y 16 TP2 con V2.1, 3 pasaron a observación. El resto no activadas, activadas pendientes o no verificables.
La muestra es limitada, con ventanas diferentes por activo. Los resultados de simulación no garantizan rendimiento ni reflejan la cuenta de nadie. Se deja el cálculo de stop/objetivos existente; las variantes de retroceso y stop estructural no demostraron mejora consistente en la muestra inicial.

Prueba reproducible: `node tests/signals-engine.test.cjs` (datos sintéticos, sin credenciales).
