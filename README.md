# Kurone-ko Fintual Portfolio

Una clase `Portfolio` que te dice **qué acciones vender y cuáles comprar** para que el portafolio quede con la distribución que busca (por ejemplo 40% META y 60% AAPL).

Está hecha en TypeScript y probada con Vitest, como solución al desafío técnico de Fintual.

```bash
npm install
npm test           # comportamiento, casos borde y validaciones
npm run typecheck  # TypeScript estricto
npm run example    # muestra el plan de rebalanceo del ejemplo 40/60
```

## La idea en una frase

Un portafolio está balanceado cuando **cada acción vale `peso × valor total`**. Rebalancear es calcular cuánto le falta o le sobra a cada acción y convertir esa diferencia en una orden.

## Cómo funciona

Para cada acción que se tiene **o** que se busca tener:

| Paso | Fórmula | 40% META / 60% AAPL, con 10 META a 100 y 5 AAPL a 200 |
| --- | --- | --- |
| Valor total | `Σ acciones × currentPrice()` | 1000 + 1000 = **2000** |
| Valor meta | `peso × total` | META 800, AAPL 1200 |
| Diferencia | `meta − actual` | META −200, AAPL +200 |
| Orden | signo → SELL/BUY; `abs(diferencia) / precio` → acciones | **vender 2 META**, **comprar 1 AAPL** |

```ts
const meta = new Stock("META", 100);
const aapl = new Stock("AAPL", 200);

const portfolio = new Portfolio(
  [{ stock: meta, shares: 10 }, { stock: aapl, shares: 5 }],
  [{ stock: meta, weight: 0.4 }, { stock: aapl, weight: 0.6 }],
);

portfolio.rebalance();
// [ { symbol: "META", action: "SELL", shares: 2, value: 200 },
//   { symbol: "AAPL", action: "BUY",  shares: 1, value: 200 } ]
```

La plata de las ventas paga exactamente las compras: el plan no necesita plata extra ni deja plata suelta. Hay un test que lo verifica.

## Decisiones de diseño

<details>
<summary><strong>Por qué se balancea por valor y no por cantidad de acciones</strong></summary>

"40% META" significa 40% de la plata, no 40% de las acciones. Una acción de AAPL y una de META tienen precios distintos, así que contar acciones daría una distribución equivocada.
</details>

<details>
<summary><strong>Por qué el precio vive en <code>Stock</code></strong></summary>

El enunciado describe una `Stock` con un método "Current Price". Si el último precio vive en la `Stock` (`currentPrice()`, `updatePrice()`), el portafolio no necesita saber de dónde vienen los precios, y todos los portafolios que tienen la misma acción ven el mismo precio. `rebalance()` lee los precios al momento de ejecutarse, así que el plan siempre usa el último precio (hay un test para esto).
</details>

<details>
<summary><strong>Por qué <code>rebalance()</code> solo propone órdenes</strong></summary>

El enunciado pide *saber* qué vender y qué comprar. Ejecutar las órdenes es otra responsabilidad: broker, ejecuciones parciales, comisiones y liquidación. `rebalance()` es una consulta pura que no modifica el portafolio, así que se puede llamar cuantas veces se quiera (también tiene test).
</details>

<details>
<summary><strong>Casos borde y cómo se manejan</strong></summary>

| Situación | Comportamiento |
| --- | --- |
| Acción que se tiene pero no está en la distribución | Su meta es 0%: se venden todas sus acciones |
| Acción de la distribución que aún no se tiene | Se compra desde cero |
| Portafolio ya balanceado | Lista vacía |
| Portafolio vacío (valor total 0) | Lista vacía: no hay plata que repartir |
| Pesos que no suman 100% | Se rechazan al construir el portafolio |
| Peso fuera de 0..1, acciones o precios negativos o no finitos, símbolos repetidos | Se rechazan con un error descriptivo |
| Dos objetos `Stock` distintos con el mismo símbolo | Se rechazan, porque cada uno podría tener su propio precio |
| Ruido decimal (`0.1 + 0.2 + 0.7`) | Se compara con tolerancia `1e-9` |

Las ventas aparecen antes que las compras, porque en la práctica las ventas liberan la plata que necesitan las compras.
</details>

## Supuestos

