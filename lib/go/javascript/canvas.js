//
// canvas.js
// f_dot with threejs.
//
// created by i2097i
//

import * as THREE from "three";
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

let camera, controls, scene, renderer;

function clear() {
  // clear the canvas
  document.getElementById('canvas').innerHTML = "";
  camera = undefined;
  controls = undefined;
  scene = undefined;
  renderer = undefined;
}

function width() {
  return parseInt(document.getElementById('canvas').offsetWidth); 
}

function height() {
  return parseInt(document.getElementById('canvas').offsetHeight);
}

function init(data) {
  clear();
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcccccc);
  scene.fog = new THREE.FogExp2(0xcccccc, 0.002);
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(width(), height());
  document.getElementById('canvas').appendChild(renderer.domElement);
  camera = new THREE.PerspectiveCamera(60, width() / height(), 1, 1000);
  camera.position.set(0, 200, - 200);
  
  // controls
  controls = new OrbitControls(camera, renderer.domElement);
  controls.addEventListener('change', render);
  controls.screenSpacePanning = true;
  controls.cursorStyle = 'grab';
  controls.zoomToCursor = true;
  controls.minDistance = 0;
  controls.maxDistance = Infinity;
  controls.maxPolarAngle = Math.PI;
  controls.keyRotateSpeed = 44.0;
  controls.panSpeed = 44.0;
  controls.keyPanSpeed = 44.0;
  controls.zoomSpeed = 11.0;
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

function generateOpenSystemSpace(data) {
  const geometry = new THREE.BoxGeometry();
  geometry.translate(0, 0.5, 0);
  const material = new THREE.MeshPhongMaterial({ color: 0xeeeeee, flatShading: true });
  const mesh = new THREE.InstancedMesh(geometry, material, 500);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 500; i ++) {
    dummy.position.x = Math.random() * 1600 - 800;
    dummy.position.y = 0;
    dummy.position.z = Math.random() * 1600 - 800;
    dummy.scale.x = 20;
    dummy.scale.y = Math.random() * 80 + 10;
    dummy.scale.z = 20;
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }

  scene.add(mesh);
}

export function handleKeyPress(event) {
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

export function load(openSystemSpace) {
  init(openSystemSpace);
  render();
}

export function render() {
  if (!renderer) {
    console.error("not initialized!");
    return;
  }
  renderer.render(scene, camera);
}
