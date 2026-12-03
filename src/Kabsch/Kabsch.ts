/**
 * Copyright (c) 2025 RNA3DS Lab CSUMB.
 * @author Sameer Dingore <sdingore@csumb.edu>
 * @author Judah Silva <jusilva@csumb.edu>
 */

import numeric from 'numeric';
import {
  pickAllowedCoordinates,
  rotateAllPoints,
  getRMSD,
  SlidingWindowRange,
} from '@/src/RMSD';
import { Motif } from '@/src/3D';
import { Quat, Vec3, Matrix4 } from '@/src/Math';

type Matrix = number[][];

export interface KabschSlidingWindowResult {
  matrix: number[][];
  rmsd: number;
  coordinates1Range: SlidingWindowRange;
  coordinates2Range: SlidingWindowRange;
  coordinates1Indices?: number[];
  coordinates2Indices?: number[];
}

function dot(matrix1: Matrix, matrix2: Matrix): Matrix {
  const result: Matrix = [];
  for (let i = 0; i < matrix1.length; i += 1) {
    result[i] = [];
    for (let j = 0; j < 3; j += 1) {
      result[i][j] = 0;
      for (let k = 0; k < matrix1[0].length; k += 1) {
        result[i][j] +=
          matrix1[i][k] * matrix2[k][j];
      }
    }
  }

  return result;
}

/**
 * @param coordinates1 N x 3 array of coordinates for first object
 * @param coordinates2 N x 3 array of coordinates for second object
 */

function calculateKabsch(coordinates1: Vec3[],
  coordinates2: Vec3[]): number[][] {
    try {
      //convert coordinates2 to number[][]
      const convertedCoordinates1: Matrix = [];
      for (let i = 0; i < coordinates1.length; i += 1) {
          convertedCoordinates1.push([coordinates1[i].x, coordinates1[i].y, coordinates1[i].z]);
      }

      // convert coordinates2 to number[][]
      const convertedCoordinates2: Matrix = [];
      for (let i = 0; i < coordinates2.length; i += 1) {
          convertedCoordinates2.push([coordinates2[i].x, coordinates2[i].y, coordinates2[i].z]);
      }

      // compute covariance matrix
      // 3 x N matrix times N x 3 matrix
      const covarianceMatrix: Matrix =
        dot(numeric.transpose(convertedCoordinates1), convertedCoordinates2);

      const { U, V } = numeric.svd(covarianceMatrix);

      // const fix: Matrix = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      // fix[2][2] = numeric.det(V) * numeric.det(U) < 0 ? -1 : 1;

      // const rotationMatrix: Matrix = dot(U, dot(fix, numeric.transpose(V)));
      let rotationMatrix: Matrix = numeric.dot(V, numeric.transpose(U)) as Matrix;

      // const fix = [1, 1, 1];
      if (numeric.det(rotationMatrix) < 0) {
        V[2] = V[2].map((val: number) => -val);
        rotationMatrix = dot(V, numeric.transpose(U));
      }

      // console.log(rotationMatrix);
      return rotationMatrix;
    } catch (error) {
      // console.log(error);
      throw new Error('error');
    }
}

