import * as THREE from 'three';

/**
 * Mirrors a BufferGeometry across the X = 0 symmetry plane with winding-order
 * reversal so face normals remain outward-facing and GLTFExporter outputs clean
 * positive-scale meshes with zero inverted culling.
 */
export function mirrorGeometryX(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = source.clone();
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    pos.setX(i, -pos.getX(i));
  }
  pos.needsUpdate = true;

  if (geo.index) {
    const idx = geo.index.array;
    for (let i = 0; i < idx.length; i += 3) {
      const tmp = idx[i + 1];
      (idx as Uint16Array | Uint32Array)[i + 1] = idx[i + 2];
      (idx as Uint16Array | Uint32Array)[i + 2] = tmp;
    }
    geo.index.needsUpdate = true;
  } else {
    // Non-indexed triangle swap
    const swapAttr = (attrName: string) => {
      const attr = geo.getAttribute(attrName) as THREE.BufferAttribute | undefined;
      if (!attr) return;
      const itemSize = attr.itemSize;
      for (let i = 0; i < attr.count; i += 3) {
        for (let k = 0; k < itemSize; k++) {
          const i1 = (i + 1) * itemSize + k;
          const i2 = (i + 2) * itemSize + k;
          const tmp = attr.array[i1];
          (attr.array as Float32Array)[i1] = attr.array[i2];
          (attr.array as Float32Array)[i2] = tmp;
        }
      }
      attr.needsUpdate = true;
    };
    swapAttr('position');
    swapAttr('uv');
    swapAttr('normal');
  }

  // Flip existing normals X if present, then recompute clean normals
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Ensures UV attribute exists and safely builds indexed BufferGeometry from grid rings.
 * Each ring is an array of [x, y, z, u, v].
 */
export function buildLoftedGrid(
  rings: Array<Array<[number, number, number, number, number]>>,
  flipWinding = false,
  closedRing = false,
): THREE.BufferGeometry {
  const numRings = rings.length;
  const ringLen = rings[0].length;
  const vertCount = numRings * ringLen;

  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);

  let vi = 0;
  for (let r = 0; r < numRings; r++) {
    const ring = rings[r];
    for (let c = 0; c < ringLen; c++) {
      const p = ring[c];
      positions[vi * 3] = p[0];
      positions[vi * 3 + 1] = p[1];
      positions[vi * 3 + 2] = p[2];
      uvs[vi * 2] = p[3];
      uvs[vi * 2 + 1] = p[4];
      vi++;
    }
  }

  const colCount = closedRing ? ringLen : ringLen - 1;
  const triCount = (numRings - 1) * colCount * 2;
  const indices = new Uint32Array(triCount * 3);
  let ii = 0;

  for (let r = 0; r < numRings - 1; r++) {
    for (let c = 0; c < colCount; c++) {
      const cNext = (c + 1) % ringLen;
      const a = r * ringLen + c;
      const b = r * ringLen + cNext;
      const d = (r + 1) * ringLen + c;
      const e = (r + 1) * ringLen + cNext;

      if (!flipWinding) {
        indices[ii++] = a;
        indices[ii++] = b;
        indices[ii++] = d;
        indices[ii++] = b;
        indices[ii++] = e;
        indices[ii++] = d;
      } else {
        indices[ii++] = a;
        indices[ii++] = d;
        indices[ii++] = b;
        indices[ii++] = b;
        indices[ii++] = d;
        indices[ii++] = e;
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Counts triangles across any BufferGeometry or Object3D hierarchy.
 */
export function countObjectTriangles(root: THREE.Object3D): {
  triangles: number;
  vertices: number;
  meshes: number;
} {
  let triangles = 0;
  let vertices = 0;
  let meshes = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry) {
      meshes++;
      const g = obj.geometry;
      const pos = g.getAttribute('position');
      if (pos) vertices += pos.count;
      if (g.index) {
        triangles += Math.floor(g.index.count / 3);
      } else if (pos) {
        triangles += Math.floor(pos.count / 3);
      }
    }
  });
  return { triangles, vertices, meshes };
}

/**
 * Ensures geometry has consistent position, normal, uv attributes and computes tangents
 * safely (only when indexed with valid UVs).
 */
export function finalizePBRGeometry(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  if (geo.index && geo.getAttribute('uv') && geo.getAttribute('normal')) {
    try {
      geo.computeTangents();
    } catch {
      // Fallback safely if degenerate seam exists
    }
  }
  return geo;
}

/** Creates a pair of mirrored meshes sharing a PBR material under a named group. */
export function createMirroredPair(
  name: string,
  starboardGeo: THREE.BufferGeometry,
  material: THREE.Material,
  castShadow = true,
  receiveShadow = true,
): THREE.Group {
  const grp = new THREE.Group();
  grp.name = name;

  const right = new THREE.Mesh(starboardGeo, material);
  right.name = `${name}_R`;
  right.castShadow = castShadow;
  right.receiveShadow = receiveShadow;

  const leftGeo = mirrorGeometryX(starboardGeo);
  finalizePBRGeometry(leftGeo);
  const left = new THREE.Mesh(leftGeo, material);
  left.name = `${name}_L`;
  left.castShadow = castShadow;
  left.receiveShadow = receiveShadow;

  grp.add(right, left);
  return grp;
}
