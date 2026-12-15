import * as THREE from 'three'

/** PBR palette matched to the renders (PDF p48 to p50): champagne bronze fins and crown,
 *  warm sand cladding, blue grey reflective glass, glass balustrades, warm interiors. */
export type LightMode = 'day' | 'evening' | 'night'

const std = (name: string, p: THREE.MeshStandardMaterialParameters) => {
  const m = new THREE.MeshStandardMaterial(p); m.name = name; return m
}
const phys = (name: string, p: THREE.MeshPhysicalMaterialParameters) => {
  const m = new THREE.MeshPhysicalMaterial(p); m.name = name; return m
}

/** Marks a material for a procedural texture, generated in the browser only (components/textures.ts). */
const tex = <T extends THREE.Material>(m: T, kind: string) => { m.userData.procTex = kind; return m }

export const createMaterials = () => {
  const M = {
    bronze: std('MAT_Bronze_Champagne', { color: '#c79c6c', metalness: 0.9, roughness: 0.3 }),
    bronzeDark: std('MAT_Bronze_Dark', { color: '#6e5038', metalness: 0.8, roughness: 0.4 }),
    cladding: std('MAT_Cladding_Champagne', { color: '#d6bd98', metalness: 0.35, roughness: 0.42 }),
    fluted: std('MAT_Fluted_Screen', { color: '#dcc4a0', metalness: 0.6, roughness: 0.3 }),
    wallExt: std('MAT_Wall_Exterior', { color: '#dcc7a8', metalness: 0.15, roughness: 0.55 }),
    wallInt: std('MAT_Wall_Interior', { color: '#efe9df', roughness: 0.85 }),
    logoWhite: std('MAT_Logo_White_Letters', { color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.05, roughness: 0.35 }),
    logoBlue: std('MAT_Logo_Blue', { color: '#00a5e0', emissive: '#00a5e0', emissiveIntensity: 0.05, roughness: 0.35, metalness: 0.05 }),
    led: std('MAT_LED_Strip', { color: '#ffd6a0', emissive: '#ffb062', emissiveIntensity: 0, roughness: 0.4 }),
    ceiling: std('MAT_Ceiling_Light', { color: '#f2ebe0', emissive: '#ffcf96', emissiveIntensity: 0, roughness: 0.9 }),
    floorPlan: std('MAT_Floor_Plan', { color: '#ffffff', roughness: 0.85 }),
    slab: std('MAT_Slab_Edge', { color: '#eadcc6', metalness: 0.05, roughness: 0.6 }),
    glass: phys('MAT_Glass_Facade', {
      color: '#6d8ba3', metalness: 0.75, roughness: 0.04, transparent: true, opacity: 0.86, side: THREE.DoubleSide,
      envMapIntensity: 1.5, clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false,
    }),
    glassRail: phys('MAT_Glass_Balustrade', {
      color: '#cfe0e6', metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide,
    }),
    interior: std('MAT_Interior', { color: '#7d6c5a', roughness: 0.9, emissive: '#ffb066', emissiveIntensity: 0 }),
    interiorAmenity: std('MAT_Interior_Amenity', { color: '#d8c7ae', roughness: 0.85, emissive: '#ffc27a', emissiveIntensity: 0 }),
    refuge: std('MAT_Refuge_Soffit', { color: '#cbbba3', roughness: 0.8, emissive: '#ffcf8a', emissiveIntensity: 0 }),
    louvre: std('MAT_Service_Louvre', { color: '#a58564', metalness: 0.7, roughness: 0.45 }),
    core: std('MAT_Core_Plaster', { color: '#cdbfae', roughness: 0.8 }),
    podiumWall: std('MAT_Podium_Wall', { color: '#3c342d', roughness: 0.9, side: THREE.DoubleSide }),
    retailGlass: phys('MAT_Retail_Glass', {
      color: '#a7b6c0', metalness: 0.6, roughness: 0.05, transparent: true, opacity: 0.32,
      emissive: '#ffb45e', emissiveIntensity: 0, depthWrite: false, side: THREE.DoubleSide,
    }),
    deck: std('MAT_Deck_Paving', { color: '#cbbfa9', roughness: 0.85 }),
    deckTimber: tex(std('MAT_Deck_Timber_Ipe', { color: '#5b3b27', roughness: 0.72 }), 'wood'),
    lawn: std('MAT_Lawn', { color: '#6f8d43', roughness: 1 }),
    planter: std('MAT_Planter_Stone', { color: '#b7aa96', roughness: 0.8 }),
    shrub: std('MAT_Shrub', { color: '#3f6326', roughness: 1 }),
    foliage: std('MAT_Tree_Foliage', { color: '#5d7f34', roughness: 1 }),
    palm: std('MAT_Palm_Frond', { color: '#4e7a2c', roughness: 1, side: THREE.DoubleSide }),
    trunk: std('MAT_Tree_Trunk', { color: '#6b5440', roughness: 1 }),
    track: std('MAT_Jogging_Track', { color: '#a5523b', roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    paving: std('MAT_Driveway_Paver', { color: '#a9a49b', roughness: 0.92 }),
    footpath: std('MAT_Footpath', { color: '#bdb6aa', roughness: 0.9 }),
    asphalt: std('MAT_Road_Asphalt', { color: '#3b3b3e', roughness: 0.95 }),
    markingYellow: std('MAT_Road_Marking_Yellow', { color: '#e3b52a', roughness: 0.7 }),
    marking: std('MAT_Road_Marking', { color: '#e8e4da', roughness: 0.7 }),
    boundary: std('MAT_Boundary_Wall', { color: '#d6cfc2', roughness: 0.85 }),
    ground: std('MAT_Ground', { color: '#77766f', roughness: 1 }),
    amenityLand: std('MAT_Amenity_Open_Space', { color: '#b9a98f', roughness: 1 }),
    context: phys('MAT_Context_Illustrative', {
      color: '#e4e6e8', roughness: 0.9, transparent: true, opacity: 0.16, depthWrite: false,
    }),
    lamp: std('MAT_Lamp', { color: '#fff1d6', emissive: '#ffd59a', emissiveIntensity: 0 }),
    highlight: std('MAT_Highlight', { color: '#ff7a1a', emissive: '#ff5a10', emissiveIntensity: 0.6, roughness: 0.5 }),
    // ---- interiors (finishes are illustrative: the PDF gives layouts, not specifications) ----
    woodFloor: tex(std('MAT_Floor_Oak', { color: '#c9a27a', roughness: 0.42 }), 'wood'),
    marble: tex(std('MAT_Marble_Statuario', { color: '#f1ede6', roughness: 0.16 }), 'marble'),
    marbleFloor: tex(std('MAT_Floor_Marble', { color: '#ece6dc', roughness: 0.14 }), 'marbleTile'),
    epoxy: tex(std('MAT_Parking_Epoxy', { color: '#9a9c9e', roughness: 0.55 }), 'concrete'),
    stoneDark: std('MAT_Stone_Dark', { color: '#38332f', roughness: 0.35 }),
    ceramic: std('MAT_Ceramic', { color: '#e8e1d6', roughness: 0.3 }),
    whiteGloss: std('MAT_Lacquer_White', { color: '#f3f0ea', roughness: 0.25 }),
    woodDark: tex(std('MAT_Walnut', { color: '#6b4a33', roughness: 0.5 }), 'wood'),
    woodLight: tex(std('MAT_Ash', { color: '#c8a985', roughness: 0.5 }), 'wood'),
    rampWall: std('MAT_Ramp_Plaster', { color: '#d6cab8', roughness: 0.75, side: THREE.DoubleSide }),
    wallPanel: std('MAT_Wall_Panel', { color: '#e6dccd', roughness: 0.8 }),
    fabricLight: tex(std('MAT_Fabric_Ivory', { color: '#ddd3c4', roughness: 0.95 }), 'fabric'),
    fabricDark: tex(std('MAT_Fabric_Taupe', { color: '#7a6a5a', roughness: 0.95 }), 'fabric'),
    fabricAccent: tex(std('MAT_Fabric_Cognac', { color: '#9c6a43', roughness: 0.9 }), 'fabric'),
    leather: std('MAT_Leather', { color: '#4a3326', roughness: 0.55 }),
    boucle: tex(std('MAT_Fabric_Boucle', { color: '#efe8dc', roughness: 1 }), 'fabric'),
    velvetGreen: phys('MAT_Velvet_Olive', { color: '#5f6b3c', roughness: 0.85, sheen: 1, sheenRoughness: 0.5, sheenColor: new THREE.Color('#a9b47a') }),
    ceilingWarm: std('MAT_Ceiling_Warm_Lacquer', { color: '#dcc6a4', metalness: 0.2, roughness: 0.4, emissive: '#5a4128', emissiveIntensity: 0.35, side: THREE.DoubleSide }),
    champagneMetal: std('MAT_Champagne_Bronze_Panel', { color: '#c3a27a', metalness: 0.85, roughness: 0.32 }),
    deskBronze: std('MAT_Bronze_Polished_Desk', { color: '#b98d55', metalness: 1, roughness: 0.16 }),
    marbleInlay: std('MAT_Marble_Inlay_Grigio', { color: '#57504a', roughness: 0.12 }),
    linen: std('MAT_Linen', { color: '#f4f0e9', roughness: 0.95 }),
    rug: tex(std('MAT_Rug', { color: '#b9a891', roughness: 1 }), 'rug'),
    rugKids: std('MAT_Rug_Kids', { color: '#9fc4c2', roughness: 1 }),
    sheer: std('MAT_Sheer_Curtain', { color: '#f6f2ea', roughness: 1, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
    artCanvas: tex(std('MAT_Art_Canvas', { color: '#ffffff', roughness: 0.9 }), 'art'),
    tvScreen: std('MAT_TV_Screen', { color: '#0b0c0e', roughness: 0.12, metalness: 0.3 }),
    courtBlue: std('MAT_Pickleball_Court_Blue', { color: '#2f63a8', roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    courtGreen: std('MAT_Pickleball_Surround_Green', { color: '#3f7a4f', roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }),
    courtLine: std('MAT_Court_Line_White', { color: '#f4f4f0', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }),
    fenceMesh: std('MAT_Fence_Chainlink_Black', { color: '#141416', roughness: 0.6, metalness: 0.4, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }),
    netMesh: std('MAT_Court_Net', { color: '#101010', roughness: 0.8, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }),
    louvreWood: tex(std('MAT_Timber_Louvre', { color: '#b9814f', roughness: 0.55 }), 'wood'),
    graphite: std('MAT_Graphite_Band', { color: '#2f2d2b', roughness: 0.55, metalness: 0.2 }),
    creamGRC: std('MAT_Cream_GRC_Ribbon', { color: '#efe5d3', roughness: 0.45 }),
    stoneBeige: tex(std('MAT_Stone_Beige_Textured', { color: '#d8c7aa', roughness: 0.82 }), 'concrete'),
    whiteColumn: std('MAT_White_Column', { color: '#f2eee7', roughness: 0.5 }),
    blackMetal: std('MAT_Black_Metal', { color: '#1c1c1e', roughness: 0.35, metalness: 0.7 }),
    plantLeaf: std('MAT_Indoor_Plant', { color: '#3e6a2b', roughness: 0.8, flatShading: true }),
    gymRubber: std('MAT_Gym_Rubber', { color: '#252527', roughness: 0.8 }),
    ttBlue: std('MAT_Table_Tennis', { color: '#1f4a78', roughness: 0.5 }),
    feltGreen: std('MAT_Felt', { color: '#1d6a4b', roughness: 1 }),
    canvas: std('MAT_Umbrella', { color: '#efe7da', roughness: 1, side: THREE.DoubleSide }),
    kidsA: std('MAT_Kids_A', { color: '#f2b84b', roughness: 0.6 }),
    kidsB: std('MAT_Kids_B', { color: '#e8796a', roughness: 0.6 }),
    kidsC: std('MAT_Kids_C', { color: '#6fb1c9', roughness: 0.6 }),
    kidsFloor: std('MAT_Kids_Rubber', { color: '#c9895e', roughness: 0.9 }),
    mirror: std('MAT_Mirror', { color: '#ffffff', metalness: 1, roughness: 0.03 }),
    liftPanel: std('MAT_Lift_Bronze_Panel', { color: '#a9825a', metalness: 0.85, roughness: 0.28 }),
    glassClear: phys('MAT_Glass_Clear', { color: '#e9f1f3', metalness: 0, roughness: 0.02, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }),
    water: phys('MAT_Pool_Water', { color: '#2f9fbd', metalness: 0.1, roughness: 0.04, transparent: true, opacity: 0.72, clearcoat: 1, depthWrite: false }),
    poolTile: tex(std('MAT_Pool_Tile', { color: '#8fd0dc', roughness: 0.3 }), 'tile'),
    carWhite: phys('MAT_Car_White', { color: '#e9e9e7', metalness: 0.4, roughness: 0.3, clearcoat: 1 }),
    carBlack: phys('MAT_Car_Black', { color: '#141518', metalness: 0.6, roughness: 0.3, clearcoat: 1 }),
    carGrey: phys('MAT_Car_Grey', { color: '#6c7074', metalness: 0.7, roughness: 0.3, clearcoat: 1 }),
    carChampagne: phys('MAT_Car_Champagne', { color: '#b59a78', metalness: 0.75, roughness: 0.3, clearcoat: 1 }),
    carBlue: phys('MAT_Car_Blue', { color: '#24364f', metalness: 0.6, roughness: 0.3, clearcoat: 1 }),
    carRed: phys('MAT_Car_Red', { color: '#7a1c1c', metalness: 0.5, roughness: 0.3, clearcoat: 1 }),
    carGlass: std('MAT_Car_Glass', { color: '#12181d', metalness: 0.8, roughness: 0.08 }),
    tyre: std('MAT_Tyre', { color: '#141414', roughness: 0.9 }),
    parkLine: std('MAT_Parking_Line', { color: '#f0f0ea', roughness: 0.6 }),
    // light emitting parts stay lit in every mode (interior lights are on in the renders)
    glowShade: std('MAT_Lamp_Shade', { color: '#fff4e0', emissive: '#ffd9a3', emissiveIntensity: 1.6, roughness: 0.9 }),
    glowDown: std('MAT_Downlight', { color: '#ffffff', emissive: '#ffe6c4', emissiveIntensity: 4, roughness: 0.9 }),
    glowStrip: std('MAT_Cove_LED', { color: '#ffffff', emissive: '#ffcf8f', emissiveIntensity: 3, roughness: 0.9 }),
    glowTube: std('MAT_Parking_Tube', { color: '#ffffff', emissive: '#f4f8ff', emissiveIntensity: 3, roughness: 0.9 }),
    glowHead: std('MAT_Car_Headlight', { color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.4, roughness: 0.3 }),
    glowTail: std('MAT_Car_Taillight', { color: '#5a0d0d', emissive: '#ff1a10', emissiveIntensity: 0.25, roughness: 0.3 }),
    // ---- drop off / porte cochere (reference: arrival render) ----
    graniteBlack: tex(phys('MAT_Granite_Black_Galaxy', { color: '#1b1a19', metalness: 0.05, roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.1, envMapIntensity: 0.45 }), 'granite'),
    marbleNero: tex(phys('MAT_Floor_Marble_Nero', { color: '#262524', metalness: 0.0, roughness: 0.22, clearcoat: 0.3, clearcoatRoughness: 0.1, envMapIntensity: 0.1 }), 'darkMarbleTile'),
    canopySoffit: tex(std('MAT_Canopy_Soffit_Champagne', { color: '#e6d5b8', metalness: 0.4, roughness: 0.34 }), 'linearPanel'),
    goldSmooth: std('MAT_Gold_Mirror', { color: '#f0c46e', metalness: 1, roughness: 0.06 }),
    goldLining: std('MAT_Gold_Lining', { color: '#e9b860', metalness: 1, roughness: 0.14, side: THREE.DoubleSide }),
    goldPolished: std('MAT_Gold_Polished', { color: '#e8bd6a', metalness: 1, roughness: 0.1 }),
    brass: std('MAT_Brass_Satin', { color: '#c8a066', metalness: 0.95, roughness: 0.22 }),
    basalt: tex(std('MAT_Basalt_Rough', { color: '#33302d', roughness: 0.78, flatShading: true, side: THREE.DoubleSide }), 'basalt'),
    glassLobby: phys('MAT_Glass_Lobby', { color: '#e8dcc6', metalness: 0.15, roughness: 0.02, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.4 }),
    leafTropical: std('MAT_Tropical_Leaf', { color: '#2e5a22', roughness: 0.55, side: THREE.DoubleSide }),
    leafLight: std('MAT_Tropical_Leaf_Light', { color: '#5f8f35', roughness: 0.6, side: THREE.DoubleSide }),
    flowerRed: std('MAT_Flower_Anthurium', { color: '#d23a1c', roughness: 0.4 }),
    soil: std('MAT_Planter_Soil', { color: '#2a2219', roughness: 1 }),
    chrome: std('MAT_Chrome', { color: '#e6e6e6', metalness: 1, roughness: 0.06 }),
    carGraphite: phys('MAT_Car_Graphite', { color: '#3a3d42', metalness: 0.6, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 }),
    carSilver: phys('MAT_Car_Silver', { color: '#a9adb2', metalness: 0.75, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.05 }),
    carPearl: phys('MAT_Car_Pearl_White', { color: '#e9e7e2', metalness: 0.2, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.04 }),
    carPiano: phys('MAT_Car_Black_Piano', { color: '#0b0c0e', metalness: 0.55, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.03 }),
    glowTailBright: std('MAT_Car_Taillight_Lit', { color: '#5a0d0d', emissive: '#ff2014', emissiveIntensity: 3.2, roughness: 0.3 }),
    glowSconce: std('MAT_Sconce_Glow', { color: '#ffffff', emissive: '#ffc98a', emissiveIntensity: 5, roughness: 0.5 }),
    mangrove: std('MAT_Mangrove_Canopy', { color: '#ffffff', vertexColors: true, roughness: 1 }),
    // amenity deck interiors (client references: spa mosaic and onyx, banquet carpet and crystal, creche, gym)
    mosaic: tex(std('MAT_Mosaic_Bronze', { color: '#8a6a4c', roughness: 0.35, metalness: 0.15 }), 'mosaic'),
    onyx: tex(std('MAT_Onyx_Backlit', { color: '#f3dcc0', roughness: 0.18, emissive: '#ffb873', emissiveIntensity: 0.55 }), 'onyx'),
    carpet: tex(std('MAT_Carpet_Banquet', { color: '#d9c9ad', roughness: 1 }), 'carpet'),
    crystal: std('MAT_Crystal_Drop', { color: '#fff6e8', emissive: '#ffe2b0', emissiveIntensity: 1.6, roughness: 0.05, metalness: 0.2 }),
    frosted: phys('MAT_Glass_Frosted', { color: '#efe6d8', roughness: 0.5, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }),
    sage: std('MAT_Sage', { color: '#8d9a6c', roughness: 0.75 }),
    sageDark: std('MAT_Sage_Dark', { color: '#5f6e45', roughness: 0.8 }),
    terracotta: std('MAT_Terracotta_Velvet', { color: '#c07a4c', roughness: 0.9 }),
    plaster: std('MAT_Plaster_Cream', { color: '#efe5d4', roughness: 0.9 }),
    travertine: tex(std('MAT_Travertine', { color: '#e4d6c0', roughness: 0.45 }), 'marble'),
    bronzeTex: std('MAT_Bronze_Textured', { color: '#6a5440', metalness: 0.55, roughness: 0.55 }),
    mural: tex(std('MAT_Mural_Kids', { color: '#ffffff', roughness: 0.9 }), 'mural'),
    flame: std('MAT_Fire_Glow', { color: '#ffb35c', emissive: '#ff8a2a', emissiveIntensity: 3, roughness: 1 }),
    mudflat: std('MAT_Mudflat', { color: '#6b6250', roughness: 0.6 }),
    creek: phys('MAT_Creek_Water', { color: '#4d6b6a', metalness: 0.2, roughness: 0.08, clearcoat: 1 }),
  }
  return M
}
export type MaterialLib = ReturnType<typeof createMaterials>

/** Lighting mode changes emissive levels only; geometry never changes. */
export const applyMode = (M: MaterialLib, mode: LightMode) => {
  const k = mode === 'night' ? 1 : mode === 'evening' ? 0.35 : 0
  M.interior.emissiveIntensity = 2.2 * k
  M.interiorAmenity.emissiveIntensity = 2.6 * k
  M.refuge.emissiveIntensity = 1.4 * k
  M.lamp.emissiveIntensity = mode === 'day' ? 0 : 3
  M.glass.opacity = mode === 'night' ? 0.35 : mode === 'evening' ? 0.78 : 0.86
  // the podium sign's letters and icon are internally lit
  M.logoWhite.emissiveIntensity = mode === 'day' ? 0.05 : mode === 'evening' ? 0.6 : 1.1
  M.logoBlue.emissiveIntensity = mode === 'day' ? 0.05 : mode === 'evening' ? 0.5 : 0.9
  M.led.emissiveIntensity = mode === 'day' ? 0 : mode === 'evening' ? 1.2 : 3.5
  M.ceiling.emissiveIntensity = mode === 'day' ? 0 : mode === 'evening' ? 0.55 : 1.6
  M.glass.emissive = new THREE.Color('#ffb46a'); M.glass.emissiveIntensity = mode === 'night' ? 0.55 : mode === 'evening' ? 0.05 : 0
}
