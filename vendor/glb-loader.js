import * as THREE from './three.module.js';

const componentTypes = {
  5120: { bytes: 1, read: (view, offset) => view.getInt8(offset) },
  5121: { bytes: 1, read: (view, offset) => view.getUint8(offset) },
  5122: { bytes: 2, read: (view, offset) => view.getInt16(offset, true) },
  5123: { bytes: 2, read: (view, offset) => view.getUint16(offset, true) },
  5125: { bytes: 4, read: (view, offset) => view.getUint32(offset, true) },
  5126: { bytes: 4, read: (view, offset) => view.getFloat32(offset, true) }
};

const itemSizes = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

function readAccessor(json, binary, index) {
  const accessor = json.accessors[index];
  const viewInfo = json.bufferViews[accessor.bufferView];
  const component = componentTypes[accessor.componentType];
  const itemSize = itemSizes[accessor.type];
  if (!component || !itemSize || !viewInfo) throw new Error('Unsupported GLB accessor');

  const view = new DataView(binary, viewInfo.byteOffset || 0, viewInfo.byteLength);
  const stride = viewInfo.byteStride || component.bytes * itemSize;
  const values = new (accessor.componentType === 5126 ? Float32Array : Uint32Array)(accessor.count * itemSize);
  for (let i = 0; i < accessor.count; i++) {
    for (let j = 0; j < itemSize; j++) {
      values[i * itemSize + j] = component.read(view, (accessor.byteOffset || 0) + i * stride + j * component.bytes);
    }
  }
  return { values, itemSize };
}

function makeMaterial(definition = {}) {
  const pbr = definition.pbrMetallicRoughness || {};
  const color = pbr.baseColorFactor || [1, 1, 1, 1];
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color().setRGB(color[0], color[1], color[2], THREE.SRGBColorSpace),
    metalness: pbr.metallicFactor || 0,
    roughness: pbr.roughnessFactor ?? 1,
    opacity: color[3],
    transparent: definition.alphaMode === 'BLEND' || color[3] < 1,
    side: definition.doubleSided ? THREE.DoubleSide : THREE.FrontSide
  });
}

export async function loadGLB(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`GLB request failed: ${response.status}`);
  const buffer = await response.arrayBuffer();
  const header = new DataView(buffer);
  if (header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2) {
    throw new Error('Invalid GLB 2.0 file');
  }

  let offset = 12;
  let json;
  let binary;
  while (offset < buffer.byteLength) {
    const length = header.getUint32(offset, true);
    const type = header.getUint32(offset + 4, true);
    offset += 8;
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, offset, length)));
    if (type === 0x004e4942) binary = buffer.slice(offset, offset + length);
    offset += length;
  }
  if (!json || !binary) throw new Error('GLB is missing JSON or binary data');

  const materials = (json.materials || []).map(makeMaterial);
  const root = new THREE.Group();

  function addNode(index, parent) {
    const definition = json.nodes[index];
    const node = new THREE.Group();
    if (definition.matrix) {
      node.matrix.fromArray(definition.matrix);
      node.matrixAutoUpdate = false;
    } else {
      if (definition.translation) node.position.fromArray(definition.translation);
      if (definition.rotation) node.quaternion.fromArray(definition.rotation);
      if (definition.scale) node.scale.fromArray(definition.scale);
    }
    parent.add(node);

    if (definition.mesh !== undefined) {
      for (const primitive of json.meshes[definition.mesh].primitives) {
        if (primitive.mode !== undefined && primitive.mode !== 4) throw new Error('Unsupported GLB primitive mode');
        const geometry = new THREE.BufferGeometry();
        for (const [name, accessorIndex] of Object.entries(primitive.attributes)) {
          const { values, itemSize } = readAccessor(json, binary, accessorIndex);
          const attributeName = { POSITION: 'position', NORMAL: 'normal', TEXCOORD_0: 'uv', COLOR_0: 'color' }[name];
          if (attributeName) geometry.setAttribute(attributeName, new THREE.BufferAttribute(values, itemSize));
        }
        if (primitive.indices !== undefined) {
          geometry.setIndex(new THREE.BufferAttribute(readAccessor(json, binary, primitive.indices).values, 1));
        }
        if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
        const material = materials[primitive.material] || new THREE.MeshStandardMaterial({ color: 0xffffff });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        node.add(mesh);
      }
    }
    for (const child of definition.children || []) addNode(child, node);
  }

  const scene = json.scenes[json.scene || 0];
  for (const node of scene.nodes) addNode(node, root);
  return root;
}