- **Se permiten fracciones de acción.** Así la cuenta es exacta. Con acciones enteras habría que redondear y decidir qué hacer con la plata que sobra, y eso merece su propia regla.
- **Los pesos son fracciones** (`0.4` = 40%) y deben sumar 1.
- **Todos los precios están en una sola moneda.** No hay conversión de divisas.
- **La plata se representa con `number`.** Para un registro contable real usaría centavos enteros o una librería decimal. Para *proponer* un rebalanceo, una tolerancia de `1e-9` alcanza y mantiene el código legible.
- **Nota sobre el enunciado:** dice "APPL", pero el ticker real de Apple es **AAPL**. Uso AAPL.

## Extensiones posibles (fuera de alcance a propósito)

- **Monto mínimo por orden** para no mover centavos por comisiones. Ojo: si solo se saltan ventas chicas, las compras podrían necesitar plata que el plan no genera. Habría que ajustar las compras a lo efectivamente vendido.
- **Solo acciones enteras**, con una regla para la plata que sobra.
- **Agregar o quitar posiciones** después de crear el portafolio. Hoy se definen al construirlo.

## Estructura del proyecto

```
src/stock.ts              Stock: símbolo + último precio disponible
src/portfolio.ts          Portfolio: posiciones, distribución, totalValue(), rebalance()
test/portfolio.test.ts    Comportamiento, casos borde y validaciones
examples/rebalance.ts     El ejemplo del enunciado, ejecutable
odd/tasks/                Seguimiento del trabajo: specs citadas del enunciado, tareas y bitácora
docs/llm-conversations/   La conversación completa con el LLM, con sus métricas
```

## Cómo se construyó (y la conversación con el LLM)

Trabajo con un flujo AI-native: dirijo un agente de código con requisitos, decisiones y criterios de aceptación, y valido el resultado con tests. El enunciado permite usar LLMs siempre que se compartan las conversaciones, así que la sesión completa está en [`docs/llm-conversations/`](docs/llm-conversations/).

El transcript se genera desde la sesión original del agente con [`export.mjs`](docs/llm-conversations/export.mjs). Conserva los prompts, las respuestas, las decisiones y cada herramienta usada. Deja fuera el prompt de sistema y el contenido de la memoria, que trae datos personales de otros proyectos.

El orden de trabajo fue:

1. Citar el enunciado textual como specs (`odd/tasks/portfolio-rebalance.md`).
2. Escribir primero los tests y verlos fallar, y después la implementación hasta que pasen.
3. Documentar el razonamiento en el código y en este README.
4. Auditar el resultado como lo haría un revisor y corregir lo inconsistente (ver la bitácora `L6` en el documento de tareas).

### Métricas de la sesión

Se generan automáticamente con `export.mjs --readme README.md`. El detalle por prompt y por herramienta está al final del transcript.

<!-- session-metrics:start -->

| Métrica | Valor |
| --- | --- |
| Modelo | claude-opus-5-5 |
| Duración total de la sesión | 36 min 30 s (incluye el tiempo humano de lectura y respuesta) |
| Tiempo activo del modelo | 9 min 53 s |
| Prompts del usuario | 3 |
| Respuestas del modelo | 51 |
| Llamadas a herramientas | 68 |
| Tokens de entrada (sin caché) | 104 |
| Tokens de salida | 63.578 |
| Tokens leídos de caché | 5.099.777 |
| Tokens escritos en caché | 96.918 |
| Aciertos de caché | 98,1% de la entrada |
| Velocidad de salida | 107,3 tokens/s |
| Costo total estimado | **US$2,7765** (entrada US$0,0004, salida US$1,2716, lectura de caché US$1,0200, escritura de caché US$0,4846) |

> El costo es un **cálculo de Pi** con los precios publicados del modelo, no la factura del proveedor. La lectura de caché es alta porque cada llamada vuelve a leer el contexto completo, y por eso casi todo el costo viene del caché, que es barato.

| Commit | Hora (UTC) | Desde el commit anterior (incluye tiempo humano) | Unidad de trabajo |
| --- | --- | --- | --- |
| `5dab9c5` | 02:42 | — | chore: initialize repository |
| `1056392` | 02:44 | 1 min 56 s | chore: scaffold TypeScript and Vitest project |
| `9c5a998` | 02:45 | 49 s | feat: add Portfolio with allocation-based rebalance |
| `5daf64d` | 02:45 | 38 s | docs: explain rebalance approach and add runnable example |
| `5bc4a71` | 02:47 | 1 min 21 s | docs: share the LLM conversation used to build the solution |
| `fa3e618` | 03:10 | 23 min 57 s | fix: keep rebalance cash-neutral and reject conflicting Stock objects |
| `bf980f9` | 03:13 | 2 min 20 s | docs: write comments, test names and README in didactic Spanish |

<!-- session-metrics:end -->
