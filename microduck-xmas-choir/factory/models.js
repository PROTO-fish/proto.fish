// The two robots of the factory, loaded from web/assets/*.glb (built by scripts/build-models.py).
// Y up, metres, standing on y = 0, facing +Z. One node per moving body, named after its joint;
// the node's `userData` holds { joint, axis, min, max, type, rest } (axis in the node's own frame).
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Box3, Quaternion, Vector3 } from 'three';

async function loadModel(file) {
  let gltf;
  try {
    gltf = await new GLTFLoader().loadAsync(new URL(`../assets/${file}`, import.meta.url).href);
  } catch {
    return null; // missing or unreadable file: the factory goes on without the model
  }
  const group = gltf.scene;
  const joints = {};
  group.traverse((node) => {
    const d = node.userData;
    if (d && d.joint) {
      node.userData = { ...d, axis: new Vector3(...d.axis), rest: node.quaternion.clone() };
      joints[d.joint] = node;
    }
  });
  group.updateMatrixWorld(true);
  const box = new Box3().setFromObject(group);
  return { group, joints, height: box.max.y - box.min.y };
}

export const loadDuck = () => loadModel('microduck.glb');
export const loadReachy = () => loadModel('reachy-mini.glb');

const turn = new Quaternion();

// Rotate one joint to `radians` from the rest pose, around its stored axis.
export function setJoint(model, name, radians) {
  const node = model && model.joints[name];
  if (!node) return false;
  const { axis, rest } = node.userData;
  node.quaternion.copy(rest).multiply(turn.setFromAxisAngle(axis, radians));
  return true;
}
