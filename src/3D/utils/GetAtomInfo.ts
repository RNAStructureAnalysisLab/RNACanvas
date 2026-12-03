/**
 * Copyright (c) 2025 RNA3DS Lab CSUMB.
 * @author Judah Silva <jusilva@csumb.edu>
 */

import { Motif, MotifMesh } from '@/src/3D';
import { Vec3 } from '@/src/Math';

export interface AtomCoordinateData {
  coordinates: Vec3[];
  residueIndices: number[];
}

export async function parseAtomCoords(meshObject: MotifMesh): Promise<Vec3[]> {
  return (await parseAtomCoordinateData(meshObject)).coordinates;
}

/**
 * Extract C1' coordinates and retain the residue index that produced each point.
 * The index follows Object.entries(meshObject), which is also the render order used
 * when getMotif creates its Residue children.
 */
export async function parseAtomCoordinateData(meshObject: MotifMesh): Promise<AtomCoordinateData> {
  // const response = await fetch(`/${fileName}`);
  // const jsonData = await response.json();

  const coordinates: Vec3[] = [];
  const residueIndices: number[] = [];
  // parse the jsonData and pull out the atom positions
  for (const [residueIndex, [key, residue]] of Object.entries(meshObject).entries()) {
    const atomMap: { [key: string]: string[] } = residue[0];
    // for (const [atomKey] of Object.entries(atomMap)) {
    //   coordinates.push(parseFloat(atomMap[atomKey][0]),
    //   parseFloat(atomMap[atomKey][1]), parseFloat(atomMap[atomKey][2]));
    // }
    if (atomMap["\"C1'\""]) {
      coordinates.push(
        new Vec3(
          parseFloat(atomMap["\"C1'\""][0]),
          parseFloat(atomMap["\"C1'\""][1]),
          parseFloat(atomMap["\"C1'\""][2])
        )
      );
      residueIndices.push(residueIndex);
    }
  }

  return { coordinates, residueIndices };
}

// async function getAtomCoords(fileName: string): Promise<Vec3[]> {
//   const coordinates = await parseAtomCoords(fileName);
//   return coordinates;
// }

// export async function updateAllMotifs(motifMeshArray: Motif[]) {
//   const fileNames: string[] = [];
//   for (const motif of motifMeshArray) {
//     fileNames.push(motif.userData.fileName);
//   }
//   const atomInfoLists = await Promise.all(fileNames.map(o => getAtomCoords(o)));
//   for (let i = 0; i < motifMeshArray.length; i += 1) {
//     // eslint-disable-next-line no-param-reassign
//     motifMeshArray[i].userData.atomInfo = atomInfoLists[i];
//   }
// }
