import { Component, type ReactNode, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { CalculationResponse } from "../types";

type Props = {
  result: CalculationResponse | null;
};

type ErrorBoundaryProps = {
  result: CalculationResponse | null;
  children: ReactNode;
};

type ErrorBoundaryState = {
  hasError: boolean;
};

const EARTH_RADIUS_KM = 6371;

function formatTca(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `T+${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`;
}

function isFiniteTriple(point: unknown): point is [number, number, number] {
  return (
    Array.isArray(point) &&
    point.length >= 3 &&
    Number.isFinite(point[0]) &&
    Number.isFinite(point[1]) &&
    Number.isFinite(point[2])
  );
}

function positionsToVector3(points: number[][]) {
  return points
    .filter(isFiniteTriple)
    .map(([x, y, z]) => new THREE.Vector3(x / EARTH_RADIUS_KM, y / EARTH_RADIUS_KM, z / EARTH_RADIUS_KM));
}

function makeOrbitLine(points: number[][], color: string) {
  const geometry = new THREE.BufferGeometry().setFromPoints(positionsToVector3(points));
  const material = new THREE.LineBasicMaterial({ color, linewidth: 2 });
  return new THREE.Line(geometry, material);
}

function VisualizerFallback({ result }: { result: CalculationResponse | null }) {
  return (
    <div className="visualizer" role="region" aria-label="3D orbital conjunction visualization">
      <div className="visualizer-fallback" role="status">
        <p>3D WebGL view unavailable in this browser/device. Risk metrics and conjunction guidance remain active.</p>
        {result ? (
          <p className="visualizer-fallback-meta">
            {`Target: ${result.satellite_a.name} | Nearest: ${result.satellite_b.name} | d_min: ${result.d_min.toLocaleString()} km (${formatTca(result.tca_seconds)})`}
          </p>
        ) : null}
      </div>
    </div>
  );
}

class OrbitErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return <VisualizerFallback result={this.props.result} />;
    }
    return this.props.children;
  }
}

function OrbitCanvas({ result }: Props) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const dynamicGroupRef = useRef<THREE.Group | null>(null);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount || webglError) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      setWebglError(true);
      return;
    }

    const width = mount.clientWidth || 1;
    const height = mount.clientHeight || 1;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#101318");
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, 2.6, 5.2);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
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
      const nextWidth = mountRef.current.clientWidth || 1;
      const nextHeight = mountRef.current.clientHeight || 1;
      camera.aspect = nextWidth / nextHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(nextWidth, nextHeight);
    }

    function handleContextLost(event: Event) {
      event.preventDefault();
      setWebglError(true);
    }

    window.addEventListener("resize", handleResize);
    renderer.domElement.addEventListener("webglcontextlost", handleContextLost);

    return () => {
      cancelAnimationFrame(animationFrame);
      window.removeEventListener("resize", handleResize);
      renderer.domElement.removeEventListener("webglcontextlost", handleContextLost);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
      scene.clear();
      dynamicGroupRef.current = null;
    };
  }, [webglError]);

  useEffect(() => {
    const dynamicGroup = dynamicGroupRef.current;
    if (!dynamicGroup || !result || webglError) return;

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

    if (isFiniteTriple(result.tca_pos_a) && isFiniteTriple(result.tca_pos_b)) {
      const [x, y, z] = result.tca_pos_a;
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 24, 24),
        new THREE.MeshBasicMaterial({ color: "#ff2d20" })
      );
      marker.position.set(x / EARTH_RADIUS_KM, y / EARTH_RADIUS_KM, z / EARTH_RADIUS_KM);
      dynamicGroup.add(marker);
    }
  }, [result, webglError]);

  if (webglError) {
    return <VisualizerFallback result={result} />;
  }

  return (
    <div className="visualizer" ref={mountRef} role="region" aria-label="3D orbital conjunction visualization">
      {!result ? (
        <div className="visualizer-empty">Select a target and comparison population to screen orbits.</div>
      ) : (
        <div className="sr-only" aria-live="polite">
          {`Active conjunction pair: ${result.satellite_a.name} versus ${result.satellite_b.name}. Minimum separation ${result.d_min.toLocaleString()} kilometers at ${formatTca(result.tca_seconds)}.`}
        </div>
      )}
    </div>
  );
}

export function OrbitVisualizer({ result }: Props) {
  return (
    <OrbitErrorBoundary result={result}>
      <OrbitCanvas result={result} />
    </OrbitErrorBoundary>
  );
}
