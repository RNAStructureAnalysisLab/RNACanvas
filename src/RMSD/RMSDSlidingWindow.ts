/**
 * Copyright (c) 2025 RNA3DS Lab CSUMB.
 * @author Sameer Dingore <sdingore@csumb.edu>
 * @author Shahidul Islam <sislam@csumb.edu>
 */

import { rotateAllPoints } from './RotateAtoms';
import { Motif } from '@/src/3D';
import { Vec3 } from '@/src/Math';

export interface SlidingWindowRange {
  start: number;
  length: number;
}

export interface SlidingWindowMatch {
  rmsd: number;
  coordinates1Range: SlidingWindowRange;
  coordinates2Range: SlidingWindowRange;
  /** Original C1' coordinate indices included in the winning window (set when a mask is used). */
  coordinates1Indices?: number[];
  coordinates2Indices?: number[];
}

export function pickAllowedCoordinates(
  coordinates: Vec3[],
  allowedIndices?: number[],
): { coordinates: Vec3[]; indexMap: number[] } {
  if (!allowedIndices || allowedIndices.length === 0) {
    return {
      coordinates,
      indexMap: coordinates.map((_, index) => index),
    };
  }
  const picked: Vec3[] = [];
  const indexMap: number[] = [];
  allowedIndices.forEach((index) => {
    const coordinate = coordinates[index];
    if (!coordinate) return;
    picked.push(coordinate);
    indexMap.push(index);
  });
  return { coordinates: picked, indexMap };
}

function mapFilteredWindowToOriginal(
  range: SlidingWindowRange,
  indexMap: number[],
): { range: SlidingWindowRange; indices: number[] } {
  if (range.length <= 0 || indexMap.length === 0) {
    return { range: { start: 0, length: 0 }, indices: [] };
  }
  const indices = indexMap.slice(range.start, range.start + range.length);
  const start = indices[0] ?? 0;
  const end = indices[indices.length - 1] ?? start;
  return {
    range: { start, length: end - start + 1 },
    indices,
  };
}

function centerCoordinates(coordinates: Vec3[]): Vec3[] {
  if (coordinates.length === 0) return [];
  const centroid = coordinates.reduce(
    (sum, point) => ({
      x: sum.x + point.x,
      y: sum.y + point.y,
      z: sum.z + point.z,
    }),
    { x: 0, y: 0, z: 0 },
  );
  centroid.x /= coordinates.length;
  centroid.y /= coordinates.length;
  centroid.z /= coordinates.length;
  return coordinates.map(
    (point) => new Vec3(
      point.x - centroid.x,
      point.y - centroid.y,
      point.z - centroid.z,
    ),
  );
}

/**
 * Calculates the RMSD between two arrays of vector points
 * @param coordinates1 An array of Vector3 coordinates
 * @param coordinates2 An array of Vector3 coordinates
 * @returns The RMSD score of the two coordinate arrays
 */
export function getRMSD(coordinates1: Vec3[], coordinates2: Vec3[]): number;

/**
 * Calculates the RMSD score between the two motifs
 * @param motif1 A Motif object
 * @param motif2 A Motif object
 * @returns The RMSD score of the motifs
 */
export function getRMSD(motif1: Motif, motif2: Motif): number;

export function getRMSD(a: any, b: any): number {
    let newCoords1: Vec3[];
    let newCoords2: Vec3[];
    if (!(Array.isArray(a) || Array.isArray(b))) {
      if (a instanceof Motif && b instanceof Motif) {
        newCoords1 = rotateAllPoints(a.userData.atomInfo, a.quat);
        newCoords2 = rotateAllPoints(b.userData.atomInfo, b.quat);
        return calculateRMSDSlide(newCoords1, newCoords2); // Call slide RMSD for motifs, because they may be uneven lengths
      } else {
        return -1;
      }
    } else if (a.every((item: any) => item instanceof Vec3)) {
      newCoords1 = a;
      newCoords2 = b;
    } else {
      return -1;
    }
    // Calculate squared distances
    const squaredDistances = newCoords1.reduce((sum: number, coord1: Vec3, index: number) => {
      const coord2 = newCoords2[index];
      const distanceSquared =
        (coord1.x - coord2.x) ** 2 + (coord1.y - coord2.y) ** 2 + (coord1.z - coord2.z) ** 2;

      return sum + distanceSquared;
    }, 0);

    // Calculate mean squared distance
    const minLength = newCoords1.length;
    const meanSquaredDistance = squaredDistances / minLength;

    // Calculate RMSD
    return Math.sqrt(meanSquaredDistance);
}

