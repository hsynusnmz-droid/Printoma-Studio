'use client';
import React from 'react';
import { Decal, useTexture } from '@react-three/drei';
import { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { Layer } from '@/store/useStore';
import { calculateDecalRotation } from '@/utils/geometry';

interface LayerDecalProps {
    layer: Layer;
    onRef?: (mesh: THREE.Mesh) => void;
    index?: number; // Optional, kept for compatibility but not used in material
    onPointerDown?: (e: ThreeEvent<PointerEvent>) => void;
}

export function LayerDecal({ layer, onRef, onPointerDown }: LayerDecalProps) {
    const baseTexture = useTexture(layer.src) as THREE.Texture;

    // Clone and configure texture in useMemo to avoid mutation side-effects on original texture
    const configuredTexture = React.useMemo(() => {
        const t = baseTexture.clone();
        t.colorSpace = THREE.SRGBColorSpace;
        t.flipY = false;
        t.anisotropy = 16; // ✅ FIX: High quality at oblique angles
        // ✅ PERFORMANCE: Enable mipmaps for efficient GPU texture filtering
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.magFilter = THREE.LinearFilter;
        t.generateMipmaps = true;
        t.needsUpdate = true;
        return t;
    }, [baseTexture]);

    React.useEffect(() => {
        return () => {
            configuredTexture.dispose();
        };
    }, [configuredTexture]);

    // ✅ FIX #2: Rotation ve Scale hesaplaması (Mirror Correction)
    const { rotation, scaleX } = React.useMemo(() => {
        if (!layer.normal) {
            // Normal yoksa default
            return { rotation: layer.rotation, scaleX: 1 };
        }

        const n = new THREE.Vector3(...layer.normal).normalize();
        return calculateDecalRotation(n, layer.rotationZ || 0);
    }, [layer.normal, layer.rotation, layer.rotationZ]);

    const materialRef = React.useRef<THREE.MeshStandardMaterial | null>(null);

    // Material'i 'Decal' olarak işaretle (Renk değişiminden etkilenmemesi için)
    React.useLayoutEffect(() => {
        if (materialRef.current) {
            materialRef.current.userData.isDecal = true;
        }
    }, []);

    // 🔍 DEBUG: Decal render logging
    React.useEffect(() => {
        const finalScale = [
            layer.scale * scaleX * (layer.flipX ? -1 : 1),
            layer.scale * (layer.flipY ? -1 : 1),
            0.15
        ];

        const imgInfo = configuredTexture.image as HTMLImageElement | undefined;
        const textureInfo = imgInfo ? `${imgInfo.width}x${imgInfo.height}` : 'Loading...';

        console.log(
            `🎨 DECAL RENDER [${layer.id.slice(0, 8)}...]\n` +
            `   📍 Position: [${layer.position.map(p => p.toFixed(3)).join(', ')}]\n` +
            `   📐 Scale: [${finalScale.map(s => s.toFixed(3)).join(', ')}]\n` +
            `   🔄 Rotation: [${rotation.map(r => (r * 180 / Math.PI).toFixed(1)).join('°, ')}°]\n` +
            `   🖼️ Texture: ${textureInfo}\n` +
            `   👁️ Visible: ${layer.visible !== false}`
        );

        // Additional warning for potentially problematic values
        if (layer.scale < 0.01) {
            console.warn(`⚠️ DECAL [${layer.id.slice(0, 8)}]: Scale çok küçük! (${layer.scale})`);
        }
        if (layer.position.every(p => Math.abs(p) < 0.001)) {
            console.warn(`⚠️ DECAL [${layer.id.slice(0, 8)}]: Position sıfırda! Model merkezi dışında olabilir.`);
        }
    }, [layer, rotation, scaleX, configuredTexture]);

    return (
        <Decal
            ref={(mesh) => {
                if (mesh && onRef) onRef(mesh as THREE.Mesh);
            }}
            position={layer.position}
            rotation={rotation}
            scale={[
                layer.scale * scaleX * (layer.flipX ? -1 : 1),
                layer.scale * (layer.flipY ? -1 : 1),
                0.15, // ✅ FIX: Constant depth to prevent stretching on curves
            ]}
            onPointerDown={(e) => {
                e.stopPropagation(); // ✅ STRICT: Prevent bleed-through to T-shirt
                onPointerDown?.(e);
            }}
            onPointerUp={(e) => {
                e.stopPropagation();
            }}
        >
            <meshStandardMaterial
                ref={materialRef}
                map={configuredTexture}
                transparent
                polygonOffset
                polygonOffsetFactor={-4} // ✅ WORKING: From commit 8c4f9ca
                depthTest={true}         // ✅ WORKING: Must be true for proper occlusion
                depthWrite={false}
                roughness={0.9}          // ✅ WORKING: Fabric texture
                metalness={0}
                side={THREE.FrontSide}   // ✅ WORKING: Only outer surface
            />
        </Decal>
    );
}