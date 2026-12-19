# Laboratorio demo · borrador, no activo

El simulador manual sigue intacto. El laboratorio tendrá pantalla propia, fuente pública BingX sin credenciales de intercambio y un libro aislado de 10 000 USDT ficticios. Solo margen aislado simulado de 100 por operación y 50× o 100×: no se permiten otros tamaños ni multiplicadores. Si no hay una configuración que pase los filtros, no se abre posición. No se permite probar o enviar una orden real.

## Primera regla
En velas de quince minutos, un solo extremo de las últimas veinte velas cerradas se barre y la vela vuelve a cerrar dentro. Sin doble barrido ni datos faltantes; stop más allá de la punta, objetivo en el extremo opuesto; se rechazan recorridos insuficientes después de costos. El ensayo usa apertura de la vela siguiente; para seguimiento prospectivo no se contabilizarán entradas atrasadas: se requiere registrar la primera cotización observada tras la señal, recalcular la validez con ese precio y caducar la señal si llega tarde. La liquidación del módulo es un modelo aproximado aislado, no una reproducción de BingX. La selección de 100× tiene un filtro más conservador; no debe reajustarse según los resultados del mes.

## Antes de activar
- Trabajador periódico independiente, saldo persistente con bloqueo transaccional; reservar margen y comisión sin duplicar operaciones. Cuenta inicial única; pausa si no queda margen. Desde la activación durante un mes, con cortes semanales, no desde la fecha de este borrador.
- Guardar marca de tiempo, mercado, cotización, motivo, lado, margen, apalancamiento, stop, objetivo, salida, liquidación, comisiones y resultado. Separar resultados realizados de posiciones abiertas. Registrar faltas de datos como tales. Si una misma vela toca salida favorable y adversa sin orden observable, usar resolución conservadora y señalar la ambigüedad.
- Aviso privado `Entrada DEMO` por posición registrada, después de la persistencia; usar identificador idempotente. Nunca enviar por una señal descartada ni por una entrada histórica. No enviar datos de cuenta a un canal público.
- Pantalla de laboratorio aparte: saldo libre, margen comprometido, resultados brutos y netos, caída máxima y comparación con el otro apalancamiento; comprobar que las tres vistas existentes quedan intactas.
- Pendientes: persistencia, conectores, motor de salidas, pantalla, avisos y prueba integral antes de publicar o arrancar el mes. Los módulos actuales solo prueban filtro de riesgo y candidatos, no abren posiciones por sí solos.
