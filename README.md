# logistics-route

A high-performance, zero-dependency TypeScript engine designed to estimate real-world logistics shipping distances and optimize multi-stop delivery sequences using OpenStreetMap coordinates.

By utilizing a native mathematical implementation of the Haversine formula combined with a standard **33% circuitry markup factor** and a **hybrid route optimizer** (Held-Karp exact solver + 2-Opt local search), this library provides reliable road distance approximations and optimal drop-off orders instantly—eliminating the need for expensive routing matrix APIs.

## 🚀 Key Features

* **Zero Production Dependencies**: Uses native trigonometric and dynamic programming algorithms to keep your production bundle lightweight.
* **Smart Circuitry Markup**: Automatically factors in a 33% overhead to convert straight-line calculations into practical, real-world driving kilometers.
* **Multi-Stop Route Optimization**: Automatically sequences 1 to 1,000+ drop-offs from a pickup hub using an exact Held-Karp solver for up to 15 stops and Nearest Neighbor + 2-Opt untangling for larger batches.
* **Built-in Address Resolution**: Out-of-the-box support for geocoding physical street addresses into geographical coordinates via the free, open-source OpenStreetMap Nominatim platform.
* **Fully Type-Safe**: Written completely in modern TypeScript with full ESM support.

## 📦 Installation

Install the library into your project workspace using your preferred package manager:

```bash
npm install logistics-route
```

## 🛠️ Usage Examples

### 1. Estimate Distance Using Lat/Lng Coordinates
If you already possess the GPS coordinates (Latitude and Longitude) for your fleet dispatch, use the core calculation engine directly:

```typescript
import { calculateLogisticsKm } from 'logistics-route';

// Example: London coordinates to Manchester coordinates
const originLat = 51.5074;
const originLng = -0.1278;
const destLat = 53.4808;
const destLng = -2.2426;

const routeKm = calculateLogisticsKm(originLat, originLng, destLat, destLng);

console.log(`Estimated Driving Distance: ${routeKm} km`);
// Output includes the 33% real-world road multiplier
```

### 2. Resolve Physical Addresses and Calculate Distance
Pass raw string addresses directly to resolve locations via OpenStreetMap and calculate your logistics metrics in a single async workflow:

```typescript
import { getRouteDistanceBetweenAddresses } from 'logistics-route';

async function processDelivery() {
  const routeData = await getRouteDistanceBetweenAddresses(
    'Paris, France',
    'Lyon, France'
  );

  if (routeData) {
    console.log(`From: ${routeData.originAddress}`);
    console.log(`To: ${routeData.destAddress}`);
    console.log(`Billed Logistics Distance: ${routeData.kilometers} km`);
  } else {
    console.log('Failed to resolve route addresses.');
  }
}

processDelivery();
```

### 3. Optimize Multi-Stop Delivery Routes (Coordinates)
Arrange 1 to many drop-off locations into the shortest sequential delivery order starting from a pickup hub, complete with leg-by-leg and cumulative road distance estimates:

```typescript
import { sortDeliveryRoute, Location } from 'logistics-route';

const pickupHub: Location = {
  address: 'Main Distribution Hub',
  lat: 6.5244,
  lon: 3.2661,
};

const dropOffs: Location[] = [
  { address: 'Stop A', lat: 6.5774, lon: 3.3212 },
  { address: 'Stop B', lat: 6.4664, lon: 3.2835 },
  { address: 'Stop C', lat: 6.4969, lon: 3.3539 },
];

const route = sortDeliveryRoute(pickupHub, dropOffs);

console.log(`Start: ${route.pickup.address}`);
route.stops.forEach((stop, index) => {
  console.log(
    `${index + 1}. ${stop.address} (+${stop.distanceFromPreviousKm} km | Total: ${stop.cumulativeDistanceKm} km)`
  );
});
console.log(`Total Estimated Road Distance: ${route.totalDistanceKm} km`);
```

### 4. Geocode and Optimize Multi-Stop Routes from Raw Addresses
Resolve a list of street addresses via OpenStreetMap and sort them into an optimal delivery route in one call:

```typescript
import { sortRouteFromAddresses } from 'logistics-route';

async function planDispatch() {
  const result = await sortRouteFromAddresses('Ijegun, Lagos', [
    'Festac Town, Lagos',
    'Surulere, Lagos',
    'Ikeja, Lagos',
  ]);

  if (!result) {
    console.log('Failed to resolve pickup address.');
    return;
  }

  console.log('Optimized Stops:', result.route.stops);
  console.log('Total Distance (km):', result.route.totalDistanceKm);

  if (result.failedAddresses.length > 0) {
    console.warn('Unresolved Addresses:', result.failedAddresses);
  }
}

planDispatch();
```

## ⚠️ OpenStreetMap Usage Policy Notice

When using address resolution tools (`getRouteDistanceBetweenAddresses` or `sortRouteFromAddresses`), this library communicates directly with the official OpenStreetMap Nominatim API public endpoints. To comply with their fair-use infrastructure policies, ensure your production application follows these constraints:

1. **Rate Limiting**: Limit your software execution wrappers to a maximum volume of **1 geocoding request per second** (especially when resolving multi-stop batches).
2. **User-Agent Config**: The core library provides a fallback User-Agent header, but caching frequently queried hubs is highly recommended to protect open infrastructure.

## Local Project Development

To contribute to this open-source project or run local verification checks against the mathematical algorithms, clone the repository and execute these pipelines:

```bash
# Clean install dev dependencies
npm ci

# Execute the native Jest test suite
npm run test

# Compile production targets into the dist folder
npm run build
```

## License

Distributed under the terms of the permissive **MIT License**. For complete visibility on legal software protections and developer usage allowances, review the [LICENSE](./LICENSE.md) file contained within this repository.