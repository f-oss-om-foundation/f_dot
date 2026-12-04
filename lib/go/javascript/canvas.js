//
// canvas.js
// f_dot with threejs.
//
// created by i2097i
//

import * as THREE from "three";
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS3DRenderer, CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js';

let camera, controls, scene, renderer;
let openSystemSpace, projectedFromData;
let updateCameraTimeout;
const cameraZOffset = 99;

export const MOVE_STEP = 11;
export const COORDINATE_KEYS = ["x", "y", "z"];
export function getValidCoordinate(c) {
  const COORDINATE_KEYS = ["x", "y", "z"];
  const isValid = COORDINATE_KEYS.filter((k) => {
    return c[k] !== 'undefined' &&
      !isNaN(parseFloat(c[k]));
  }).length == COORDINATE_KEYS.length

  if (isValid) {
    return {x: c.x, y: c.y, z: c.z}
  } else {
    return isValid;
  }
}

export function clear() {
  // clear the canvas
  camera = undefined;
  controls = undefined;
  scene = undefined;
  renderer = undefined;
  document.getElementById('canvas').innerHTML = `<div id="canvas_empty">
    the projector is empty.
    there are no glyphs loaded.
    navigate to open_system to load a glyph.
  </div>`;
}

export function isLoaded() {
  return [camera, controls, scene, renderer].filter((i) => typeof i !== 'undefined').length > 0;
}

function width() {
  return parseInt(document.getElementById('canvas').offsetWidth);
}

function height() {
  return parseInt(document.getElementById('canvas').offsetHeight);
}

function init(data, onChangeCallback) {
  clear();
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcccccc);
  scene.fog = new THREE.FogExp2(0xcccccc, 0.002);
  renderer = new CSS3DRenderer();
  renderer.setSize(width(), height());
  document.getElementById('canvas').innerHTML = "";
  document.getElementById('canvas').appendChild(renderer.domElement);
  camera = new THREE.PerspectiveCamera(60, width() / height(), 1, 1000);
  camera.position.set(0, 0, 0);
  camera.rotation.set(0, 0, 0);

  // controls
  controls = new OrbitControls(camera, renderer.domElement);
  controls.addEventListener('change', function() {
    render();
    if (typeof updateCameraTimeout !== 'undefined') {
      clearTimeout(updateCameraTimeout);
    }
    updateCameraTimeout = setTimeout(function() {
      const cameraPosition = getValidCoordinate(camera.position);
      cameraPosition.z =- cameraZOffset;
      onChangeCallback(cameraPosition, camera.rotation);
      onWindowResize();
    }, 242);
  });
  controls.screenSpacePanning = true;
  controls.cursorStyle = 'grab';
  // controls.zoomToCursor = true;
  controls.minDistance = 0;
  controls.maxDistance = Infinity;
  controls.maxPolarAngle = Math.PI;
  controls.keyRotateSpeed = MOVE_STEP * 2;
  controls.panSpeed = MOVE_STEP * 2;
  controls.keyPanSpeed = MOVE_STEP * 2;
  controls.zoomSpeed = MOVE_STEP * 2;
  // world

  generateOpenSystemSpace(data);
  // lights

  const dirLight1 = new THREE.DirectionalLight(0xffffff, 3);
  dirLight1.position.set(1, 1, 1);
  scene.add(dirLight1);
  const dirLight2 = new THREE.DirectionalLight(0x002288, 3);
  dirLight2.position.set(- 1, - 1, - 1);
  scene.add(dirLight2);
  const ambientLight = new THREE.AmbientLight(0x555555);
  scene.add(ambientLight);
  //

  window.addEventListener('resize', onWindowResize);
}

export function projectedFrom() {
  return projectedFromData;
}

function updateProjectedFromCamera(position, rotation) {
  if (
    typeof camera === 'undefined' ||
    typeof controls === 'undefined'
  ) {
    console.info("returning from early call to updateProjectedFromCamera");
    return;
  }

  const validPosition = getValidCoordinate(position);
  const validRotation = getValidCoordinate(rotation);

  controls.target.set(
    validPosition.x,
    validPosition.y,
    validPosition.z
  );

  if (validPosition !== false) {
    camera.position.set(
      validPosition.x,
      validPosition.y,
      validPosition.z + cameraZOffset
    );
  }

  if (validRotation != false) {
    camera.rotation.set(
      validRotation.x,
      validRotation.y,
      validRotation.z
    );
  }
}

function Glyph(localizedName, position, rotation) {
  const validPosition = getValidCoordinate(position);
  const validRotation = getValidCoordinate(rotation);
  let isValid = true;
  if (validPosition === false) {
    console.error("invalid position!", position);
    isValid = false;
  }
  if (validRotation === false) {
    console.error("invalid rotation!", rotation);
    isValid = false;
  }

  if (!isValid) {
    console.info("cannot create glyph with invalid data!");
    return;
  }

  const div = document.createElement('div');
  div.textContent = localizedName;
  div.className = "glyph";
  // const button = document.createElement('button');
  // button.textContent = "click!";
  // button.addEventListener('click', function(event) {
  //   console.error("perspecticus clicked!", event.target);
  // });
  // div.appendChild(button);

  const instance = new CSS3DObject(div);
  instance.position.set(
    validPosition.x,
    validPosition.y,
    validPosition.z
  );
  instance.rotation.set(
    validRotation.x,
    validRotation.y,
    validRotation.z
  );

  return instance;
}

function Perspecticus(localizedName, position, rotation) {
  const glyph = new Glyph(localizedName, position, rotation);
  glyph.element.className += " perspecticus";
  return glyph;
}

function Objecticus(localizedName, position, rotation) {
  const glyph = new Glyph(localizedName, position, rotation);
  glyph.element.className += " objecticus";
  return glyph;
}

function generateOpenSystemSpace(data) {
  openSystemSpace = data["open_system_space"];
  projectedFromData = data["projected_from_data"];
  for (var pIndex = 0; pIndex < openSystemSpace.perspecticus.length; pIndex ++) {
    const d = openSystemSpace.perspecticus[pIndex];
    const i = Perspecticus(
      d.localized_name,
      d.position,
      d.rotation
    )
    scene.add(i);
  }
  for (var oIndex = 0; oIndex < openSystemSpace.objecticus.length; oIndex ++) {
    const d = openSystemSpace.objecticus[oIndex];
    const i = Objecticus(
      d.localized_name,
      d.position,
      d.rotation
    )
    scene.add(i);
  }

  updateProjectedFromCamera(projectedFromData.position, projectedFromData.rotation);
}

export function handleKeyPress(event) {
  if (typeof controls === 'undefined') {
    return false;
  }
  controls._onKeyDown(event);
  return event.defaultPrevented;
}

function onWindowResize() {
  camera.aspect = width() / height();
  camera.updateProjectionMatrix();
  renderer.setSize(width(), height());
  render();
}

function animate() {
  controls.update(); // only required if controls.enableDamping = true, or if controls.autoRotate = true
  render();
}

export function load(openSystemSpace, onChangeCallback) {
  init(openSystemSpace, onChangeCallback);
  render();
}

export function render() {
  if (!renderer) {
    console.error("not initialized!");
    return;
  }
  renderer.render(scene, camera);
}
