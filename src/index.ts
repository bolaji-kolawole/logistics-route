import { convertAddressToLatLng, LrGeocodeResult } from './geocoder.js';
import { calculateHaversineKm } from './haversine.js';
import { sortRoute as computeSortedRoute, Location, DeliveryRoute, OptimizedStop } from './sortRoute.js';
import { generateGoogleMapsUrl } from './sortRouteUrl.js'

export { convertAddressToLatLng, LrGeocodeResult, calculateHaversineKm, Location, DeliveryRoute, OptimizedStop, generateGoogleMapsUrl };
/**
 * Calculates straight-line distance using the native Haversine module
 * and scales it by 33% to estimate actual road infrastructure routing.
 */
export function calculateLogisticsKm(
  startLat: number,
  startLng: number,
  endLat: number,
  endLng: number
): number {
  // Call your native math function
  const straightLineKm = calculateHaversineKm(startLat, startLng, endLat, endLng);

  // Apply the 33% logistics circuitry multiplier
  const estimatedRoadKm = straightLineKm * 1.33;

  // Round cleanly to 2 decimal points
  return Math.round(estimatedRoadKm * 100) / 100;
}

export async function getRouteDistanceBetweenAddresses(
  origin: string,
  destination: string
): Promise<{ originAddress: string; destAddress: string; kilometers: number } | null> {
  const fromPlace = await convertAddressToLatLng(origin);
  const toPlace = await convertAddressToLatLng(destination);

  if (!fromPlace || !toPlace) return null;

  const kilometers = calculateLogisticsKm(fromPlace.lat, fromPlace.lng, toPlace.lat, toPlace.lng);

  return {
    originAddress: fromPlace.displayName,
    destAddress: toPlace.displayName,
    kilometers
  };
}

export function sortDeliveryRoute(
  pickupPoint: Location,
  dropOffs: Location[]
): DeliveryRoute {
  const rawRoute = computeSortedRoute(pickupPoint, dropOffs);

  let cumulativeRoadKm = 0;
  const adjustedStops: OptimizedStop[] = rawRoute.stops.map((stop) => {
    const roadLegKm = Math.round(stop.distanceFromPreviousKm * 1.33 * 100) / 100;
    cumulativeRoadKm = Math.round((cumulativeRoadKm + roadLegKm) * 100) / 100;

    return {
      ...stop,
      distanceFromPreviousKm: roadLegKm,
      cumulativeDistanceKm: cumulativeRoadKm,
    };
  });

  return {
    pickup: rawRoute.pickup,
    stops: adjustedStops,
    totalDistanceKm: cumulativeRoadKm,
  };
}

export async function sortRouteFromAddresses(
  pickupAddress: string,
  dropOffAddresses: string[]
): Promise<{ route: DeliveryRoute; failedAddresses: string[] } | null> {
  const pickupGeo = await convertAddressToLatLng(pickupAddress);
  if (!pickupGeo) return null;

  const pickupLocation: Location = {
    address: pickupGeo.displayName,
    lat: pickupGeo.lat,
    lon: pickupGeo.lng, // Maps `lng` from geocoder to `lon` for sortRoute
  };

  const validDropOffs: Location[] = [];
  const failedAddresses: string[] = [];

  for (const addr of dropOffAddresses) {
    const geo = await convertAddressToLatLng(addr);
    if (geo) {
      validDropOffs.push({
        address: geo.displayName,
        lat: geo.lat,
        lon: geo.lng,
      });
    } else {
      failedAddresses.push(addr);
    }
  }

  const route = sortDeliveryRoute(pickupLocation, validDropOffs);

  return {
    route,
    failedAddresses,
  };
}