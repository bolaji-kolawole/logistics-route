import { calculateHaversineKm } from "./haversine.js";

export interface Location {
    address: string;
    lat: number;
    lon: number;
}

export interface OptimizedStop extends Location {
    distanceFromPreviousKm: number;
    cumulativeDistanceKm: number;
}

export interface DeliveryRoute {
    pickup: Location;
    stops: OptimizedStop[];
    totalDistanceKm: number;
}

const EXACT_SOLVER_LIMIT = 15;

export function sortRoute(
    pickupPoint: Location,
    dropOffs: Location[]
): DeliveryRoute {
    const n = dropOffs.length;

    if (n === 0) {
        return { pickup: pickupPoint, stops: [], totalDistanceKm: 0 };
    }

    // Index 0 is pickupPoint; indices 1..n are the drop-off stops
    const allNodes: Location[] = [pickupPoint, ...dropOffs];
    const totalNodes = allNodes.length;

    // 1. Precompute distance matrix between all pairs
    const dist: number[][] = Array.from({ length: totalNodes }, (_, i) =>
        Array.from({ length: totalNodes }, (_, j) =>
            i === j
                ? 0
                : calculateHaversineKm(
                    allNodes[i].lat,
                    allNodes[i].lon,
                    allNodes[j].lat,
                    allNodes[j].lon
                )
        )
    );

    // 2. Choose optimal algorithm based on stop count
    const orderedStopIndices: number[] =
        n <= EXACT_SOLVER_LIMIT
            ? solveHeldKarp(n, dist)
            : solveNearestNeighborWith2Opt(n, dist);

    // 3. Format the final output
    let prevNodeIndex = 0;
    let cumulativeKm = 0;
    let exactTotalKm = 0;

    const optimizedStops: OptimizedStop[] = orderedStopIndices.map((stopIdx) => {
        const nodeIndex = stopIdx + 1;
        const rawLegKm = dist[prevNodeIndex][nodeIndex];
        exactTotalKm += rawLegKm;

        const legKm = Number(rawLegKm.toFixed(2));
        cumulativeKm = Number((cumulativeKm + legKm).toFixed(2));
        prevNodeIndex = nodeIndex;

        return {
            ...dropOffs[stopIdx],
            distanceFromPreviousKm: legKm,
            cumulativeDistanceKm: cumulativeKm,
        };
    });

    return {
        pickup: pickupPoint,
        stops: optimizedStops,
        totalDistanceKm: Number(exactTotalKm.toFixed(2)),
    };
}

/**
 * Exact solver for <= 15 stops using Held-Karp dynamic programming.
 * Returns 0-based indices referencing the `dropOffs` array.
 */
function solveHeldKarp(n: number, dist: number[][]): number[] {
    const numMasks = 1 << n;
    const dp: number[][] = Array.from({ length: numMasks }, () =>
        Array<number>(n).fill(Infinity)
    );
    const parent: number[][] = Array.from({ length: numMasks }, () =>
        Array<number>(n).fill(-1)
    );

    for (let i = 0; i < n; i++) {
        dp[1 << i][i] = dist[0][i + 1];
    }

    for (let mask = 1; mask < numMasks; mask++) {
        for (let last = 0; last < n; last++) {
            if (!(mask & (1 << last)) || dp[mask][last] === Infinity) continue;

            for (let next = 0; next < n; next++) {
                if (mask & (1 << next)) continue;

                const nextMask = mask | (1 << next);
                const newDist = dp[mask][last] + dist[last + 1][next + 1];

                if (newDist < dp[nextMask][next]) {
                    dp[nextMask][next] = newDist;
                    parent[nextMask][next] = last;
                }
            }
        }
    }

    const fullMask = numMasks - 1;
    let minTotalDist = Infinity;
    let lastStop = -1;

    for (let i = 0; i < n; i++) {
        if (dp[fullMask][i] < minTotalDist) {
            minTotalDist = dp[fullMask][i];
            lastStop = i;
        }
    }

    const orderedIndices: number[] = [];
    let currMask = fullMask;
    let currStop = lastStop;

    while (currStop !== -1) {
        orderedIndices.push(currStop);
        const prevStop = parent[currMask][currStop];
        currMask ^= 1 << currStop;
        currStop = prevStop;
    }

    return orderedIndices.reverse();
}

/**
 * Fast heuristic solver for 16+ stops: builds an initial route with
 * Nearest Neighbor, then untangles crossings using 2-Opt swaps.
 * Returns 0-based indices referencing the `dropOffs` array.
 */
function solveNearestNeighborWith2Opt(n: number, dist: number[][]): number[] {
    // Step A: Nearest Neighbor initial route (using 1-based node indices)
    const unvisited = new Set<number>(Array.from({ length: n }, (_, i) => i + 1));
    const route: number[] = [];
    let currentNode = 0;

    while (unvisited.size > 0) {
        let nearestNode = -1;
        let shortestDist = Infinity;

        for (const candidate of unvisited) {
            if (dist[currentNode][candidate] < shortestDist) {
                shortestDist = dist[currentNode][candidate];
                nearestNode = candidate;
            }
        }

        route.push(nearestNode);
        unvisited.delete(nearestNode);
        currentNode = nearestNode;
    }

    // Step B: 2-Opt local search to eliminate backtracking/crossings
    let improved = true;
    while (improved) {
        improved = false;

        for (let i = 0; i < route.length - 1; i++) {
            for (let k = i + 1; k < route.length; k++) {
                const prevNode = i === 0 ? 0 : route[i - 1];
                const nextNode = k === route.length - 1 ? null : route[k + 1];

                // Current edges: (prevNode -> route[i]) and (route[k] -> nextNode)
                const currentDist =
                    dist[prevNode][route[i]] +
                    (nextNode !== null ? dist[route[k]][nextNode] : 0);

                // Swapped edges: (prevNode -> route[k]) and (route[i] -> nextNode)
                const newDist =
                    dist[prevNode][route[k]] +
                    (nextNode !== null ? dist[route[i]][nextNode] : 0);

                if (newDist + 1e-9 < currentDist) {
                    // Reverse the segment between i and k
                    const reversedSegment = route.slice(i, k + 1).reverse();
                    route.splice(i, k - i + 1, ...reversedSegment);
                    improved = true;
                }
            }
        }
    }

    // Convert 1-based node indices back to 0-based `dropOffs` indices
    return route.map((nodeIdx) => nodeIdx - 1);
}
