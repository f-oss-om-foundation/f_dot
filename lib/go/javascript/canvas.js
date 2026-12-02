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

export const MOVE_STEP = 11;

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
  // renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(width(), height());
  document.getElementById('canvas').innerHTML = "";
  document.getElementById('canvas').appendChild(renderer.domElement);
  camera = new THREE.PerspectiveCamera(60, width() / height(), 1, 1000);
  // camera.position.set(0, 200, 200);

  // controls
  controls = new OrbitControls(camera, renderer.domElement);
  controls.addEventListener('change', function() {
    render();
    if (typeof updateCameraTimeout !== 'undefined') {
      clearTimeout(updateCameraTimeout);
    }
    updateCameraTimeout = setTimeout(function() {
      onChangeCallback(camera.position, camera.rotation);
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

function Perspecticus(localizedName, x, y, z, ry) {
  // todo: add camera for each perspecticus
  const div = document.createElement('div');
  div.textContent = localizedName;
  div.className = "glyph";
  const button = document.createElement('button');
  button.textContent = "click!";
  // button.addEventListener('click', function(event) {
  //   console.error("perspecticus clicked!", event.target);
  // });
  div.appendChild(button);

  const object = new CSS3DObject(div);
  object.position.set(x, y, z);
  object.rotation.y = ry;

  return object;
}

function Objecticus(localizedName, x, y, z, ry) {
  // todo: add camera for each objecticus
  const div = document.createElement('div');
  div.textContent = localizedName;
  div.className = "glyph objecticus";
  const button = document.createElement('button');
  button.textContent = "click!";
  button.addEventListener('click', function(event) {
    console.error("perspecticus clicked!", event.target);
  });
  div.appendChild(button);

  const object = new CSS3DObject(div);
  object.position.set(x, y, z);
  object.rotation.y = ry;

  return object;
}

function generateOpenSystemSpace(data) {
  openSystemSpace = data["open_system_space"];
  projectedFromData = data["projected_from_data"];
  camera.position.set(
    openSystemSpace.camera_position.x,
    openSystemSpace.camera_position.y,
    openSystemSpace.camera_position.z
  )
   camera.rotation.set(
    openSystemSpace.camera_rotation.x,
    openSystemSpace.camera_rotation.y,
    openSystemSpace.camera_rotation.z
  )
  for (var pIndex = 0; pIndex < openSystemSpace.perspecticus.length; pIndex ++) {
    const perspecticusData = openSystemSpace.perspecticus[pIndex];
    const perspecticusInstance = Perspecticus(
      perspecticusData.localized_name,
      perspecticusData.position.x,
      perspecticusData.position.y,
      perspecticusData.position.z,
      pIndex == 0 ? 0 : Math.PI / pIndex
    )
    scene.add(perspecticusInstance);
  }
  for (var oIndex = 0; oIndex < openSystemSpace.objecticus.length; oIndex ++) {
    const objecticusData = openSystemSpace.objecticus[oIndex];
    const objecticusInstance = Objecticus(
      objecticusData.localized_name,
      objecticusData.position.x,
      objecticusData.position.y,
      objecticusData.position.z,
      oIndex == 0 ? 0 : Math.PI / oIndex
    )
    scene.add(objecticusInstance);
  }

  // const perspecticusGeometry = new THREE.ConeGeometry( 10, 30, 4, 1 );
  // const perspecticusMaterial = new THREE.MeshPhongMaterial({ color: 0xeeeeee, flatShading: true });
  // const perspecticusMesh = new THREE.InstancedMesh(
  //   perspecticusGeometry,
  //   perspecticusMaterial,
  //   500
  // );

  // const objecticusGeometry = new THREE.BoxGeometry();
  // objecticusGeometry.translate(0, 0.5, 0);
  // const objecticusMaterial = new THREE.MeshPhongMaterial( { color: 0xffffff, flatShading: true } );
  // const objecticusMesh = new THREE.InstancedMesh(
  //   objecticusGeometry,
  //   objecticusMaterial,
  //   500
  // );

  // const translator = new THREE.Object3D();
  // translator.scale.x = 1;
  // translator.scale.y = 1;
  // translator.scale.z = 1;
  // for (var pIndex = 0; pIndex < openSystemSpace.perspecticus.length; pIndex ++) {
  //   const perspecticusData = openSystemSpace.perspecticus[pIndex];
  //   translator.position.x = perspecticusData.x;
  //   translator.position.y = perspecticusData.y;
  //   translator.position.z = perspecticusData.z;
  //   translator.updateMatrix();
  //   perspecticusMesh.setMatrixAt(pIndex, translator.matrix);
  // }
  // for (var oIndex = 0; oIndex < openSystemSpace.objecticus.length; oIndex ++) {
  //   const objecticusData = openSystemSpace.objecticus[oIndex];
  //   translator.position.x = objecticusData.x;
  //   translator.position.y = objecticusData.y;
  //   translator.position.z = objecticusData.z;
  //   translator.updateMatrix();
  //   perspecticusMesh.setMatrixAt(oIndex, translator.matrix);
  // }

  // scene.add(perspecticusMesh);
  // scene.add(objecticusMesh);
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
