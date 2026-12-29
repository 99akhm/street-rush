import * as THREE from './three.module.js';

const componentTypes = {
  5120: { bytes: 1, array: Int8Array, read: (view, offset) => view.getInt8(offset) },
  5121: { bytes: 1, array: Uint8Array, read: (view, offset) => view.getUint8(offset) },
  5122: { bytes: 2, array: Int16Array, read: (view, offset) => view.getInt16(offset, true) },
  5123: { bytes: 2, array: Uint16Array, read: (view, offset) => view.getUint16(offset, true) },
  5125: { bytes: 4, array: Uint32Array, read: (view, offset) => view.getUint32(offset, true) },
  5126: { bytes: 4, array: Float32Array, read: (view, offset) => view.getFloat32(offset, true) }
};

const itemSizes = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const isLittleEndian = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;
const textureWrapModes = {
  33071: THREE.ClampToEdgeWrapping,
  33648: THREE.MirroredRepeatWrapping,
  10497: THREE.RepeatWrapping
};
const textureFilters = {
  9728: THREE.NearestFilter,
  9729: THREE.LinearFilter,
  9984: THREE.NearestMipmapNearestFilter,
  9985: THREE.LinearMipmapNearestFilter,
  9986: THREE.NearestMipmapLinearFilter,
  9987: THREE.LinearMipmapLinearFilter
};

function readAccessor(json, binary, index) {
  const accessor = json.accessors[index];
  const viewInfo = json.bufferViews[accessor.bufferView];
  const component = componentTypes[accessor.componentType];
  const itemSize = itemSizes[accessor.type];
  if (!component || !itemSize || !viewInfo) throw new Error('Unsupported GLB accessor');

  const viewOffset = viewInfo.byteOffset || 0;
  const accessorOffset = accessor.byteOffset || 0;
  const stride = viewInfo.byteStride || component.bytes * itemSize;
  const byteOffset = binary.byteOffset + viewOffset + accessorOffset;
  if (
    isLittleEndian &&
    !accessor.normalized &&
    stride === component.bytes * itemSize &&
    byteOffset % component.bytes === 0
  ) {
    return {
      values: new component.array(binary.buffer, byteOffset, accessor.count * itemSize),
      itemSize
    };
  }

  const view = new DataView(binary.buffer, binary.byteOffset + viewOffset, viewInfo.byteLength);
  const values = new (accessor.componentType === 5126 ? Float32Array : Uint32Array)(accessor.count * itemSize);
  for (let i = 0; i < accessor.count; i++) {
    for (let j = 0; j < itemSize; j++) {
      values[i * itemSize + j] = component.read(view, accessorOffset + i * stride + j * component.bytes);
    }
  }
  return { values, itemSize };
}

