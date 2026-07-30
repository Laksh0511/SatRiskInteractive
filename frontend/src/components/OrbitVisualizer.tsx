import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { CalculationResponse } from "../types";

type Props = {
  result: CalculationResponse | null;
};

const EARTH_RADIUS_KM = 6371;

function positionsToVector3(points: number[][]) {
  return points.map(([x, y, z]) => new THREE.Vector3(x / EARTH_RADIUS_KM, y / EARTH_RADIUS_KM, z / EARTH_RADIUS_KM));
}

function makeOrbitLine(points: number[][], color: string) {
  const geometry = new THREE.BufferGeometry().setFromPoints(positionsToVector3(points));
  const material = new THREE.LineBasicMaterial({ color, linewidth: 2 });
  return new THREE.Line(geometry, material);
}

export function OrbitVisualizer({ result }: Props) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const dynamicGroupRef = useRef<THREE.Group | null>(null);

  useEffect(() => {
    if (!mountRef.current) return;

    const mount = mountRef.current;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#101318");
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, mount.clientWidth / mount.clientHeight, 0.1, 100);
    camera.position.set(0, 2.6, 5.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    mount.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.1;
    controls.maxDistance = 9;

    const ambient = new THREE.AmbientLight("#ffffff", 0.72);
    const key = new THREE.DirectionalLight("#ffffff", 1.5);
    key.position.set(4, 3, 5);
    scene.add(ambient, key);

    const earth = new THREE.Mesh(
      new THREE.SphereGeometry(1, 64, 64),
      new THREE.MeshStandardMaterial({
        color: "#d8e7ef",
        roughness: 0.8,
        metalness: 0.04
      })
    );
    scene.add(earth);

    const wire = new THREE.Mesh(
      new THREE.SphereGeometry(1.005, 24, 24),
      new THREE.MeshBasicMaterial({
        color: "#2c333c",
        wireframe: true,
        transparent: true,
        opacity: 0.28
      })
    );
    scene.add(wire);

    const axes = new THREE.AxesHelper(1.55);
    scene.add(axes);

    const dynamicGroup = new THREE.Group();
    dynamicGroupRef.current = dynamicGroup;
    scene.add(dynamicGroup);

    let animationFrame = 0;
    function animate() {
      animationFrame = requestAnimationFrame(animate);
      earth.rotation.y += 0.0012;
      wire.rotation.y += 0.0012;
      controls.update();
      renderer.render(scene, camera);
    }
    animate();

    function handleResize() {
      if (!mountRef.current) return;
      const { clientWidth, clientHeight } = mountRef.current;
      camera.aspect = clientWidth / clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(clientWidth, clientHeight);
    }

    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(animationFrame);
      window.removeEventListener("resize", handleResize);
      controls.dispose();
      renderer.dispose();
      mount.removeChild(renderer.domElement);
      scene.clear();
    };
  }, []);

  useEffect(() => {
    const dynamicGroup = dynamicGroupRef.current;
    if (!dynamicGroup || !result) return;

    while (dynamicGroup.children.length) {
      const child = dynamicGroup.children.pop();
      if (!child) continue;
      if ("geometry" in child && child.geometry instanceof THREE.BufferGeometry) {
        child.geometry.dispose();
      }
      if ("material" in child) {
        const material = child.material;
        if (Array.isArray(material)) {
          material.forEach((entry) => entry.dispose());
        } else if (material instanceof THREE.Material) {
          material.dispose();
        }
      }
    }

    const orbitA = makeOrbitLine(result.positions_a, "#3d73ff");
    const orbitB = makeOrbitLine(result.positions_b, "#e77b2f");
    dynamicGroup.add(orbitA, orbitB);

    const [x, y, z] = result.tca_pos_a;
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 24, 24),
      new THREE.MeshBasicMaterial({ color: "#ff2d20" })
    );
    marker.position.set(x / EARTH_RADIUS_KM, y / EARTH_RADIUS_KM, z / EARTH_RADIUS_KM);
    dynamicGroup.add(marker);
  }, [result]);

  return (
    <div className="visualizer" ref={mountRef}>
      {!result ? <div className="visualizer-empty">Start the API and calculate an orbit pair.</div> : null}
    </div>
  );
}
