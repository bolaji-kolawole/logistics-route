import {
  calculateLogisticsKm,
  getRouteDistanceBetweenAddresses,
  sortDeliveryRoute,
  sortRouteFromAddresses,
  generateGoogleMapsUrl,
  Location,
  DeliveryRoute,
} from './index.js';
import { calculateHaversineKm } from './haversine.js';

// Mock the geocoder module to avoid real API network calls during automated testing
jest.mock('./geocoder.js', () => ({
  convertAddressToLatLng: jest.fn((address: string) => {
    if (address === 'Paris, France') {
      return Promise.resolve({ lat: 48.8566, lng: 2.3522, displayName: 'Paris, France' });
    }
    if (address === 'Lyon, France') {
      return Promise.resolve({ lat: 45.7640, lng: 4.8357, displayName: 'Lyon, France' });
    }
    if (address === 'Ijegun, Lagos') {
      return Promise.resolve({ lat: 6.5244, lng: 3.2661, displayName: 'Ijegun, Lagos' });
    }
    if (address === 'Festac Town, Lagos') {
      return Promise.resolve({ lat: 6.4664, lng: 3.2835, displayName: 'Festac Town, Lagos' });
    }
    if (address === 'Surulere, Lagos') {
      return Promise.resolve({ lat: 6.4969, lng: 3.3539, displayName: 'Surulere, Lagos' });
    }
    return Promise.resolve(null);
  }),
}));