function makeMaterial(definition = {}, textures = []) {
  const pbr = definition.pbrMetallicRoughness || {};
  const color = pbr.baseColorFactor || [1, 1, 1, 1];
  const isBodyPaint = definition.name === 'gsrteanaj32';
  const isBMWPaint = definition.name === 'carpaint';
  const isCaddyPaint = definition.name === 'chassis.002';
  const clearcoat = definition.extensions?.KHR_materials_clearcoat;
  const materialColor = new THREE.Color().setRGB(color[0], color[1], color[2], THREE.SRGBColorSpace);
  if (isBodyPaint) materialColor.set(0x747a80);
  if (isBMWPaint) materialColor.set(0xf0f1f2);
  if (isCaddyPaint) materialColor.set(0x1765b5);
  const emissive = definition.name === 'gsrteanaj32_headlights'
    ? 0xb5d8ff
    : definition.name === 'gsrteanaj32_taillights' || definition.name === 'redglass' || definition.name === 'Material.048'
      ? 0xff1428
      : definition.name === 'Material.005'
        ? 0xe4f3ff
        : definition.name === 'Material.011' ? 0xff9d22 : 0x000000;
  const materialOptions = {
    name: definition.name || '',
    color: materialColor,
    map: pbr.baseColorTexture ? textures[pbr.baseColorTexture.index] : null,
    metalness: pbr.metallicFactor || 0,
    roughness: pbr.roughnessFactor ?? 1,
    opacity: color[3],
    emissive,
    emissiveIntensity: emissive
      ? definition.name === 'Material.005' ? 0.55 : definition.name === 'Material.011' ? 0.35 : 0.85
      : 0,
    transparent: definition.alphaMode === 'BLEND' || color[3] < 1,
    side: definition.doubleSided ? THREE.DoubleSide : THREE.FrontSide
  };
  if (isBodyPaint || isBMWPaint || isCaddyPaint) {
    return new THREE.MeshPhysicalMaterial({
      ...materialOptions,
      metalness: isCaddyPaint ? 0.62 : isBMWPaint ? 0.48 : 0.58,
      roughness: isCaddyPaint ? 0.26 : isBMWPaint ? 0.24 : 0.28,
      clearcoat: isCaddyPaint ? 0.92 : 1,
      clearcoatRoughness: isCaddyPaint ? 0.14 : 0.12
    });
  }
  if (clearcoat) {
    return new THREE.MeshPhysicalMaterial({
      ...materialOptions,
      clearcoat: clearcoat.clearcoatFactor ?? 0,
      clearcoatRoughness: clearcoat.clearcoatRoughnessFactor ?? 0
    });
  }
  return new THREE.MeshStandardMaterial(materialOptions);
}

export async function loadGLB(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`GLB request failed: ${response.status}`);
  let buffer = await response.arrayBuffer();
  const magic = new Uint8Array(buffer, 0, 2);
  if (magic[0] === 0x1f && magic[1] === 0x8b) {
    if (typeof DecompressionStream !== 'function') throw new Error('Gzip decompression is not supported');
    const decompressed = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
    buffer = await new Response(decompressed).arrayBuffer();
  }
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
    if (type === 0x004e4942) binary = new Uint8Array(buffer, offset, length);
    offset += length;
  }
  if (!json || !binary) throw new Error('GLB is missing JSON or binary data');

  const textures = await Promise.all((json.textures || []).map(async definition => {
    const source = json.images?.[definition.source];
    const viewInfo = source && json.bufferViews[source.bufferView];
    if (!source || !viewInfo) throw new Error('GLB texture is missing embedded image data');
    const imageOffset = viewInfo.byteOffset || 0;
    const imageBytes = binary.subarray(imageOffset, imageOffset + viewInfo.byteLength);
    const blob = new Blob([imageBytes], { type: source.mimeType || 'application/octet-stream' });
    let image;
    if (typeof createImageBitmap === 'function') {
      image = await createImageBitmap(blob);
    } else {
      const objectUrl = URL.createObjectURL(blob);
      try {
        image = await new Promise((resolve, reject) => {
          const element = new Image();
          element.onload = () => resolve(element);
          element.onerror = () => reject(new Error('GLB texture image could not be decoded'));
          element.src = objectUrl;
        });
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    }
    const sampler = json.samplers?.[definition.sampler] || {};
    const texture = new THREE.Texture(image);
    texture.wrapS = textureWrapModes[sampler.wrapS] ?? THREE.RepeatWrapping;
    texture.wrapT = textureWrapModes[sampler.wrapT] ?? THREE.RepeatWrapping;
    texture.magFilter = textureFilters[sampler.magFilter] ?? THREE.LinearFilter;
    texture.minFilter = textureFilters[sampler.minFilter] ?? THREE.LinearMipmapLinearFilter;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.flipY = false;
    texture.needsUpdate = true;
    return texture;
  }));
  const materials = (json.materials || []).map(definition => makeMaterial(definition, textures));
  const root = new THREE.Group();

  function addNode(index, parent) {
    const definition = json.nodes[index];
    const node = new THREE.Group();
    node.name = definition.name || '';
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
