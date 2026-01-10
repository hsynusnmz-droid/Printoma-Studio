'use client';

import React, { useLayoutEffect, useMemo, useRef, useEffect } from 'react';
import { useThree, useFrame, ThreeEvent, createPortal } from '@react-three/fiber';
import { useGLTF, Center } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useStore, type Layer } from '@/store/useStore';
import { LayerDecal } from '@/components/LayerDecal';
import { DragProxy } from '@/components/DragProxy';
import { calculateDecalRotation } from '@/utils/geometry';
import { DEFAULT_PRODUCT } from '@/config/products';

interface BaselineModelProps {
    modelPath: string;
    scale?: number | [number, number, number];
    position?: [number, number, number];
    orbitControlsRef?: React.MutableRefObject<OrbitControlsImpl | null>;
}

const applyTShirtColor = (
    colorHex: string,
    baseMaterialsRef: React.MutableRefObject<THREE.MeshStandardMaterial[]>
) => {
    if (!/^#[0-9A-F]{6}$/i.test(colorHex)) return;

    const c = new THREE.Color(colorHex);

    baseMaterialsRef.current.forEach((mat) => {
        // ✅ FIX: Sadece Decal olmayan materyalleri güncelle
        if (!mat.userData.isDecal) {
            mat.color.setHex(0xffffff).multiply(c);
            mat.needsUpdate = true;
        }
    });
};

export default function BaselineModel({
    scale = 1,
    position = [0, 0, 0],
    orbitControlsRef,
}: Omit<BaselineModelProps, 'modelPath'>) {
    // Get current product from store
    const currentProduct = useStore((s) => s.currentProduct);

    // ✅ NEW: Product-isolated state via getActiveDesign()
    const { layers, garmentColor } = useStore((s) => s.getActiveDesign());

    // Global UI state
    const draggingLayerId = useStore((s) => s.draggingLayerId);
    const startDraggingLayer = useStore((s) => s.startDraggingLayer);
    const stopDraggingLayer = useStore((s) => s.stopDraggingLayer);
    const updateLayerTransform = useStore((s) => s.updateLayerTransform);
    const animationType = useStore((s) => s.animationType);
    const animationSpeed = useStore((s) => s.animationSpeed);

    // 👻 Ghost Mode State
    const pendingLayer = useStore((s) => s.pendingLayer);
    const confirmPendingLayer = useStore((s) => s.confirmPendingLayer);

    // ✅ Get model URL from product
    const modelUrl = currentProduct?.model_url || '';

    const gltf = useGLTF(modelUrl);

    // ✅ ORIGINAL MATERIALS: No custom textures, use GLTF as-is
    const scene = useMemo(() => gltf.scene.clone(), [gltf.scene]);

    const baseMaterialsRef = useRef<THREE.MeshStandardMaterial[]>([]);
    const targetMeshRef = useRef<THREE.Mesh | null>(null);
    const boundsRef = useRef<THREE.Box3 | null>(null);
    const prevLayerCount = useRef(layers.length);

    // ✅ PERFORMANCE: Memoized refs
    const raycasterRef = useRef(new THREE.Raycaster());
    const frameCountRef = useRef(0);

    // ✅ FIX: Direct Mutation Refs (Sıfır Gecikme Icin)
    const layerRefs = useRef<{ [id: string]: THREE.Mesh }>({});
    const dragCommitRef = useRef<{ id: string; position: [number, number, number]; normal?: [number, number, number] } | null>(null);
    const animationGroupRef = useRef<THREE.Group>(null);
    const ghostMeshRef = useRef<THREE.Mesh>(null); // 👻 Ghost Ref

    const [isCameraInside, setIsCameraInside] = React.useState(false);

    const pointer = useRef(new THREE.Vector2());
    const { camera } = useThree();

    // ✅ Raycaster Tuning: Hassasiyet ayarı
    useLayoutEffect(() => {
        if (raycasterRef.current.params.Mesh) {
            raycasterRef.current.params.Mesh.threshold = 0.01;
        }
    }, []);

    // 🔍 MESH ANALYZER: Detailed mesh analysis for debugging
    useEffect(() => {
        if (!scene || !currentProduct) return;

        console.log('\n🧩 ═══════════════════════════════════════════════════════');
        console.log(`🧩 MESH ANALİZİ: ${currentProduct.name}`);
        console.log('🧩 ═══════════════════════════════════════════════════════');

        interface MeshInfo {
            name: string;
            vertexCount: number;
            width: number;
            height: number;
            depth: number;
            materialName: string;
        }

        const meshes: MeshInfo[] = [];

        scene.traverse((child) => {
            if (!(child instanceof THREE.Mesh) || !child.geometry) return;

            const geometry = child.geometry;
            const vertexCount = geometry.attributes.position?.count || 0;

            // Calculate bounding box dimensions
            geometry.computeBoundingBox();
            const bbox = geometry.boundingBox;
            const width = bbox ? (bbox.max.x - bbox.min.x).toFixed(3) : '?';
            const height = bbox ? (bbox.max.y - bbox.min.y).toFixed(3) : '?';
            const depth = bbox ? (bbox.max.z - bbox.min.z).toFixed(3) : '?';

            // Get material name
            const material = Array.isArray(child.material) ? child.material[0] : child.material;
            const materialName = material?.name || material?.type || 'Unknown';

            meshes.push({
                name: child.name,
                vertexCount,
                width: parseFloat(width as string),
                height: parseFloat(height as string),
                depth: parseFloat(depth as string),
                materialName,
            });
        });

        // Sort by vertex count (highest first = likely main body)
        meshes.sort((a, b) => b.vertexCount - a.vertexCount);

        // Log each mesh with analysis
        meshes.forEach((mesh, index) => {
            const isLikelyBody = index === 0 && mesh.vertexCount > 5000;
            const tag = isLikelyBody ? '🎯 ANA GÖVDE' : mesh.vertexCount < 1000 ? '📍 Detay/Dikiş' : '📦 Parça';

            console.log(
                `${index + 1}. [${mesh.name}] - ${tag}\n` +
                `   Vertex: ${mesh.vertexCount.toLocaleString()}\n` +
                `   Boyut: ${mesh.width} x ${mesh.height} x ${mesh.depth}\n` +
                `   Materyal: ${mesh.materialName}`
            );
        });

        console.log('🧩 ═══════════════════════════════════════════════════════\n');

        // Also log as a table for easier reading
        console.table(meshes.map(m => ({
            'Mesh': m.name,
            'Vertex': m.vertexCount,
            'W': m.width,
            'H': m.height,
            'D': m.depth,
            'Material': m.materialName
        })));

    }, [scene, currentProduct]);

    // 1) Materyalleri klonla, PBR uygula ve whitelist'e al
    useLayoutEffect(() => {
        baseMaterialsRef.current = [];

        scene.traverse((child) => {
            if (!(child instanceof THREE.Mesh) || !child.material) return;

            const materials = Array.isArray(child.material)
                ? child.material
                : [child.material];

            const cloned: THREE.Material[] = [];

            materials.forEach((mat) => {
                if (mat instanceof THREE.MeshStandardMaterial) {
                    const clone = mat.clone();
                    // ✅ PBR FIX: Clean Matte Look
                    clone.roughness = 1.0;
                    clone.metalness = 0.0;
                    clone.envMapIntensity = 0.1;

                    baseMaterialsRef.current.push(clone);
                    cloned.push(clone);
                } else {
                    cloned.push(mat.clone());
                }
            });

            child.material = Array.isArray(child.material) ? cloned : cloned[0];
        });

        // ✅ MEMORY CLEANUP: Dispose cloned materials on unmount
        return () => {
            baseMaterialsRef.current.forEach((mat) => {
                if (mat.map) mat.map.dispose();
                if (mat.normalMap) mat.normalMap.dispose();
                if (mat.roughnessMap) mat.roughnessMap.dispose();
                if (mat.metalnessMap) mat.metalnessMap.dispose();
                if (mat.aoMap) mat.aoMap.dispose();
                mat.dispose();
            });
            baseMaterialsRef.current = [];
            console.log('🧹 BaselineModel: Materials disposed');
        };
    }, [scene]);

    // 2) Rengi uygula
    useLayoutEffect(() => {
        applyTShirtColor(garmentColor, baseMaterialsRef);
    }, [garmentColor]);

    // 3) Unified Interaction Surface (Merged Mesh) - DYNAMIC TARGETING
    const targetMesh = useMemo(() => {
        const geometries: THREE.BufferGeometry[] = [];

        // ✅ DEBUG: Log product info for troubleshooting
        console.log('🔍 PRODUCT DEBUG:', {
            name: currentProduct?.name,
            category: currentProduct?.category,
            print_areas: currentProduct?.print_areas ? Object.keys(currentProduct.print_areas) : 'none'
        });

        // ✅ T-SHIRT DETECTION: Very broad matching to ensure detection
        const productName = currentProduct?.name?.toLowerCase() || '';
        const productCategory = currentProduct?.category?.toLowerCase() || '';

        const isTShirt =
            productCategory === 'tshirt' ||
            productCategory === 't-shirt' ||
            productCategory === 'clothing' ||
            productCategory === 'apparel' ||
            productName.includes('t-shirt') ||
            productName.includes('tişört') ||
            productName.includes('tshirt') ||
            productName.includes('cotton') ||
            productName.includes('shirt'); // Broadest match

        // ✅ UPDATED: Based on Mesh Analyzer results for CURRENT model:
        // Object_2: 65,532 vertices (Main Body)
        // Object_3: 65,532 vertices (Back/Extra)
        // Object_4: 65,532 vertices (Outer layer - user's target)
        // Object_5: 41,297 vertices (Sleeves)
        // ALL of these are valid decal targets
        const TSHIRT_VALID_MESHES = ['Object_2', 'Object_3', 'Object_4', 'Object_5'];

        // Get target mesh names from product config or use T-Shirt override
        let targetMeshNames: string[];
        if (isTShirt) {
            // For T-Shirt, we don't use a simple list - we use the filter logic below
            targetMeshNames = []; // Will be filled dynamically
            console.log('👕 T-SHIRT MODU AKTİF! Hedef mesh\'ler:', TSHIRT_VALID_MESHES);
        } else {
            targetMeshNames = currentProduct?.print_areas
                ? Object.keys(currentProduct.print_areas)
                : DEFAULT_PRODUCT.targetMeshes;
            console.log('📦 STANDART MOD: DB mesh isimleri kullanılıyor');
        }

        console.log('🎯 Hedef Mesh Araniyor:', isTShirt ? 'T-SHIRT ÖZEL' : targetMeshNames, '(Ürün:', currentProduct?.name || 'Varsayılan', ')');

        // Collect all mesh names for debugging
        const foundMeshNames: string[] = [];
        const allMeshNames: string[] = [];

        // ✅ FALLBACK: Track largest mesh by vertex count for auto-targeting
        let largestMesh: THREE.Mesh | null = null;
        let largestVertexCount = 0;

        scene.traverse((child) => {
            if (!(child instanceof THREE.Mesh) || !child.geometry) return;

            const meshName = child.name;
            allMeshNames.push(meshName);

            // Track largest mesh for fallback
            const vertexCount = child.geometry.attributes.position?.count || 0;
            if (vertexCount > largestVertexCount) {
                largestVertexCount = vertexCount;
                largestMesh = child;
            }

            // ✅ T-SHIRT MODE: Use updated mesh list based on current model
            if (isTShirt) {
                // Simply check if mesh is in our valid list
                const isValidTShirtMesh = TSHIRT_VALID_MESHES.includes(meshName);

                if (isValidTShirtMesh) {
                    foundMeshNames.push(meshName);
                    const geom = child.geometry.clone();
                    child.updateMatrixWorld();
                    geom.applyMatrix4(child.matrixWorld);
                    geometries.push(geom);
                }
            } else {
                // Non T-Shirt: use targetMeshNames from DB
                const isTarget = targetMeshNames.includes(meshName);
                if (isTarget) {
                    foundMeshNames.push(meshName);
                    const geom = child.geometry.clone();
                    child.updateMatrixWorld();
                    geom.applyMatrix4(child.matrixWorld);
                    geometries.push(geom);
                }
            }
        });

        // Debug output
        console.log('📋 Modeldeki tüm mesh\'ler:', allMeshNames);

        if (foundMeshNames.length > 0) {
            console.log('✅ Mesh Bulundu:', foundMeshNames);
        } else {
            console.warn('⚠️ Hedef mesh bulunamadı! Fallback: En büyük mesh kullanılıyor.');

            // ✅ FALLBACK: Use largest mesh if no match found
            if (largestMesh !== null) {
                const fallbackMesh: THREE.Mesh = largestMesh;
                console.log('🔄 Fallback Mesh:', fallbackMesh.name, '(Vertex:', largestVertexCount, ')');
                const geom = fallbackMesh.geometry.clone();
                fallbackMesh.updateMatrixWorld();
                geom.applyMatrix4(fallbackMesh.matrixWorld);
                geometries.push(geom);
            }
        }

        if (geometries.length === 0) return null;

        const mergedGeometry = mergeGeometries(geometries);

        // ✅ WORKING (8c4f9ca): Material for raycasting only, Decal uses its own rendering
        const material = new THREE.MeshBasicMaterial({
            visible: false,          // ✅ WORKING: Invisible but raycast-able
            opacity: 0,
            transparent: true,
            depthWrite: false,
        });

        const mesh = new THREE.Mesh(mergedGeometry, material);
        mesh.position.set(0, 0, 0);
        mesh.rotation.set(0, 0, 0);
        mesh.scale.set(1, 1, 1);

        return mesh;
    }, [scene, currentProduct]);

    // Update refs for handlers
    useLayoutEffect(() => {
        targetMeshRef.current = targetMesh;
        if (targetMesh) {
            boundsRef.current = new THREE.Box3().setFromObject(targetMesh);
        } else {
            boundsRef.current = null;
        }

        // ✅ MEMORY CLEANUP: Dispose merged geometry on unmount
        return () => {
            if (targetMesh) {
                targetMesh.geometry?.dispose();
                if (targetMesh.material instanceof THREE.Material) {
                    targetMesh.material.dispose();
                }
                console.log('🧹 BaselineModel: Target mesh disposed');
            }
            targetMeshRef.current = null;
            boundsRef.current = null;
        };
    }, [targetMesh]);

    // 4) Center-Camera Spawn Logic
    useEffect(() => {
        if (layers.length > prevLayerCount.current) {
            const newLayerId = layers[layers.length - 1].id;
            const targetMesh = targetMeshRef.current;

            if (targetMesh) {
                raycasterRef.current.setFromCamera(new THREE.Vector2(0, 0), camera);
                const hits = raycasterRef.current.intersectObject(targetMesh, true);

                if (hits.length > 0) {
                    const hit = hits[0];
                    const hitPointLocal = targetMesh.worldToLocal(hit.point.clone());
                    const normal = hit.face?.normal.clone().transformDirection(targetMesh.matrixWorld);

                    updateLayerTransform(newLayerId, {
                        position: [hitPointLocal.x, hitPointLocal.y, hitPointLocal.z],
                        normal: normal ? [normal.x, normal.y, normal.z] : undefined,
                    });
                } else {
                    updateLayerTransform(newLayerId, {
                        position: [0, 0.2, 0.15],
                    });
                }
            }
        }
        prevLayerCount.current = layers.length;
    }, [layers.length, layers, camera, updateLayerTransform]);

    // 5) Pointer move
    const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
        if (!draggingLayerId) return;
        pointer.current.copy(e.pointer);
    };

    // 👻 Ghost Click Handler
    const handleGhostClick = (e: ThreeEvent<PointerEvent>) => {
        if (!pendingLayer || !targetMesh) return;
        e.stopPropagation();

        const hitPointLocal = targetMesh.worldToLocal(e.point.clone());
        const normal = e.face?.normal.clone().transformDirection(targetMesh.matrixWorld);

        confirmPendingLayer(
            [hitPointLocal.x, hitPointLocal.y, hitPointLocal.z],
            normal ? [normal.x, normal.y, normal.z] : undefined
        );
    };

    // 6) Drag başlangıcı
    const handleLayerPointerDown = (e: ThreeEvent<PointerEvent>, layerId: string) => {
        if (e.button !== 0) return;
        e.stopPropagation();

        if (orbitControlsRef && orbitControlsRef.current) {
            orbitControlsRef.current.enabled = false;
        }

        startDraggingLayer(layerId);
    };

    // 7) Drag bitişi
    const handlePointerUp = (e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();

        if (dragCommitRef.current) {
            updateLayerTransform(dragCommitRef.current.id, {
                position: dragCommitRef.current.position,
                normal: dragCommitRef.current.normal,
            });
            dragCommitRef.current = null;
        }

        stopDraggingLayer();

        if (orbitControlsRef && orbitControlsRef.current) {
            orbitControlsRef.current.enabled = true;
        }
    };

    // 8) ✅ PERFORMANS: useFrame optimizasyonu (Direct Mutation)
    useFrame((state) => {
        frameCountRef.current++;

        // --- Animation Logic ---
        const group = animationGroupRef.current;
        if (group) {
            const time = state.clock.elapsedTime * animationSpeed;

            if (animationType === 'walk') {
                group.rotation.y = Math.sin(time) * 0.4;
                group.position.y = Math.abs(Math.sin(time * 4)) * 0.05;
            } else if (animationType === 'waves') {
                group.rotation.z = Math.sin(time * 0.5) * 0.05;
                group.rotation.x = Math.cos(time * 0.3) * 0.05;
                group.position.y = Math.sin(time) * 0.05;
            } else if (animationType === 'knit') {
                const s = 1 + Math.sin(time * 2) * 0.02;
                group.scale.setScalar(s);
                group.rotation.set(0, 0, 0);
                group.position.set(0, 0, 0);
            } else {
                group.position.set(0, 0, 0);
                group.rotation.set(0, 0, 0);
                group.scale.set(1, 1, 1);
            }
        }

        const targetMesh = targetMeshRef.current;

        // Kamera içinde mi kontrolü (Her frame değil, her 5 frame'de bir)
        if (targetMesh && boundsRef.current && frameCountRef.current % 5 === 0) {
            const inside = boundsRef.current.containsPoint(camera.position);
            if (inside !== isCameraInside) {
                setIsCameraInside(inside);
            }
        }

        // ✅ FIX: Sadece drag veya ghost sırasında raycast yap
        if ((!draggingLayerId && !pendingLayer) || !targetMesh) return;

        // Throttling: Her 2 frame'de bir raycast
        if (frameCountRef.current % 2 !== 0) return;

        raycasterRef.current.setFromCamera(pointer.current, camera);
        const hits = raycasterRef.current.intersectObject(targetMesh, true);
        if (!hits.length) {
            if (pendingLayer && ghostMeshRef.current) {
                ghostMeshRef.current.visible = false;
            }
            return;
        }

        const hit = hits[0];
        const hitPointLocal = targetMesh.worldToLocal(hit.point.clone());
        const normal = hit.face?.normal.clone().transformDirection(targetMesh.matrixWorld);

        if (pendingLayer && ghostMeshRef.current) {
            ghostMeshRef.current.visible = true;
            ghostMeshRef.current.position.set(hitPointLocal.x, hitPointLocal.y, hitPointLocal.z);

            if (normal) {
                const n = new THREE.Vector3(normal.x, normal.y, normal.z).normalize();
                const { rotation } = calculateDecalRotation(n, 0);
                ghostMeshRef.current.rotation.set(rotation[0], rotation[1], rotation[2]);
            }
            return;
        }

        if (!draggingLayerId) return;
        const activeMesh = layerRefs.current[draggingLayerId];

        if (activeMesh) {
            activeMesh.position.set(hitPointLocal.x, hitPointLocal.y, hitPointLocal.z);

            if (normal) {
                const n = new THREE.Vector3(normal.x, normal.y, normal.z).normalize();
                const layer = layers.find(l => l.id === draggingLayerId);
                const rotationZ = layer?.rotationZ || 0;

                const { rotation: [rx, ry, rz], scaleX } = calculateDecalRotation(n, rotationZ);

                activeMesh.rotation.set(rx, ry, rz);

                if (layer) {
                    const manualFlipX = layer.flipX ? -1 : 1;
                    const manualFlipY = layer.flipY ? -1 : 1;
                    activeMesh.scale.set(
                        layer.scale * scaleX * manualFlipX,
                        layer.scale * manualFlipY,
                        0.15 // Consistent depth
                    );
                }
            }

            dragCommitRef.current = {
                id: draggingLayerId,
                position: [hitPointLocal.x, hitPointLocal.y, hitPointLocal.z] as [number, number, number],
                normal: normal ? ([normal.x, normal.y, normal.z] as [number, number, number]) : undefined,
            };
        }
    });

    return (
        <Center
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerDown={pendingLayer ? handleGhostClick : undefined}
        >
            <group ref={animationGroupRef}>
                <primitive object={scene} scale={scale} position={position} />
                {targetMesh && (
                    <primitive
                        object={targetMesh}
                        scale={scale}
                        position={position}
                    />
                )}
            </group>

            {targetMesh &&
                !isCameraInside &&
                layers
                    .filter(layer => layer.visible !== false)
                    .map((layer: Layer, index) => {
                        const isDragging = draggingLayerId === layer.id;
                        return (
                            <React.Fragment key={layer.id}>
                                {createPortal(
                                    isDragging ? (
                                        <DragProxy
                                            layer={layer}
                                            onRef={(mesh) => { layerRefs.current[layer.id] = mesh; }}
                                            onPointerDown={(e) => handleLayerPointerDown(e, layer.id)}
                                        />
                                    ) : (
                                        <LayerDecal
                                            layer={layer}
                                            index={index}
                                            onRef={(mesh) => { layerRefs.current[layer.id] = mesh; }}
                                            onPointerDown={(e) => handleLayerPointerDown(e, layer.id)}
                                        />
                                    ),
                                    targetMesh
                                )}
                            </React.Fragment>
                        );
                    })}

            {pendingLayer && targetMesh && createPortal(
                <LayerDecal
                    layer={{
                        id: 'ghost',
                        type: pendingLayer.type,
                        src: pendingLayer.src,
                        position: [0, 0, 0],
                        rotation: [0, 0, 0],
                        scale: 0.2,
                        visible: true,
                        locked: false,
                        flipX: false,
                        flipY: false
                    }}
                    index={999}
                    onRef={(mesh) => { ghostMeshRef.current = mesh; }}
                />,
                targetMesh
            )}
        </Center>
    );
}
