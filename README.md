# ShadeLine

**Live demo:** https://shadeline.rock-xiao8888.workers.dev/

**Get people to cool places. Before the heat peaks.**

ShadeLine is an offline-first heatwave response planner for community organizations and local responders. It combines an interactive district map, hourly heat simulation, capacity-constrained allocation, disruption scenarios, and a budget optimizer for temporary cooling centers.

Built for the **Climate Technology** track of BeyondTomorrow Summit Chapter 02.

![ShadeLine overview](docs/screenshots/overview.png)

## Features

- **Interactive map:** inspect neighborhood heat, select walking routes, close streets or bridges, and take cooling centers offline.
- **Hourly simulation:** view 24 hours of estimated demand, allocated places, and unmet need.
- **Two allocation policies:** give vulnerable residents greater weight or maximize overall coverage.
- **Accessibility and transport:** vulnerable residents use accessible centers only; optional shuttles extend their travel range.
- **Investment planner:** evaluate every affordable combination of six temporary cooling sites.
- **Transparent benchmark:** compare the optimized plan with sequential nearest-first allocation under identical constraints.
- **Local data and exports:** edit neighborhoods and centers, import/export validated JSON, download CSV, and print or download an action plan.
- **Offline support:** save scenarios on the device; a service worker caches the application after the first visit.
- **Optional forecast:** load a city's hourly weather forecast from [Open-Meteo](https://open-meteo.com/). The district geography remains unchanged.

## Run locally

No build step or runtime dependencies are required.

```bash
python3 -m http.server 8000
```

Open http://localhost:8000. Run the engine tests with Node.js 18 or later:

```bash
npm test
```

To deploy, publish the repository root with GitHub Pages. All asset paths are relative, so the app works under a project URL.

## Default demonstration

The default Westbridge district is **fictional**. At 15:00 in the peak heatwave scenario:

| Scenario | Demand | Residents allocated | Vulnerable residents allocated |
|---|---:|---:|---:|
| Nearest-first baseline | 1,096 | 730 | 353 of 685 |
| ShadeLine, vulnerable first | 1,096 | 730 | 560 of 685 |
| ShadeLine + recommended $6,000 deployment | 1,096 | 985 | 685 of 685 |

These figures demonstrate the model and are not field measurements.

## How it works

1. **Exposure:** local temperature adjusts the base weather for shade and urban heat. Heat index uses the [NOAA National Weather Service formula](https://www.wpc.ncep.noaa.gov/html/heatindex_equation.shtml).
2. **Demand:** a simplified linear function of heat index estimates cooling demand separately for vulnerable and other residents. The coefficients are configurable in `engine.js`.
3. **Routing:** Dijkstra's algorithm computes shortest paths over the 54-node street network, excluding closed streets. Walking speeds are 3.2 km/h for vulnerable residents and 4.8 km/h for others.
4. **Allocation:** minimum-cost maximum-benefit flow assigns residents to centers subject to demand, capacity, accessibility, and travel limits. A person is allocated only when doing so has positive benefit. The vulnerable-first policy assigns three times the service reward to vulnerable residents.
5. **Investment:** exhaustive enumeration checks up to 64 combinations of candidate sites for the selected hour.

```text
index.html       Application structure
styles.css       Responsive interface and print styles
engine.js        Data model, weather conversion, routing, optimization, validation
app.js           Map rendering and user interactions
sw.js            Offline application cache
tests/           Node.js engine tests
docs/            Example scenario, screenshots, and presentation
```

## Data, privacy, and limitations

- The included district, population, prices, and capacities are synthetic. See [the example scenario](docs/example-scenario.json).
- Imported scenarios must retain the template's identifiers and use the existing street grid. Supporting arbitrary real-world street networks is future work.
- Scenario imports and saved scenarios remain in the browser. The only external request occurs when the user loads a forecast; Open-Meteo then receives the selected city's coordinates and normal connection metadata.
- Demand is estimated as simultaneous cooling need for each hour. The model does not track individual movement between hours.
- The current shuttle option adds no separate operating cost or vehicle-capacity constraint.
- This is a decision-support prototype, not a medical prediction or an emergency alert service.

## Development disclosure

ShadeLine was developed with AI assistance. The application itself runs deterministic algorithms and does not call an AI service.

## License

[MIT](LICENSE). Weather data provided by Open-Meteo is subject to [its terms and license](https://open-meteo.com/en/terms) (CC BY 4.0).
