# Kurone-ko Fintual Portfolio

Una clase `Portfolio` que te dice **qué acciones vender y cuáles comprar** para que el portafolio quede con la distribución que busca (por ejemplo 40% META y 60% AAPL). Hecha en TypeScript y probada con Vitest, como solución al desafío técnico de Fintual.

```bash
npm install
npm test           # comportamiento, casos borde y validaciones
npm run typecheck  # TypeScript estricto
npm run example    # muestra el plan de rebalanceo del ejemplo 40/60
```

```ts
const meta = new Stock("META", 100);
const aapl = new Stock("AAPL", 200);

const portfolio = new Portfolio(
  [{ stock: meta, shares: 10 }, { stock: aapl, shares: 5 }], // hoy: 1000 + 1000
  [{ stock: meta, weight: 0.4 }, { stock: aapl, weight: 0.6 }], // meta: 40% / 60%
);

portfolio.rebalance();
// [ { symbol: "META", action: "SELL", shares: 2, value: 200 },
//   { symbol: "AAPL", action: "BUY",  shares: 1, value: 200 } ]
```

**La idea en una frase:** un portafolio está balanceado cuando cada acción vale `peso × valor total`. Rebalancear es calcular cuánto le falta o le sobra a cada acción y convertir esa diferencia en una orden.

## Qué hice y por qué

| Paso | Fórmula | Ejemplo de arriba |
| --- | --- | --- |
| Valor total | `Σ acciones × currentPrice()` | 1000 + 1000 = **2000** |
| Valor meta | `peso × total` | META 800, AAPL 1200 |
| Diferencia | `meta − actual` | META −200, AAPL +200 |
| Orden | signo → SELL/BUY; `abs(diferencia) / precio` → acciones | **vender 2 META**, **comprar 1 AAPL** |

- **Balanceo por valor, no por cantidad de acciones.** "40% META" significa 40% de la plata. Una acción de META y una de AAPL valen distinto, así que contar acciones daría una distribución equivocada.
- **El precio vive en `Stock`.** El enunciado describe una Stock con un método "Current Price". Así el portafolio no necesita saber de dónde vienen los precios, y `rebalance()` siempre usa el último precio disponible.
- **`rebalance()` solo propone órdenes.** El enunciado pide *saber* qué vender y comprar. Ejecutar (broker, ejecuciones parciales, comisiones) es otra responsabilidad, así que el método no modifica el portafolio y se puede llamar cuantas veces quieras.
- **El plan no necesita plata extra.** Lo vendido paga exactamente lo comprado, y hay un test que lo verifica. Las ventas aparecen primero porque liberan la plata de las compras.
- **Un portafolio inválido no puede existir.** Todo se valida al construirlo, con mensajes que dicen qué valor falló.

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

</details>

**Supuestos:** se permiten fracciones de acción; los pesos son fracciones (`0.4` = 40%) que suman 1; todo está en una sola moneda. El enunciado dice "APPL", pero el ticker real de Apple es **AAPL**, y uso ese.

## Qué no hice a propósito

- **Ejecutar órdenes.** Queda fuera por diseño: el enunciado pide el plan, no la ejecución.
- **Monto mínimo por orden.** Lo agregué al principio y lo saqué en la auditoría: si se saltan solo las ventas chicas, las compras pueden necesitar plata que el plan nunca genera. Es la primera mejora de abajo.
- **Decimales exactos para la plata.** Uso `number` con tolerancia. Para *proponer* un plan alcanza; para un registro contable usaría centavos enteros o una librería decimal.
- **Agregar o quitar posiciones** después de crear el portafolio. El enunciado pide algo simple; hoy se definen al construirlo.

## Qué haría con un día más

Prefiero profundizar en dos cosas que tocar diez por encima:

1. **Monto mínimo por orden sin romper el balance de plata.** Saltar las órdenes chicas y después escalar las compras a lo que efectivamente se vendió, para que el plan siga sin pedir plata extra. Lo probaría con el mismo test de "lo vendido paga lo comprado".
2. **Solo acciones enteras.** Redondear hacia abajo las compras, dejar la plata que sobra como caja y repartirla con una regla explícita (por ejemplo, a la acción más lejos de su meta). Necesita su propio test de "nunca gasta más de lo que vende".