function getKabschCoords(coordinates2: Vec3[], mat: number[][]) {
  const flatMatrix = mat.flat();
  // console.log('flatMatrix: ', flatMatrix);
  const newMat4 = new Matrix4().fromArray(flatMatrix);
  // Problem could be here
  const quat = new Quat().setFromMatrix(newMat4);
  // console.log('rotationMatrix: ', newMat4);

  return rotateAllPoints(coordinates2, quat);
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

function updateCoords(motif1: Motif, motif2: Motif) {
  const rotatedCoords: Vec3[][] = [];
  rotatedCoords.push(rotateAllPoints(motif1.userData.atomInfo, motif1.quat));
  rotatedCoords.push(rotateAllPoints(motif2.userData.atomInfo, motif2.quat));

  // rotatedCoords.push(motif1.userData.atomInfo.slice());
  // rotatedCoords.push(motif2.userData.atomInfo.slice());

  return rotatedCoords;
}

// maybe change which coordinates the rotation is applied on?
// https://onlinelibrary.wiley.com/doi/10.1002/jcc.20110  <- read this

/**
 * @param motif1 The motif to rotate to
 * @param motif2 The motif that will be rotated
 * @returns An object with the best rotation matrix and best rmsd
 */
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

export function kabschSlidingWindow(
  motif1: Motif,
  motif2: Motif,
  allowedIndices1?: number[],
  allowedIndices2?: number[],
): KabschSlidingWindowResult {
  try {
    // rotate the atomInfo for both motifs
    const rotatedCoords = updateCoords(motif1, motif2);
    const picked1 = pickAllowedCoordinates(rotatedCoords[0], allowedIndices1);
    const picked2 = pickAllowedCoordinates(rotatedCoords[1], allowedIndices2);
    const coordinates1 = picked1.coordinates;
    const coordinates2 = picked2.coordinates;
    const indexMap1 = picked1.indexMap;
    const indexMap2 = picked2.indexMap;
    const usesMask = Boolean(
      (allowedIndices1 && allowedIndices1.length > 0)
      || (allowedIndices2 && allowedIndices2.length > 0),
    );

    // Find the smallest size of coordinates
    const minLength = Math.min(coordinates1.length, coordinates2.length);
    const coordinates1IsSmall = minLength === coordinates1.length;
    const smallObj = coordinates1IsSmall ? coordinates1 : coordinates2;
    const largeObj = coordinates1IsSmall ? coordinates2 : coordinates1;
    const iterations = largeObj.length - smallObj.length + 1;

    if (minLength === 0) {
      return {
        matrix: [],
        rmsd: 1000,
        coordinates1Range: { start: 0, length: 0 },
        coordinates2Range: { start: 0, length: 0 },
      };
    }

    let minRMSD = Number.POSITIVE_INFINITY;
    let bestRotation: number[][] = [];
    let bestStartPosition = 0;
    // console.log('smallObj: ', trimmedCoordinates1);

    for (let startPosition = 0; startPosition < iterations; startPosition += 1) {
      // RMSD is a shape comparison: remove translation before finding the
      // optimal rotation. Atom coordinates in enriched meshes retain their
      // source structure origin, so comparing them without centering produces
      // very large scores for otherwise similar motifs.
      const trimmedCoordinates1 = centerCoordinates(smallObj.slice(0, minLength));
      const trimmedCoordinates2 = centerCoordinates(
        largeObj.slice(startPosition, startPosition + minLength),
      );

      const optimalRotation = calculateKabsch(trimmedCoordinates1, trimmedCoordinates2);
      const kabschPoints = getKabschCoords(trimmedCoordinates2, optimalRotation);
      const rmsd = getRMSD(trimmedCoordinates1, kabschPoints);

      // console.log(trimmedCoordinates1, kabschPoints);
      // console.log(startPosition);

      // console.log(rmsd);
      if (rmsd < minRMSD) {
        minRMSD = rmsd;
        bestRotation = optimalRotation;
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
        matrix: bestRotation,
        rmsd: minRMSD,
        coordinates1Range: filteredRange1,
        coordinates2Range: filteredRange2,
      };
    }

    const mapped1 = mapFilteredWindowToOriginal(filteredRange1, indexMap1);
    const mapped2 = mapFilteredWindowToOriginal(filteredRange2, indexMap2);
    return {
      matrix: bestRotation,
      rmsd: minRMSD,
      coordinates1Range: mapped1.range,
      coordinates2Range: mapped2.range,
      coordinates1Indices: mapped1.indices,
      coordinates2Indices: mapped2.indices,
    };
  } catch (error) {
    throw new Error(`Error in Kabsch calculation between motifs ${motif1.uuid} and ${motif2.uuid}.`);
  }
}

export function calculateAllKabschRMSD(
  motifMeshArray: Motif[],
  allowedIndicesByMotifId?: Record<string, number[]>,
): number[][] {
  const res: number[][] = [];
  for (let i = 0; i < motifMeshArray.length; i += 1) {
    res.push([]);
    for (let j = 0; j < motifMeshArray.length; j += 1) {
      res[i].push(0);
    }
  }

  for (let i = 0; i < motifMeshArray.length - 1; i += 1) {
    for (let j = i + 1; j < motifMeshArray.length; j += 1) {
      const motif1 = motifMeshArray[i];
      const motif2 = motifMeshArray[j];
      const { rmsd } = kabschSlidingWindow(
        motif1,
        motif2,
        allowedIndicesByMotifId?.[motif1.uuid],
        allowedIndicesByMotifId?.[motif2.uuid],
      );
      res[i][j] = rmsd;
      res[j][i] = rmsd;
    }
  }

  return res;
}