describe('Logistics Engine Core Tests', () => {
  const pickupHub: Location = {
    address: 'Pickup Hub: Ijegun, Lagos',
    lat: 6.5244,
    lon: 3.2661,
  };

  describe('calculateHaversineKm (Native Math)', () => {
    it('should return 0 when computing distance to the exact same point', () => {
      const distance = calculateHaversineKm(40.7128, -74.0060, 40.7128, -74.0060);
      expect(distance).toBe(0);
    });

    it('should correctly approximate known earth distances (e.g., NY to LA ~3936 km)', () => {
      const nyLat = 40.7128;
      const nyLng = -74.0060;
      const laLat = 34.0522;
      const laLng = -118.2437;

      const distance = calculateHaversineKm(nyLat, nyLng, laLat, laLng);

      // Verification: Check if within a reasonable mathematical margin of 3936 km
      expect(distance).toBeGreaterThan(3900);
      expect(distance).toBeLessThan(4000);
    });
  });

  describe('calculateLogisticsKm (Haversine + 33%)', () => {
    it('should apply the 33% markup factor correctly', () => {
      const lat1 = 51.5074; // London
      const lng1 = -0.1278;
      const lat2 = 48.8566; // Paris
      const lng2 = 2.3522;

      const baselineStraightLine = calculateHaversineKm(lat1, lng1, lat2, lng2);
      const logisticsDistance = calculateLogisticsKm(lat1, lng1, lat2, lng2);

      const expectedCalculation = Math.round(baselineStraightLine * 1.33 * 100) / 100;
      expect(logisticsDistance).toBe(expectedCalculation);
    });
  });

  describe('getRouteDistanceBetweenAddresses (Integration flow)', () => {
    it('should fetch coordinates and return full route details for found addresses', async () => {
      const result = await getRouteDistanceBetweenAddresses('Paris, France', 'Lyon, France');

      expect(result).not.toBeNull();
      expect(result?.originAddress).toBe('Paris, France');
      expect(result?.destAddress).toBe('Lyon, France');
      expect(result?.kilometers).toBeGreaterThan(0);
    });

    it('should return null smoothly if an address cannot be resolved', async () => {
      const result = await getRouteDistanceBetweenAddresses('Unknown Place Anywhere', 'Lyon, France');
      expect(result).toBeNull();
    });
  });

  describe('sortDeliveryRoute (Coordinate Route Optimizer)', () => {
    it('should handle an empty drop-off list safely', () => {
      const route = sortDeliveryRoute(pickupHub, []);
      expect(route.pickup).toEqual(pickupHub);
      expect(route.stops).toEqual([]);
      expect(route.totalDistanceKm).toBe(0);
    });

    it('should handle a single drop-off location accurately', () => {
      const dropOffs: Location[] = [
        { address: 'Festac Town, Lagos', lat: 6.4664, lon: 3.2835 },
      ];

      const route = sortDeliveryRoute(pickupHub, dropOffs);
      const expectedKm = calculateLogisticsKm(
        pickupHub.lat,
        pickupHub.lon,
        dropOffs[0].lat,
        dropOffs[0].lon
      );

      expect(route.stops).toHaveLength(1);
      expect(route.stops[0].address).toBe('Festac Town, Lagos');
      expect(route.stops[0].distanceFromPreviousKm).toBe(expectedKm);
      expect(route.totalDistanceKm).toBe(expectedKm);
    });

    it('should eliminate backtracking across multi-stop routes (Held-Karp exact solver)', () => {
      const dropOffs: Location[] = [
        { address: 'Ikotun Market, Alimosho', lat: 6.5484, lon: 3.2649 },
        { address: 'Murtala Muhammed Airport, Ikeja', lat: 6.5774, lon: 3.3212 },
        { address: 'Festac Town, Lagos', lat: 6.4664, lon: 3.2835 },
        { address: 'Surulere, Lagos', lat: 6.4969, lon: 3.3539 },
        { address: 'Yaba Tech, Yaba', lat: 6.5177, lon: 3.3742 },
        { address: 'Victoria Island, Lagos', lat: 6.4281, lon: 3.4219 },
        { address: 'Lekki Phase 1, Lagos', lat: 6.4478, lon: 3.4723 },
        { address: 'Ajah, Lagos', lat: 6.4698, lon: 3.5852 },
        { address: 'Apapa Port, Lagos', lat: 6.4488, lon: 3.3590 },
        { address: 'Maryland Mall, Ikeja', lat: 6.5761, lon: 3.3647 },
      ];

      const route = sortDeliveryRoute(pickupHub, dropOffs);

      expect(route.stops).toHaveLength(10);
      expect(route.stops[5].address).toBe('Festac Town, Lagos');
      expect(route.stops[9].address).toBe('Ajah, Lagos');

      const lastStop = route.stops[route.stops.length - 1];
      expect(lastStop.cumulativeDistanceKm).toBe(route.totalDistanceKm);
    });

    it('should scale to 16+ stops using the 2-Opt heuristic solver', () => {
      const largeBatch: Location[] = Array.from({ length: 18 }, (_, i) => ({
        address: `Stop ${i + 1}`,
        lat: 6.45 + i * 0.01,
        lon: 3.25 + (i % 4) * 0.03,
      }));

      const route = sortDeliveryRoute(pickupHub, largeBatch);

      expect(route.stops).toHaveLength(18);
      expect(route.totalDistanceKm).toBeGreaterThan(0);
    });
  });

  describe('sortRouteFromAddresses (Geocoding + Route Optimization)', () => {
    it('should geocode valid addresses, sort the route, and track failed addresses', async () => {
      const result = await sortRouteFromAddresses('Ijegun, Lagos', [
        'Surulere, Lagos',
        'Unknown Address 999',
        'Festac Town, Lagos',
      ]);

      expect(result).not.toBeNull();
      expect(result?.route.pickup.address).toBe('Ijegun, Lagos');
      expect(result?.route.stops).toHaveLength(2);
      expect(result?.route.stops[0].address).toBe('Festac Town, Lagos');
      expect(result?.route.stops[1].address).toBe('Surulere, Lagos');
      expect(result?.failedAddresses).toEqual(['Unknown Address 999']);
    });

    it('should return null if the pickup address fails to geocode', async () => {
      const result = await sortRouteFromAddresses('Unknown Hub', ['Festac Town, Lagos']);
      expect(result).toBeNull();
    });
  });

  describe('generateGoogleMapsUrl', () => {
    const sampleRoute: DeliveryRoute = {
      pickup: { address: 'Ijegun Hub', lat: 6.5244, lon: 3.2661 },
      stops: [
        {
          address: 'Festac Town',
          lat: 6.4664,
          lon: 3.2835,
          distanceFromPreviousKm: 8.95,
          cumulativeDistanceKm: 8.95,
        },
        {
          address: 'Surulere',
          lat: 6.4969,
          lon: 3.3539,
          distanceFromPreviousKm: 11.29,
          cumulativeDistanceKm: 20.24,
        },
        {
          address: 'Victoria Island',
          lat: 6.4281,
          lon: 3.4219,
          distanceFromPreviousKm: 14.3,
          cumulativeDistanceKm: 34.54,
        },
      ],
      totalDistanceKm: 34.54,
    };

        it('should generate a search pin URL when stops array is empty', () => {
      const emptyRoute: DeliveryRoute = {
        pickup: pickupHub,
        stops: [],
        totalDistanceKm: 0,
      };

      const url = generateGoogleMapsUrl(emptyRoute);
      const parsed = new URL(url);

      expect(parsed.origin).toBe('https://google.com');
      expect(parsed.pathname).toBe('/');
      expect(parsed.searchParams.get('api')).toBe('1');
      expect(parsed.searchParams.get('query')).toBe(`${pickupHub.lat},${pickupHub.lon}`);
    });

    it('should generate a valid one-way multi-stop directions URL by default', () => {
      const url = generateGoogleMapsUrl(sampleRoute);
      const parsed = new URL(url);

      expect(parsed.origin).toBe('https://google.com');
      expect(parsed.pathname).toBe('/');
      expect(parsed.searchParams.get('api')).toBe('1');
      expect(parsed.searchParams.get('origin')).toBe('6.5244,3.2661');
      expect(parsed.searchParams.get('destination')).toBe('6.4281,3.4219');
      expect(parsed.searchParams.get('waypoints')).toBe('6.4664,3.2835|6.4969,3.3539');
      expect(parsed.searchParams.get('travelmode')).toBe('driving');
    });


    it('should omit waypoints when there is only 1 drop-off stop', () => {
      const oneStopRoute: DeliveryRoute = {
        pickup: sampleRoute.pickup,
        stops: [sampleRoute.stops[0]],
        totalDistanceKm: 8.95,
      };

      const url = generateGoogleMapsUrl(oneStopRoute);
      const parsed = new URL(url);

      expect(parsed.searchParams.get('origin')).toBe('6.5244,3.2661');
      expect(parsed.searchParams.get('destination')).toBe('6.4664,3.2835');
      expect(parsed.searchParams.has('waypoints')).toBe(false);
    });

    it('should set destination back to pickup hub when returnToPickup is true', () => {
      const url = generateGoogleMapsUrl(sampleRoute, {
        returnToPickup: true,
        travelMode: 'bicycling',
      });
      const parsed = new URL(url);

      expect(parsed.searchParams.get('origin')).toBe('6.5244,3.2661');
      expect(parsed.searchParams.get('destination')).toBe('6.5244,3.2661');
      expect(parsed.searchParams.get('waypoints')).toBe(
        '6.4664,3.2835|6.4969,3.3539|6.4281,3.4219'
      );
      expect(parsed.searchParams.get('travelmode')).toBe('bicycling');
    });
  });
});