## Cómo se cumple cada parte del enunciado

| Requisito del enunciado | Dónde | Cómo se prueba |
| --- | --- | --- |
| S1 "Construct a simple Portfolio class that has a collection of Stocks." | `src/portfolio.ts` | "solo propone órdenes: nunca modifica las posiciones" |
| S2 "Assume each Stock has a “Current Price” method that receives the last available price." | `src/stock.ts` | "entrega el último precio disponible", "usa el precio vigente al momento de llamar a rebalance" |
| S3 "the Portfolio class has a collection of “allocated” Stocks that represents the distribution…" | `src/portfolio.ts` | "rechaza una distribución cuyos pesos no suman 100%" y demás validaciones |
| S4 "Provide a portfolio rebalance method to know which Stocks should be sold and which ones should be bought…" | `Portfolio.rebalance()` | "vende la acción que sobra y compra la que falta (40% META, 60% AAPL)", casos borde y "lo vendido paga exactamente lo comprado" |
| S5 "Add documentation/comments to understand your thinking process and solution" | Comentarios en `src/`, este README | Sin test automático: se revisa leyendo |
| S6 "If you use LLMs that’s ok, but you must share the conversations." | [`docs/llm-conversations/`](docs/llm-conversations/) | Sin test automático: el transcript se genera desde la sesión original |

## Uso de IA (y la conversación completa)

Trabajo con un flujo AI-native: dirijo un agente de código con requisitos, decisiones y criterios de aceptación, y valido el resultado con tests. La sesión completa está en [`docs/llm-conversations/`](docs/llm-conversations/), generada con [`export.mjs`](docs/llm-conversations/export.mjs) desde la sesión original. Conserva prompts, respuestas, decisiones y cada herramienta usada. Deja fuera el prompt de sistema y el contenido de la memoria, que trae datos personales de otros proyectos.

El orden de trabajo fue: citar el enunciado textual como specs ([`odd/tasks/portfolio-rebalance.md`](odd/tasks/portfolio-rebalance.md)), escribir los tests y verlos fallar antes de implementar, documentar el razonamiento, y auditar el resultado como lo haría un revisor. Las alternativas de este README están en [`design/readme-versions/`](design/readme-versions/).

<details>
<summary><strong>Estructura del proyecto</strong></summary>

```
src/stock.ts              Stock: símbolo + último precio disponible
src/portfolio.ts          Portfolio: posiciones, distribución, totalValue(), rebalance()
test/portfolio.test.ts    Comportamiento, casos borde y validaciones
examples/rebalance.ts     El ejemplo del enunciado, ejecutable
odd/tasks/                Specs citadas del enunciado, tareas y bitácora
docs/llm-conversations/   La conversación con el LLM y sus métricas
design/readme-versions/   Las 3 versiones evaluadas para este README
```

</details>

### Métricas de la sesión

Se generan automáticamente con `export.mjs --readme README.md`. El detalle por prompt y por herramienta está al final del transcript.

<!-- session-metrics:start -->

| Métrica | Valor |
| --- | --- |
| Modelo | claude-opus-5-5 |
| Duración total de la sesión | 56 min 17 s (incluye el tiempo humano de lectura y respuesta) |
| Tiempo activo del modelo | 14 min 52 s |
| Prompts del usuario | 8 |
| Respuestas del modelo | 87 |
| Llamadas a herramientas | 108 |
| Tokens de entrada (sin caché) | 184 |
| Tokens de salida | 91.437 |
| Tokens leídos de caché | 11.084.312 |
| Tokens escritos en caché | 281.362 |
| Aciertos de caché | 97,5% de la entrada |
| Velocidad de salida | 102,5 tokens/s |
| Costo total estimado | **US$5,4531** (entrada US$0,0007, salida US$1,8287, lectura de caché US$2,2169, escritura de caché US$1,4068) |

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
| `38d89e4` | 03:14 | 1 min 6 s | docs: add session metrics to the transcript and the README |
| `8571d5b` | 03:14 | 1 s | docs: record audit, metrics and Spanish docs tasks |
| `47b1e4c` | 03:31 | 17 min 14 s | docs: add README structure and three version design boards |
| `d8e38d3` | 03:31 | 8 s | docs: reference the design commit by subject in the task log |

<!-- session-metrics:end -->
