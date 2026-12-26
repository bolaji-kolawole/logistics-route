import { DeliveryRoute } from './sortRoute.js';

export type TravelMode = 'driving' | 'walking' | 'bicycling' | 'transit';

export interface GoogleMapsUrlOptions {
  /** Travel mode for navigation. Defaults to 'driving'. */
  travelMode?: TravelMode;
  /** If true, sets the final destination back to the pickup hub. Defaults to false. */
  returnToPickup?: boolean;
}

/**
 * Generates a clickable Google Maps multi-stop navigation URL from a DeliveryRoute.
 * Note: Google Maps URLs support up to 10 total stops on mobile (1 origin + 8 waypoints + 1 destination)
 * or up to 25 waypoints on desktop browsers.
 */
export function generateGoogleMapsUrl(
  route: DeliveryRoute,
  options: GoogleMapsUrlOptions = {}
): string {
  const { travelMode = 'driving', returnToPickup = false } = options;
  const origin = `${route.pickup.lat},${route.pickup.lon}`;

  if (route.stops.length === 0) {
    const searchUrl = new URL('https://google.com');
    searchUrl.searchParams.set('api', '1');
    searchUrl.searchParams.set('query', origin);
    return searchUrl.toString();
  }

  const dirUrl = new URL('https://google.com');
  dirUrl.searchParams.set('api', '1');
  dirUrl.searchParams.set('origin', origin);

  let destination: string;
  let waypointCoords: string[];

  if (returnToPickup) {
    destination = origin;
    waypointCoords = route.stops.map((stop) => `${stop.lat},${stop.lon}`);
  } else {
    const lastStop = route.stops[route.stops.length - 1];
    destination = `${lastStop.lat},${lastStop.lon}`;
    waypointCoords = route.stops
      .slice(0, -1)
      .map((stop) => `${stop.lat},${stop.lon}`);
  }

  dirUrl.searchParams.set('destination', destination);
  dirUrl.searchParams.set('travelmode', travelMode);

  if (waypointCoords.length > 0) {
    dirUrl.searchParams.set('waypoints', waypointCoords.join('|'));
  }

  return dirUrl.toString();
}