/**
 * Finds the same best contiguous overlap used by calculateRMSDSlide, while
 * retaining the coordinate ranges needed to explain the score in a renderer.
 */
export function findRMSDSlidingWindow(
  coordinates1: Vec3[],
  coordinates2: Vec3[],
  allowedIndices1?: number[],
  allowedIndices2?: number[],
): SlidingWindowMatch {
    try {
      const picked1 = pickAllowedCoordinates(coordinates1, allowedIndices1);
      const picked2 = pickAllowedCoordinates(coordinates2, allowedIndices2);
      coordinates1 = picked1.coordinates;
      coordinates2 = picked2.coordinates;
      const indexMap1 = picked1.indexMap;
      const indexMap2 = picked2.indexMap;
      const usesMask = Boolean(
        (allowedIndices1 && allowedIndices1.length > 0)
        || (allowedIndices2 && allowedIndices2.length > 0),
      );

      const minLength = Math.min(coordinates1.length, coordinates2.length);
      const coordinates1IsSmall = minLength === coordinates1.length;
      const smallObj = coordinates1IsSmall ? coordinates1 : coordinates2;
      const largeObj = coordinates1IsSmall ? coordinates2 : coordinates1;
      const iterations = largeObj.length - smallObj.length + 1;

      if (minLength === 0) {
        return {
          rmsd: 1000,
          coordinates1Range: { start: 0, length: 0 },
          coordinates2Range: { start: 0, length: 0 },
        };
      }

      const trimmedCoordinates1 = usesMask
        ? centerCoordinates(smallObj.slice(0, minLength))
        : smallObj.slice(0, minLength);
      let minRMSD = Number.POSITIVE_INFINITY;
      let bestStartPosition = 0;

      for (let startPosition = 0; startPosition < iterations; startPosition += 1) {
        const candidateCoordinates2 = largeObj.slice(startPosition, startPosition + minLength);
        const trimmedCoordinates2 = usesMask
          ? centerCoordinates(candidateCoordinates2)
          : candidateCoordinates2;
        const rmsd = getRMSD(trimmedCoordinates1, trimmedCoordinates2);

        if (rmsd < minRMSD) {
          minRMSD = rmsd;
          bestStartPosition = startPosition;
        }
      }
      const filteredRange1: SlidingWindowRange = {
        start: coordinates1IsSmall ? 0 : bestStartPosition,
        length: minLength,
      };
      const filteredRange2: SlidingWindowRange = {
        start: coordinates1IsSmall ? bestStartPosition : 0,
        length: minLength,
      };

      if (!usesMask) {
        return {
          rmsd: minRMSD,
          coordinates1Range: filteredRange1,
          coordinates2Range: filteredRange2,
        };
      }

      const mapped1 = mapFilteredWindowToOriginal(filteredRange1, indexMap1);
      const mapped2 = mapFilteredWindowToOriginal(filteredRange2, indexMap2);
      return {
        rmsd: minRMSD,
        coordinates1Range: mapped1.range,
        coordinates2Range: mapped2.range,
        coordinates1Indices: mapped1.indices,
        coordinates2Indices: mapped2.indices,
      };
    } catch (error) {
      throw new Error('Error in RMSD calculation');
    }
}

// Temporary solution must be replaced with alignment or user-defined nucleotide input.
export function calculateRMSDSlide(coordinates1: Vec3[], coordinates2: Vec3[]): number {
  return findRMSDSlidingWindow(coordinates1, coordinates2).rmsd;
}
