/**
 * Copyright (c) 2025 RNA3DS Lab CSUMB.
 * @author Judah Silva <jusilva@csumb.edu>
 */

import { rotateAllPoints } from './RotateAtoms';
import { calculateRMSDSlide, findRMSDSlidingWindow, SlidingWindowRange } from './RMSDSlidingWindow';
import { Motif } from '@/src/3D';
import { ScoreInfo } from '@/src/Canvas';
import { Vec3 } from '@/src/Math';

export interface WindowedScoreInfo extends ScoreInfo {
  selWindow: SlidingWindowRange;
  refWindow: SlidingWindowRange;
  selWindowIndices?: number[];
  refWindowIndices?: number[];
}

export type MotifAllowedCoordinateIndices = Record<string, number[]>;

export function calculateRMSD(
  selectedMotifMeshArray: Motif[],
  motifMeshArray: Motif[],
  allowedIndicesByMotifId?: MotifAllowedCoordinateIndices,
): WindowedScoreInfo[][] {
  // Rotated all motifs according to their quaterions, and then map the id to an index for later use
  const idToIdx: { [key: string]: number } = {};
  const rotatedCoordinates: Vec3[][] = [];
  for (let i = 0; i < motifMeshArray.length; i += 1) {
    rotatedCoordinates.push(rotateAllPoints(motifMeshArray[i].userData.atomInfo,
      motifMeshArray[i].quat));
    idToIdx[motifMeshArray[i].uuid] = i;
  }

  // Loop through the selected motifs and calculate rmsd between it and all other motifs
  const scores: WindowedScoreInfo[][] = [];
  for (let i = 0; i < selectedMotifMeshArray.length; i += 1) {
    const currScores = [];
    for (let j = 0; j < motifMeshArray.length; j += 1) {
      if (selectedMotifMeshArray[i].uuid !== motifMeshArray[j].uuid) {
        const selectedIndex = idToIdx[selectedMotifMeshArray[i].uuid];
        const selectedCoordinates = selectedIndex === undefined
          ? rotateAllPoints(selectedMotifMeshArray[i].userData.atomInfo, selectedMotifMeshArray[i].quat)
          : rotatedCoordinates[selectedIndex];
        const refId = motifMeshArray[j].uuid;
        const selId = selectedMotifMeshArray[i].uuid;
        const match = findRMSDSlidingWindow(
          selectedCoordinates,
          rotatedCoordinates[idToIdx[refId]],
          allowedIndicesByMotifId?.[selId],
          allowedIndicesByMotifId?.[refId],
        );
        currScores.push({
          score: match.rmsd,
          selId,
          refId,
          selWindow: match.coordinates1Range,
          refWindow: match.coordinates2Range,
          selWindowIndices: match.coordinates1Indices,
          refWindowIndices: match.coordinates2Indices,
        });
      }
    }
    if (currScores.length !== 0) {
      scores.push(currScores);
    }
  }

  return scores;
}
