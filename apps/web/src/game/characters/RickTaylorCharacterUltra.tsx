import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { loadDracoGLTF, precompileGLTFShaders } from "./DracoGLTFLoader";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import type { RickMotion, RickWeaponId } from "./RickTaylorCharacter";
import RickTaylorCharacter from "./RickTaylorCharacter";

const ULTRA_GLB_URL = "/rick-taylor-3D-2.glb";
const ULTRA_SCALE = 2.45;
function loadRickUltraGltf(): Promise<GLTF> {
  return loadDracoGLTF(ULTRA_GLB_URL, false);
}

const BONE_NAMES = [
  "Hips",
  "Spine",
  "Spine1",
  "Spine2",
  "Neck",
  "Head",
  "LeftShoulder",
  "LeftArm",
  "LeftArmTwist",
  "LeftForeArm",
  "LeftForeArmTwist",
  "LeftHand",
  "RightShoulder",
  "RightArm",
  "RightArmTwist",
  "RightForeArm",
  "RightForeArmTwist",
  "RightHand",
  "LeftUpLeg",
  "LeftLeg",
  "LeftFoot",
  "LeftToeBase",
  "RightUpLeg",
  "RightLeg",
  "RightFoot",
  "RightToeBase",
] as const;

type BoneName = (typeof BONE_NAMES)[number];

type MaterialBackup = {
  mat: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
  baseEmissive: THREE.Color;
  baseEmissiveIntensity: number;
  baseMetalness: number;
  baseRoughness: number;
  baseEnvMapIntensity: number;
};

type RigInstance = {
  scene: THREE.Object3D;
  bones: Partial<Record<BoneName, THREE.Object3D>>;
  boneRest: Partial<Record<BoneName, { pos: THREE.Vector3; quat: THREE.Quaternion }>>;
  weaponSocketRight: THREE.Object3D | null;
  materials: MaterialBackup[];
  fistMeshes: THREE.Mesh[];
  clonedGeometries: THREE.BufferGeometry[];
  mixer: THREE.AnimationMixer;
  walkAction: THREE.AnimationAction | null;
  jumpAction: THREE.AnimationAction | null;
  punchAction: THREE.AnimationAction | null;
};

const _tmpEuler = new THREE.Euler(0, 0, 0, "XYZ");
const _tmpQuat = new THREE.Quaternion();
const _punchRArmQuat = new THREE.Quaternion();
const _punchRForeQuat = new THREE.Quaternion();
const _punchRHandQuat = new THREE.Quaternion();
const _punchLArmQuat = new THREE.Quaternion();
const _punchLForeQuat = new THREE.Quaternion();
const _punchLHandQuat = new THREE.Quaternion();
const _poseLArmQ = new THREE.Quaternion();
const _poseLForeQ = new THREE.Quaternion();
const _poseRArmQ = new THREE.Quaternion();
const _poseRForeQ = new THREE.Quaternion();
const _poseRHandQ = new THREE.Quaternion();
const _poseLThighQ = new THREE.Quaternion();
const _poseLShinQ = new THREE.Quaternion();
const _poseLFootQ = new THREE.Quaternion();
const _poseRThighQ = new THREE.Quaternion();
const _poseRShinQ = new THREE.Quaternion();
const _poseRFootQ = new THREE.Quaternion();
const _walkLArmQ = new THREE.Quaternion();
const _walkLForeQ = new THREE.Quaternion();
const _walkRArmQ = new THREE.Quaternion();
const _walkRForeQ = new THREE.Quaternion();
const _walkLThighQ = new THREE.Quaternion();
const _walkLShinQ = new THREE.Quaternion();
const _walkLFootQ = new THREE.Quaternion();
const _walkRThighQ = new THREE.Quaternion();
const _walkRShinQ = new THREE.Quaternion();
const _walkRFootQ = new THREE.Quaternion();
const _chromeColor = new THREE.Color("#dce8fa");
const _chromeEmissive = new THREE.Color("#88addb");

// Verified kinematic quaternions solved directly on rick-taylor-3D-2.glb / rick-tailor-3D.glb (+Z forward, -X right, +X left)
// 1. Athletic fighting idle stance (legs brought neatly together before walking)
const Q_IDLE_L_ARM = new THREE.Quaternion(0.3273, -0.8636, 0.2593, 0.2826).normalize();
const Q_IDLE_L_FORE = new THREE.Quaternion(0.5814, 0.4366, 0.3529, 0.5889).normalize();
const Q_IDLE_R_ARM = new THREE.Quaternion(0.2538, 0.9359, -0.1538, 0.1899).normalize();
const Q_IDLE_R_FORE = new THREE.Quaternion(0.2308, -0.7459, -0.2962, 0.5502).normalize();
const Q_IDLE_L_UPLEG = new THREE.Quaternion(-0.0300, -0.0255, -0.1845, 0.9820).normalize();
const Q_IDLE_L_LEG = new THREE.Quaternion(0.0248, 0.0012, 0.0457, 0.9986).normalize();
const Q_IDLE_L_FOOT = new THREE.Quaternion(-0.0826, 0.0284, 0.0304, 0.9957).normalize();
const Q_IDLE_R_UPLEG = new THREE.Quaternion(-0.2163, 0.0034, 0.1500, 0.9647).normalize();
const Q_IDLE_R_LEG = new THREE.Quaternion(0.1217, 0.0195, -0.0862, 0.9886).normalize();
const Q_IDLE_R_FOOT = new THREE.Quaternion(-0.1585, 0.2296, 0.1592, 0.9470).normalize();

// 1b. Procedural Walk Gait matching 3D HD (adducted legs + tucked forward/back arm swing)
const Q_WALK_L_SHOULDER = new THREE.Quaternion(0.0029, 0.0191, 0.0122, 0.9997).normalize();
const Q_WALK_R_SHOULDER = new THREE.Quaternion(-0.0546, 0.2765, -0.0754, 0.9565).normalize();
const Q_WALK_MID_L_UPLEG = new THREE.Quaternion(0.0275, -0.0043, -0.1862, 0.9821).normalize();
const Q_WALK_MID_L_LEG = new THREE.Quaternion(-0.0670, -0.0251, 0.0506, 0.9962).normalize();
const Q_WALK_MID_L_FOOT = new THREE.Quaternion(-0.0631, 0.0216, 0.0232, 0.9975).normalize();
const Q_WALK_MID_R_UPLEG = new THREE.Quaternion(-0.1874, -0.0045, 0.1494, 0.9709).normalize();
const Q_WALK_MID_R_LEG = new THREE.Quaternion(0.0369, 0.0318, -0.0986, 0.9939).normalize();
const Q_WALK_MID_R_FOOT = new THREE.Quaternion(-0.1284, 0.2196, 0.1880, 0.9486).normalize();
const Q_WALK_FWD_L_UPLEG = new THREE.Quaternion(-0.1906, -0.0839, -0.1695, 0.9633).normalize();
const Q_WALK_FWD_L_LEG = new THREE.Quaternion(-0.0426, -0.0177, 0.0462, 0.9979).normalize();
const Q_WALK_FWD_L_FOOT = new THREE.Quaternion(0.1315, 0.0879, 0.0487, 0.9862).normalize();
const Q_WALK_FWD_R_UPLEG = new THREE.Quaternion(-0.4006, 0.0573, 0.1447, 0.9029).normalize();
const Q_WALK_FWD_R_LEG = new THREE.Quaternion(0.0628, 0.0283, -0.0955, 0.9930).normalize();
const Q_WALK_FWD_R_FOOT = new THREE.Quaternion(0.0402, 0.0989, 0.2357, 0.9659).normalize();
const Q_WALK_BACK_L_UPLEG = new THREE.Quaternion(0.2532, 0.0805, -0.1738, 0.9483).normalize();
const Q_WALK_BACK_L_LEG = new THREE.Quaternion(-0.0051, -0.0085, 0.0564, 0.9984).normalize();
const Q_WALK_BACK_L_FOOT = new THREE.Quaternion(-0.3419, -0.0814, -0.0192, 0.9360).normalize();
const Q_WALK_BACK_R_UPLEG = new THREE.Quaternion(0.0459, -0.0641, 0.1334, 0.9879).normalize();
const Q_WALK_BACK_R_LEG = new THREE.Quaternion(0.1008, 0.0269, -0.1015, 0.9894).normalize();
const Q_WALK_BACK_R_FOOT = new THREE.Quaternion(-0.3677, 0.3528, 0.0533, 0.8588).normalize();
const Q_WALK_SWING_L_LEG = new THREE.Quaternion(0.3250, 0.0882, 0.0216, 0.9414).normalize();
const Q_WALK_SWING_L_FOOT = new THREE.Quaternion(-0.4025, -0.0387, 0.0191, 0.9144).normalize();
const Q_WALK_SWING_R_LEG = new THREE.Quaternion(0.4354, -0.0188, -0.0606, 0.8980).normalize();
const Q_WALK_SWING_R_FOOT = new THREE.Quaternion(-0.3946, 0.3233, -0.0399, 0.8592).normalize();

const Q_WALK_FWD_L_ARM = new THREE.Quaternion(-0.4090, -0.0426, -0.3038, 0.8594).normalize();
const Q_WALK_FWD_L_FORE = new THREE.Quaternion(-0.1225, -0.0709, -0.0345, 0.9893).normalize();
const Q_WALK_FWD_R_ARM = new THREE.Quaternion(-0.3654, -0.0792, 0.1467, 0.9158).normalize();
const Q_WALK_FWD_R_FORE = new THREE.Quaternion(0.1684, -0.0296, 0.1549, 0.9730).normalize();
const Q_WALK_MID_L_ARM = new THREE.Quaternion(-0.1753, 0.1386, -0.3050, 0.9258).normalize();
const Q_WALK_MID_L_FORE = new THREE.Quaternion(-0.0551, -0.0694, -0.0865, 0.9923).normalize();
const Q_WALK_MID_R_ARM = new THREE.Quaternion(-0.1501, -0.2267, 0.2504, 0.9292).normalize();
const Q_WALK_MID_R_FORE = new THREE.Quaternion(0.2082, -0.0214, 0.2024, 0.9567).normalize();
const Q_WALK_BACK_L_ARM = new THREE.Quaternion(0.0223, 0.2768, -0.2414, 0.9298).normalize();
const Q_WALK_BACK_L_FORE = new THREE.Quaternion(0.0249, -0.0412, -0.0984, 0.9940).normalize();
const Q_WALK_BACK_R_ARM = new THREE.Quaternion(0.0839, -0.3531, 0.2862, 0.8868).normalize();
const Q_WALK_BACK_R_FORE = new THREE.Quaternion(0.2524, -0.0300, 0.2425, 0.9363).normalize();

const Q_PUNCH_EXT_R_HAND = new THREE.Quaternion(-0.5022, 0.1350, -0.1592, 0.8392).normalize();
const Q_PUNCH_EXT_L_HAND = new THREE.Quaternion(-0.3893, -0.0834, -0.0526, 0.9158).normalize();
const Q_REST_HAND = new THREE.Quaternion(0, 0, 0, 1);

// 2. Straight Punch & Super Punch (Right + Verified Mirrored Left + Forward Slide Stance)
const Q_PUNCH_WIND_R_ARM = new THREE.Quaternion(0.3887, -0.2207, -0.2066, 0.8704).normalize();
const Q_PUNCH_WIND_R_FORE = new THREE.Quaternion(-0.5439, 0.6719, -0.0849, 0.4954).normalize();
const Q_PUNCH_MID_R_ARM = new THREE.Quaternion(-0.0453, 0.0568, -0.4871, 0.8703).normalize();
const Q_PUNCH_MID_R_FORE = new THREE.Quaternion(0.2327, -0.1396, 0, 0.9625).normalize();
const Q_PUNCH_EXT_R_ARM = new THREE.Quaternion(-0.3088, 0.2113, -0.4272, 0.8231).normalize();
const Q_PUNCH_EXT_R_FORE = new THREE.Quaternion(0.2327, -0.1396, 0, 0.9625).normalize();
const Q_GUARD_L_ARM = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.12, 0.25, -0.95, "XYZ"));
const Q_GUARD_L_FORE = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.75, -0.35, -1.10, "XYZ"));
const Q_COUNTER_L_ARM = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, 0.15, -0.35, "XYZ"));
const Q_COUNTER_L_FORE = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.15, 0, -0.20, "XYZ"));

const Q_PUNCH_WIND_L_ARM = new THREE.Quaternion(0.3887, 0.2207, 0.2066, 0.8704).normalize();
const Q_PUNCH_WIND_L_FORE = new THREE.Quaternion(-0.8547, -0.4460, -0.1477, 0.2206).normalize();
const Q_PUNCH_MID_L_ARM = new THREE.Quaternion(-0.0453, -0.0568, 0.4871, 0.8703).normalize();
const Q_PUNCH_MID_L_FORE = new THREE.Quaternion(0.1841, 0.1105, 0, 0.9767).normalize();
const Q_PUNCH_EXT_L_ARM = new THREE.Quaternion(-0.3088, -0.2113, 0.4272, 0.8231).normalize();
const Q_PUNCH_EXT_L_FORE = new THREE.Quaternion(0.1841, 0.1105, 0, 0.9767).normalize();
const Q_GUARD_R_ARM = new THREE.Quaternion(-0.4880, 0.2753, -0.0260, 0.8279).normalize();
const Q_GUARD_R_FORE = new THREE.Quaternion(-0.2220, 0.1862, -0.0981, 0.9521).normalize();
const Q_COUNTER_R_ARM = new THREE.Quaternion(-0.0611, 0.0308, 0.0119, 0.9976).normalize();
const Q_COUNTER_R_FORE = new THREE.Quaternion(0.0900, 0.4820, 0.4417, 0.7514).normalize();

const Q_SP_SLIDE_L_UPLEG = new THREE.Quaternion(-0.2767, -0.1120, -0.1185, 0.9470).normalize();
const Q_SP_SLIDE_L_LEG = new THREE.Quaternion(0.3371, 0.0993, -0.0401, 0.9354).normalize();
const Q_SP_SLIDE_R_UPLEG = new THREE.Quaternion(0.1478, -0.0715, 0.0780, 0.9833).normalize();
const Q_SP_SLIDE_R_LEG = new THREE.Quaternion(-0.1493, 0.0323, -0.0517, 0.9869).normalize();

// 3. Crouch & Crouch-Walk
const Q_CROUCH_L_ARM = new THREE.Quaternion(0.2669, -0.7947, 0.4747, 0.2680).normalize();
const Q_CROUCH_L_FORE = new THREE.Quaternion(0.6693, 0.4246, 0.2585, 0.5522).normalize();
const Q_CROUCH_R_ARM = new THREE.Quaternion(0.2263, 0.8588, -0.4024, 0.2220).normalize();
const Q_CROUCH_R_FORE = new THREE.Quaternion(0.2891, -0.7884, -0.2658, 0.4735).normalize();
const Q_CROUCH_L_UPLEG = new THREE.Quaternion(-0.4837, -0.2000, 0.0312, 0.8515).normalize();
const Q_CROUCH_L_LEG = new THREE.Quaternion(0.5749, 0.1855, -0.1957, 0.7725).normalize();
const Q_CROUCH_L_FOOT = new THREE.Quaternion(-0.2522, 0.0537, 0.0688, 0.9637).normalize();
const Q_CROUCH_R_UPLEG = new THREE.Quaternion(-0.6320, 0.2088, -0.0334, 0.7456).normalize();
const Q_CROUCH_R_LEG = new THREE.Quaternion(0.6318, -0.1266, 0.1901, 0.7407).normalize();
const Q_CROUCH_R_FOOT = new THREE.Quaternion(-0.2503, 0.1999, -0.0343, 0.9467).normalize();
const Q_CROUCH_FWD_L_UPLEG = new THREE.Quaternion(-0.6041, -0.0424, -0.0919, 0.7905).normalize();
const Q_CROUCH_FWD_L_LEG = new THREE.Quaternion(0.6392, 0.1683, 0.0833, 0.7457).normalize();
const Q_CROUCH_FWD_L_FOOT = new THREE.Quaternion(-0.1627, -0.0781, -0.0378, 0.9829).normalize();
const Q_CROUCH_FWD_R_UPLEG = new THREE.Quaternion(-0.6234, 0.0100, 0.0473, 0.7804).normalize();
const Q_CROUCH_FWD_R_LEG = new THREE.Quaternion(0.7131, -0.0365, -0.0832, 0.6952).normalize();
const Q_CROUCH_FWD_R_FOOT = new THREE.Quaternion(-0.3391, 0.3509, 0.0940, 0.8678).normalize();
const Q_CROUCH_BACK_L_UPLEG = new THREE.Quaternion(-0.4483, 0.0071, -0.1160, 0.8863).normalize();
const Q_CROUCH_BACK_L_LEG = new THREE.Quaternion(0.6096, 0.1549, 0.1243, 0.7674).normalize();
const Q_CROUCH_BACK_L_FOOT = new THREE.Quaternion(-0.2864, -0.1257, -0.0580, 0.9480).normalize();
const Q_CROUCH_BACK_R_UPLEG = new THREE.Quaternion(-0.7566, 0.0508, 0.0273, 0.6513).normalize();
const Q_CROUCH_BACK_R_LEG = new THREE.Quaternion(0.7372, -0.0560, -0.0348, 0.6724).normalize();
const Q_CROUCH_BACK_R_FOOT = new THREE.Quaternion(-0.2312, 0.2856, 0.1457, 0.9186).normalize();

// 4. Super Jump (Air Flight, Tucked Flip, and Landing Impact)
const Q_SJ_AIR_L_ARM = new THREE.Quaternion(0.3421, -0.5361, 0.7096, 0.3033).normalize();
const Q_SJ_AIR_L_FORE = new THREE.Quaternion(0.3070, 0.2691, 0.2595, 0.8752).normalize();
const Q_SJ_AIR_R_ARM = new THREE.Quaternion(0.3240, 0.6281, -0.6559, 0.2653).normalize();
const Q_SJ_AIR_R_FORE = new THREE.Quaternion(0.3428, -0.4714, 0.0188, 0.8123).normalize();
const Q_SJ_AIR_L_UPLEG = new THREE.Quaternion(0.4107, 0.1115, -0.0817, 0.9012).normalize();
const Q_SJ_AIR_L_LEG = new THREE.Quaternion(-0.0492, -0.0171, 0.0267, 0.9983).normalize();
const Q_SJ_AIR_R_UPLEG = new THREE.Quaternion(0.2189, -0.0500, 0.0485, 0.9733).normalize();
const Q_SJ_AIR_R_LEG = new THREE.Quaternion(0.0541, 0.0177, -0.0637, 0.9963).normalize();

const Q_SJ_TUCK_L_ARM = new THREE.Quaternion(0.2392, -0.6515, 0.6470, 0.3159).normalize();
const Q_SJ_TUCK_L_FORE = new THREE.Quaternion(0.2143, 0.2322, 0.2651, 0.9110).normalize();
const Q_SJ_TUCK_R_ARM = new THREE.Quaternion(0.2113, 0.7326, -0.5899, 0.2660).normalize();
const Q_SJ_TUCK_R_FORE = new THREE.Quaternion(0.2999, -0.3974, 0.0274, 0.8668).normalize();
const Q_SJ_TUCK_L_UPLEG = new THREE.Quaternion(-0.7628, -0.0828, -0.0498, 0.6393).normalize();
const Q_SJ_TUCK_L_LEG = new THREE.Quaternion(0.8766, 0.2255, 0.1564, 0.3952).normalize();
const Q_SJ_TUCK_R_UPLEG = new THREE.Quaternion(-0.8801, 0.0825, -0.0100, 0.4675).normalize();
const Q_SJ_TUCK_R_LEG = new THREE.Quaternion(0.9511, -0.0808, -0.0211, 0.2972).normalize();

const Q_IMPACT_L_ARM = new THREE.Quaternion(0.2525, -0.6676, 0.3503, 0.6065).normalize();
const Q_IMPACT_L_FORE = new THREE.Quaternion(0.1622, 0.2102, 0.2660, 0.9267).normalize();
const Q_IMPACT_R_ARM = new THREE.Quaternion(0.1826, 0.7392, -0.3081, 0.5703).normalize();
const Q_IMPACT_R_FORE = new THREE.Quaternion(0.2734, -0.3554, 0.0299, 0.8933).normalize();
const Q_IMPACT_L_UPLEG = new THREE.Quaternion(-0.4287, -0.1838, 0.0439, 0.8835).normalize();
const Q_IMPACT_L_LEG = new THREE.Quaternion(0.5065, 0.1631, -0.1699, 0.8294).normalize();
const Q_IMPACT_L_FOOT = new THREE.Quaternion(-0.2525, 0.0423, 0.0606, 0.9648).normalize();
const Q_IMPACT_R_UPLEG = new THREE.Quaternion(-0.6007, 0.2292, -0.0690, 0.7628).normalize();
const Q_IMPACT_R_LEG = new THREE.Quaternion(0.5795, -0.1247, 0.1985, 0.7805).normalize();
const Q_IMPACT_R_FOOT = new THREE.Quaternion(-0.2511, 0.1976, -0.0396, 0.9467).normalize();

// 5. Head Kick (Chute) & Jump Kick (Voadora)
const Q_HK_CH_L_ARM = new THREE.Quaternion(0.3850, -0.7706, 0.3744, 0.3431).normalize();
const Q_HK_CH_L_FORE = new THREE.Quaternion(0.5800, 0.4113, 0.3062, 0.6330).normalize();
const Q_HK_CH_R_ARM = new THREE.Quaternion(0.2578, 0.9070, -0.3132, 0.1131).normalize();
const Q_HK_CH_R_FORE = new THREE.Quaternion(0.2885, -0.7614, -0.2470, 0.5253).normalize();
const Q_HK_CH_L_UPLEG = new THREE.Quaternion(-0.7262, -0.1094, -0.0979, 0.6717).normalize();
const Q_HK_CH_L_LEG = new THREE.Quaternion(0.8444, 0.2333, 0.0232, 0.4817).normalize();
const Q_HK_CH_R_UPLEG = new THREE.Quaternion(-0.1962, 0.0154, 0.0716, 0.9778).normalize();
const Q_HK_CH_R_LEG = new THREE.Quaternion(0.0602, 0.0160, -0.0604, 0.9962).normalize();
const Q_HK_CH_R_FOOT = new THREE.Quaternion(-0.1255, 0.2147, 0.1839, 0.9510).normalize();

const Q_HK_SN_L_ARM = new THREE.Quaternion(0.4736, -0.7099, 0.2936, 0.4307).normalize();
const Q_HK_SN_L_FORE = new THREE.Quaternion(0.5541, 0.4083, 0.3217, 0.6502).normalize();
const Q_HK_SN_R_ARM = new THREE.Quaternion(0.2487, 0.9229, -0.2934, 0.0160).normalize();
const Q_HK_SN_R_FORE = new THREE.Quaternion(0.2779, -0.7564, -0.2544, 0.5347).normalize();
const Q_HK_SN_L_UPLEG = new THREE.Quaternion(-0.8800, -0.1460, -0.0567, 0.4483).normalize();
const Q_HK_SN_L_LEG = new THREE.Quaternion(-0.0750, -0.0248, 0.0307, 0.9964).normalize();
const Q_HK_SN_L_FOOT = new THREE.Quaternion(0.4709, 0.1289, 0.0386, 0.8718).normalize();
const Q_HK_SN_R_UPLEG = new THREE.Quaternion(-0.2010, 0.0164, 0.0716, 0.9768).normalize();
const Q_HK_SN_R_LEG = new THREE.Quaternion(0.0602, 0.0160, -0.0604, 0.9962).normalize();
const Q_HK_SN_R_FOOT = new THREE.Quaternion(-0.1214, 0.2121, 0.1856, 0.9518).normalize();

const Q_JK_L_ARM = new THREE.Quaternion(0.4263, -0.6018, 0.5684, 0.3647).normalize();
const Q_JK_L_FORE = new THREE.Quaternion(0.3760, 0.2805, 0.2247, 0.8541).normalize();
const Q_JK_R_ARM = new THREE.Quaternion(0.6196, 0.1751, 0.0325, 0.7645).normalize();
const Q_JK_R_FORE = new THREE.Quaternion(-0.7027, 0.2182, -0.5781, 0.3527).normalize();
const Q_JK_L_UPLEG = new THREE.Quaternion(-0.7581, -0.2741, 0.0949, 0.5841).normalize();
const Q_JK_L_LEG = new THREE.Quaternion(-0.0843, -0.0304, 0.0544, 0.9945).normalize();
const Q_JK_L_FOOT = new THREE.Quaternion(0.5525, 0.1063, 0.0125, 0.8266).normalize();
const Q_JK_R_UPLEG = new THREE.Quaternion(-0.7393, 0.1822, 0.0674, 0.6448).normalize();
const Q_JK_R_LEG = new THREE.Quaternion(0.7881, -0.1638, 0.2536, 0.5364).normalize();

// 6. Slide, Escorrao

const Q_SLIDE_L_ARM = new THREE.Quaternion(0.26, -0.58, 0.62, 0.46).normalize();
const Q_SLIDE_L_FORE = new THREE.Quaternion(0.42, 0.24, 0.28, 0.83).normalize();
const Q_SLIDE_R_ARM = new THREE.Quaternion(0.24, 0.62, -0.58, 0.48).normalize();
const Q_SLIDE_R_FORE = new THREE.Quaternion(0.32, -0.45, -0.18, 0.81).normalize();
const Q_SLIDE_L_UPLEG = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.09, -0.02, -0.06, "XYZ"));
const Q_SLIDE_L_LEG = new THREE.Quaternion(0, 0, 0, 1);
const Q_SLIDE_L_FOOT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, 0, 0, "XYZ"));
const Q_SLIDE_R_UPLEG = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.09, 0.02, 0.06, "XYZ"));
const Q_SLIDE_R_LEG = new THREE.Quaternion(0, 0, 0, 1);
const Q_SLIDE_R_FOOT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, 0, 0, "XYZ"));

const Q_ESC_L_ARM = new THREE.Quaternion(0.3747, -0.2918, 0.0582, 0.8781).normalize();
const Q_ESC_L_FORE = new THREE.Quaternion(-0.8539, -0.1767, 0.3617, 0.3297).normalize();
const Q_ESC_R_ARM = new THREE.Quaternion(0.2691, 0.7216, -0.3616, 0.5254).normalize();
const Q_ESC_R_FORE = new THREE.Quaternion(-0.0752, -0.4989, -0.4384, 0.7438).normalize();
const Q_ESC_L_UPLEG = new THREE.Quaternion(-0.3719, 0.0112, -0.1344, 0.9184).normalize();
const Q_ESC_L_LEG = new THREE.Quaternion(0.3751, 0.0941, 0.0856, 0.9182).normalize();
const Q_ESC_L_FOOT = new THREE.Quaternion(-0.0990, -0.0506, -0.0253, 0.9935).normalize();
const Q_ESC_R_UPLEG = new THREE.Quaternion(0.1905, -0.0452, 0.0403, 0.9798).normalize();
const Q_ESC_R_LEG = new THREE.Quaternion(-0.0164, 0.0228, -0.0596, 0.9978).normalize();

// 7. Grab (Throw & Piledriver) and Object Pickup/Throw
const Q_GRAB_REACH_L_SHOULDER = new THREE.Quaternion(0, -0.1098, 0, 0.9940).normalize();
const Q_GRAB_REACH_L_ARM = new THREE.Quaternion(0.1650, -0.6790, 0.6502, 0.2983).normalize();
const Q_GRAB_REACH_L_FORE = new THREE.Quaternion(0.1841, 0.1105, 0, 0.9767).normalize();
const Q_GRAB_REACH_R_SHOULDER = new THREE.Quaternion(0, 0.1098, 0, 0.9940).normalize();
const Q_GRAB_REACH_R_ARM = new THREE.Quaternion(0.1810, 0.6769, -0.6542, 0.2846).normalize();
const Q_GRAB_REACH_R_FORE = new THREE.Quaternion(0.2327, -0.1396, 0, 0.9625).normalize();

const Q_GRAB_LIFT_L_ARM = new THREE.Quaternion(0.0827, -0.2814, 0.8946, 0.3371).normalize();
const Q_GRAB_LIFT_L_FORE = new THREE.Quaternion(0.1844, 0.1902, 0.2100, 0.9411).normalize();
const Q_GRAB_LIFT_R_ARM = new THREE.Quaternion(0.0865, 0.3794, -0.8774, 0.2806).normalize();
const Q_GRAB_LIFT_R_FORE = new THREE.Quaternion(0.3097, -0.3321, 0.0846, 0.8869).normalize();

const Q_PILE_L_ARM = new THREE.Quaternion(0.2444, -0.7460, 0.5734, 0.2346).normalize();
const Q_PILE_L_FORE = new THREE.Quaternion(0.2738, 0.2213, 0.1959, 0.9152).normalize();
const Q_PILE_R_ARM = new THREE.Quaternion(0.2146, 0.8160, -0.5042, 0.1844).normalize();
const Q_PILE_R_FORE = new THREE.Quaternion(0.3611, -0.3968, 0.0918, 0.8389).normalize();
const Q_SQUAT_L_UPLEG = new THREE.Quaternion(-0.5105, -0.0139, -0.1075, 0.8530).normalize();
const Q_SQUAT_L_LEG = new THREE.Quaternion(0.5846, 0.1496, 0.1105, 0.7897).normalize();
const Q_SQUAT_L_FOOT = new THREE.Quaternion(-0.2030, -0.1016, -0.0502, 0.9726).normalize();
const Q_SQUAT_R_UPLEG = new THREE.Quaternion(-0.6777, 0.0276, 0.0405, 0.7337).normalize();
const Q_SQUAT_R_LEG = new THREE.Quaternion(0.6885, -0.0376, -0.0737, 0.7205).normalize();
const Q_SQUAT_R_FOOT = new THREE.Quaternion(-0.2692, 0.3172, 0.1425, 0.8981).normalize();

const Q_GRAB_THROW_L_ARM = new THREE.Quaternion(0.3797, -0.5700, 0.6376, 0.3528).normalize();
const Q_GRAB_THROW_L_FORE = new THREE.Quaternion(0.0104, 0.0814, 0.1457, 0.9859).normalize();
const Q_GRAB_THROW_R_ARM = new THREE.Quaternion(0.1544, 0.7301, -0.6549, 0.1193).normalize();
const Q_GRAB_THROW_R_FORE = new THREE.Quaternion(0.2236, -0.1435, 0.1305, 0.9552).normalize();

const Q_PICKUP_L_ARM = new THREE.Quaternion(0.2426, -0.7803, 0.5608, 0.1338).normalize();
const Q_PICKUP_L_FORE = new THREE.Quaternion(0.2385, 0.1995, 0.1835, 0.9325).normalize();
const Q_PICKUP_R_ARM = new THREE.Quaternion(0.2191, 0.8434, -0.4835, 0.0829).normalize();
const Q_PICKUP_R_FORE = new THREE.Quaternion(0.3491, -0.3572, 0.1079, 0.8596).normalize();

const Q_OBJ_WIND_L_ARM = new THREE.Quaternion(0.4431, -0.6852, 0.3983, 0.4190).normalize();
const Q_OBJ_WIND_L_FORE = new THREE.Quaternion(0.4072, 0.3272, 0.2878, 0.8027).normalize();
const Q_OBJ_WIND_R_ARM = new THREE.Quaternion(-0.4868, -0.0863, -0.7856, 0.3719).normalize();
const Q_OBJ_WIND_R_FORE = new THREE.Quaternion(-0.0452, 0.2365, 0.1232, 0.9627).normalize();
const Q_OBJ_REL_L_ARM = new THREE.Quaternion(0.3542, -0.3455, -0.0803, 0.8653).normalize();
const Q_OBJ_REL_L_FORE = new THREE.Quaternion(-0.8583, -0.2220, 0.2795, 0.3686).normalize();
const Q_OBJ_REL_R_ARM = new THREE.Quaternion(0.3756, 0.5655, -0.6115, 0.4064).normalize();
const Q_OBJ_REL_R_FORE = new THREE.Quaternion(0.2759, -0.1920, 0.1503, 0.9298).normalize();

// 8. Weapons (Shotgun, Pipe, Machete/Sickle) with aligned RightHand wrist socket orientation
const Q_SG_READY_L_ARM = new THREE.Quaternion(0.2675, -0.8438, 0.4448, 0.1367).normalize();
const Q_SG_READY_L_FORE = new THREE.Quaternion(0.4457, 0.3235, 0.2493, 0.7966).normalize();
const Q_SG_READY_R_ARM = new THREE.Quaternion(0.2413, 0.9340, -0.2488, 0.0872).normalize();
const Q_SG_READY_R_FORE = new THREE.Quaternion(0.4245, -0.6565, -0.0290, 0.6229).normalize();
const Q_SG_READY_R_HAND = new THREE.Quaternion(0.0198, -0.3698, 0.7399, 0.5617).normalize();

const Q_SG_AIM_L_ARM = new THREE.Quaternion(0.2685, -0.7467, 0.5669, 0.2211).normalize();
const Q_SG_AIM_L_FORE = new THREE.Quaternion(0.3880, 0.2959, 0.2441, 0.8381).normalize();
const Q_SG_AIM_R_ARM = new THREE.Quaternion(0.1704, 0.8212, -0.5395, 0.0741).normalize();
const Q_SG_AIM_R_FORE = new THREE.Quaternion(0.4281, -0.4050, 0.1560, 0.7927).normalize();
const Q_SG_AIM_R_HAND = new THREE.Quaternion(-0.0667, -0.2941, 0.8605, 0.4106).normalize();

const Q_PIPE_READY_L_ARM = new THREE.Quaternion(0.3319, -0.8625, 0.2452, 0.2929).normalize();
const Q_PIPE_READY_L_FORE = new THREE.Quaternion(0.5814, 0.4366, 0.3529, 0.5889).normalize();
const Q_PIPE_READY_R_ARM = new THREE.Quaternion(0.2529, 0.9355, -0.2026, 0.1407).normalize();
const Q_PIPE_READY_R_FORE = new THREE.Quaternion(0.3127, -0.7330, -0.2012, 0.5697).normalize();
const Q_PIPE_READY_R_HAND = new THREE.Quaternion(-0.1562, -0.5699, 0.5027, 0.6309).normalize();

const Q_PIPE_BAT_WIND_L_ARM = new THREE.Quaternion(0.6217, -0.6470, 0.2608, 0.3560).normalize();
const Q_PIPE_BAT_WIND_L_FORE = new THREE.Quaternion(0.4068, 0.4160, 0.0712, 0.8102).normalize();
const Q_PIPE_BAT_WIND_R_ARM = new THREE.Quaternion(0.8624, 0.4236, -0.1359, 0.2415).normalize();
const Q_PIPE_BAT_WIND_R_FORE = new THREE.Quaternion(0.0269, -0.5371, 0.6227, 0.5684).normalize();
const Q_PIPE_BAT_WIND_R_HAND = new THREE.Quaternion(-0.1532, -0.2038, 0.7605, 0.5972).normalize();

const Q_PIPE_BAT_MID_L_ARM = new THREE.Quaternion(0.5519, -0.6574, 0.3517, 0.3736).normalize();
const Q_PIPE_BAT_MID_L_FORE = new THREE.Quaternion(0.4544, 0.3819, 0.2142, 0.7758).normalize();
const Q_PIPE_BAT_MID_R_ARM = new THREE.Quaternion(0.6836, 0.5550, -0.4018, 0.2515).normalize();
const Q_PIPE_BAT_MID_R_FORE = new THREE.Quaternion(0.1616, -0.4261, 0.3249, 0.8287).normalize();
const Q_PIPE_BAT_MID_R_HAND = new THREE.Quaternion(-0.4019, -0.1394, 0.7964, 0.4297).normalize();

const Q_PIPE_BAT_SW_L_ARM = new THREE.Quaternion(0.6169, -0.6989, 0.1645, 0.3224).normalize();
const Q_PIPE_BAT_SW_L_FORE = new THREE.Quaternion(0.1415, 0.4300, -0.4385, 0.7764).normalize();
const Q_PIPE_BAT_SW_R_ARM = new THREE.Quaternion(0.3411, 0.5860, -0.7000, 0.2242).normalize();
const Q_PIPE_BAT_SW_R_FORE = new THREE.Quaternion(0.2107, -0.3324, 0.1729, 0.9029).normalize();
const Q_PIPE_BAT_SW_R_HAND = new THREE.Quaternion(-0.2571, -0.1854, 0.7772, 0.5437).normalize();

const Q_PIPE_OVER_LIFT_L_ARM = new THREE.Quaternion(0.1595, -0.2836, 0.8889, 0.3226).normalize();
const Q_PIPE_OVER_LIFT_L_FORE = new THREE.Quaternion(0.4908, 0.3185, 0.2032, 0.7851).normalize();
const Q_PIPE_OVER_LIFT_R_ARM = new THREE.Quaternion(0.0365, 0.4206, -0.8768, 0.2300).normalize();
const Q_PIPE_OVER_LIFT_R_FORE = new THREE.Quaternion(0.4257, -0.5991, 0.0135, 0.6780).normalize();
const Q_PIPE_OVER_LIFT_R_HAND = new THREE.Quaternion(0.0208, -0.4376, 0.7678, 0.4676).normalize();

const Q_PIPE_OVER_SM_L_ARM = new THREE.Quaternion(0.2045, -0.7700, 0.5910, 0.1265).normalize();
const Q_PIPE_OVER_SM_L_FORE = new THREE.Quaternion(0.2247, 0.1811, 0.1597, 0.9440).normalize();
const Q_PIPE_OVER_SM_R_ARM = new THREE.Quaternion(0.2423, 0.8163, -0.4791, 0.2129).normalize();
const Q_PIPE_OVER_SM_R_FORE = new THREE.Quaternion(0.3515, -0.3271, 0.1320, 0.8672).normalize();
const Q_PIPE_OVER_SM_R_HAND = new THREE.Quaternion(-0.0561, -0.3520, 0.8578, 0.3703).normalize();

const Q_MACH_ARM_W_L_ARM = new THREE.Quaternion(0.2123, -0.8351, 0.5029, 0.0686).normalize();
const Q_MACH_ARM_W_L_FORE = new THREE.Quaternion(0.4866, 0.3670, 0.2984, 0.7345).normalize();
const Q_MACH_ARM_W_R_ARM = new THREE.Quaternion(0.5450, 0.4581, -0.5105, 0.4822).normalize();
const Q_MACH_ARM_W_R_FORE = new THREE.Quaternion(0.4259, -0.4680, 0.1083, 0.7667).normalize();
const Q_MACH_ARM_W_R_HAND = new THREE.Quaternion(0.2498, -0.3869, 0.7768, 0.4296).normalize();

const Q_MACH_ARM_C_L_ARM = new THREE.Quaternion(0.4128, -0.6265, 0.2797, 0.5991).normalize();
const Q_MACH_ARM_C_L_FORE = new THREE.Quaternion(0.5001, 0.4375, 0.4209, 0.6175).normalize();
const Q_MACH_ARM_C_R_ARM = new THREE.Quaternion(0.0332, -0.7422, 0.5665, 0.3566).normalize();
const Q_MACH_ARM_C_R_FORE = new THREE.Quaternion(0.3697, -0.2960, 0.1735, 0.8635).normalize();
const Q_MACH_ARM_C_R_HAND = new THREE.Quaternion(-0.2240, -0.2512, 0.7733, 0.5373).normalize();

const Q_MACH_HD_L_L_ARM = new THREE.Quaternion(0.4219, -0.7415, 0.3258, 0.4074).normalize();
const Q_MACH_HD_L_L_FORE = new THREE.Quaternion(0.5425, 0.3907, 0.2976, 0.6815).normalize();
const Q_MACH_HD_L_R_ARM = new THREE.Quaternion(-0.1416, 0.4269, -0.8432, 0.2946).normalize();
const Q_MACH_HD_L_R_FORE = new THREE.Quaternion(0.4631, -0.6219, 0.0363, 0.6305).normalize();
const Q_MACH_HD_L_R_HAND = new THREE.Quaternion(-0.0060, -0.3952, 0.7803, 0.4847).normalize();

const Q_MACH_HD_C_L_ARM = new THREE.Quaternion(0.3580, -0.3070, -0.0692, 0.8791).normalize();
const Q_MACH_HD_C_L_FORE = new THREE.Quaternion(-0.8555, -0.1818, 0.3534, 0.3320).normalize();
const Q_MACH_HD_C_R_ARM = new THREE.Quaternion(0.3002, 0.8032, -0.4310, 0.2809).normalize();
const Q_MACH_HD_C_R_FORE = new THREE.Quaternion(0.3512, -0.2973, 0.1532, 0.8745).normalize();
const Q_MACH_HD_C_R_HAND = new THREE.Quaternion(-0.0683, -0.3387, 0.8732, 0.3436).normalize();

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0 || 1e-5), 0, 1);
  return t * t * (3 - 2 * t);
}

function UltraSuperPunchFlame({ motion }: { motion: RickMotion }) {
  const flameRef = useRef<THREE.Group>(null);
  const lightRef = useRef<THREE.PointLight>(null);
  useFrame(() => {
    const active = motion.specialMove === "superPunch" && motion.attackTime > 0 && motion.superPunchStep !== 1;
    if (flameRef.current) {
      flameRef.current.visible = active;
      if (active) {
        const t = performance.now() * 0.001;
        flameRef.current.scale.set(
          0.88 + Math.sin(t * 17) * 0.14,
          0.98 + Math.sin(t * 23) * 0.2,
          0.88 + Math.sin(t * 19) * 0.12
        );
        flameRef.current.rotation.z = Math.sin(t * 11) * 0.13;
      }
    }
    if (lightRef.current) {
      lightRef.current.intensity = active ? 2.4 : 0;
    }
  });
  return (
    <group scale={1 / ULTRA_SCALE}>
      <group ref={flameRef} visible={false}>
        <mesh position={[0, 0.02, 0]} rotation={[0, 0, -0.12]}>
          <sphereGeometry args={[0.19, 12, 10]} />
          <meshBasicMaterial color="#ff3b08" />
        </mesh>
        <mesh position={[0.02, 0.13, 0]} rotation={[0, 0, 0.08]}>
          <coneGeometry args={[0.17, 0.42, 10]} />
          <meshBasicMaterial color="#ff7900" />
        </mesh>
        <mesh position={[0.01, 0.15, 0.015]} rotation={[0, 0, -0.08]}>
          <coneGeometry args={[0.105, 0.31, 10]} />
          <meshBasicMaterial color="#ffe23b" />
        </mesh>
        <mesh position={[0, 0.04, 0.025]}>
          <sphereGeometry args={[0.105, 12, 10]} />
          <meshBasicMaterial color="#fff2b0" />
        </mesh>
        <pointLight ref={lightRef} color="#ff5a0a" intensity={0} distance={1.9} />
      </group>
    </group>
  );
}

function UltraHeldWeaponMesh({
  id,
  muzzleRef,
  hasFlashlight = false,
}: {
  id: RickWeaponId;
  muzzleRef: React.RefObject<THREE.Group | null>;
  hasFlashlight?: boolean;
}) {
  // Inside WeaponSocket_RightHand: local [0, 0, -1] rotated by [PI/2, 0, PI] points forward (+Z in character space)
  // and local [0, +1, 0] points up (+Y in character space).
  return (
    <group scale={1 / ULTRA_SCALE} rotation={[Math.PI / 2, 0, Math.PI]}>
      {id === "sickle" && (
        <group position={[0, 0, -0.28]} rotation={[0, 0, -0.12]}>
          <mesh position={[0, 0, 0.22]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.035, 0.035, 0.52, 10]} />
            <meshStandardMaterial color="#513020" roughness={0.86} />
          </mesh>
          <mesh position={[0, 0.02, -0.18]} rotation={[0, 0, -0.42]} castShadow>
            <torusGeometry args={[0.34, 0.035, 10, 28, Math.PI * 0.82]} />
            <meshStandardMaterial color="#c7ccd0" metalness={0.92} roughness={0.2} />
          </mesh>
          <mesh position={[-0.13, 0.13, -0.18]} rotation={[0, 0, -0.42]} castShadow>
            <coneGeometry args={[0.055, 0.22, 10]} />
            <meshStandardMaterial color="#dce0df" metalness={0.9} roughness={0.18} />
          </mesh>
        </group>
      )}
      {id === "pipe" && (
        <group position={[0, 0, -0.35]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.055, 0.055, 1.35, 12]} />
            <meshStandardMaterial color="#8d9290" metalness={0.82} roughness={0.26} />
          </mesh>
          <mesh position={[0, 0, 0.38]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.068, 0.068, 0.34, 10]} />
            <meshStandardMaterial color="#42261a" roughness={0.85} />
          </mesh>
        </group>
      )}
      {id === "machete" && (
        <group position={[0, 0, -0.28]}>
          <mesh position={[0, 0.02, -0.26]} castShadow>
            <boxGeometry args={[0.045, 0.12, 0.92]} />
            <meshStandardMaterial color="#caccc4" metalness={0.85} roughness={0.18} />
          </mesh>
          <mesh position={[0, 0, 0.28]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.055, 0.055, 0.34, 10]} />
            <meshStandardMaterial color="#513020" roughness={0.85} />
          </mesh>
        </group>
      )}
      {id === "shotgun" && (
        <group position={[0, 0.02, -0.24]}>
          <mesh position={[0, 0, -0.18]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.045, 0.045, 1.05, 12]} />
            <meshStandardMaterial color="#777c7a" metalness={0.82} roughness={0.25} />
          </mesh>
          <mesh position={[0, -0.045, -0.22]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.042, 0.042, 0.32, 10]} />
            <meshStandardMaterial color="#3c2319" roughness={0.82} />
          </mesh>
          <mesh position={[0, -0.05, 0.42]}>
            <boxGeometry args={[0.12, 0.16, 0.45]} />
            <meshStandardMaterial color="#382219" roughness={0.85} />
          </mesh>
          {hasFlashlight && (
            <group position={[0, -0.056, -0.52]}>
              <mesh position={[0, 0.026, 0.04]}>
                <boxGeometry args={[0.036, 0.055, 0.05]} />
                <meshStandardMaterial color="#181a1f" metalness={0.82} roughness={0.3} />
              </mesh>
              <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
                <cylinderGeometry args={[0.026, 0.026, 0.24, 12]} />
                <meshStandardMaterial color="#15181d" metalness={0.78} roughness={0.32} />
              </mesh>
              <mesh position={[0, 0, -0.125]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.036, 0.029, 0.06, 14]} />
                <meshStandardMaterial color="#252a32" metalness={0.85} roughness={0.24} />
              </mesh>
              <mesh position={[0, 0, -0.157]} rotation={[0, Math.PI, 0]}>
                <circleGeometry args={[0.031, 16]} />
                <meshBasicMaterial color="#fff8d6" />
              </mesh>
            </group>
          )}
          <group ref={muzzleRef} position={[0, 0, -0.82]} visible={false}>
            <mesh>
              <sphereGeometry args={[0.28, 12, 10]} />
              <meshBasicMaterial color="#ffd266" />
            </mesh>
            <mesh position={[0, 0, -0.22]} rotation={[-Math.PI / 2, 0, 0]}>
              <coneGeometry args={[0.28, 0.65, 10]} />
              <meshBasicMaterial color="#ff5a1f" />
            </mesh>
          </group>
        </group>
      )}
    </group>
  );
}

function buildClosedFistMorphTarget(
  mesh: THREE.SkinnedMesh,
  sockRight: THREE.Object3D | null,
  sockLeft: THREE.Object3D | null
): THREE.BufferGeometry | null {
  if (!sockRight && !sockLeft) return null;
  const posAttr = mesh.geometry.getAttribute("position");
  const jntAttr = mesh.geometry.getAttribute("skinIndex");
  const wgtAttr = mesh.geometry.getAttribute("skinWeight");
  if (!posAttr || !jntAttr || !wgtAttr || !mesh.skeleton?.bones) return null;

  const findJointIdx = (name: string) => mesh.skeleton.bones.findIndex((b) => b.name === name);
  const rhIdx = findJointIdx("RightHand");
  const rfIdx = findJointIdx("RightForeArmTwist");
  const lhIdx = findJointIdx("LeftHand");
  const lfIdx = findJointIdx("LeftForeArmTwist");
  if (rhIdx < 0 && lhIdx < 0) return null;

  const rToSock = sockRight ? sockRight.matrixWorld.clone().invert().multiply(mesh.matrixWorld) : null;
  const rFromSock = rToSock ? rToSock.clone().invert() : null;
  const lToSock = sockLeft ? sockLeft.matrixWorld.clone().invert().multiply(mesh.matrixWorld) : null;
  const lFromSock = lToSock ? lToSock.clone().invert() : null;

  const clonedGeo = mesh.geometry.clone();
  const clonedPos = clonedGeo.getAttribute("position");
  const fistArr = new Float32Array(clonedPos.count * 3);
  const v = new THREE.Vector3();

  const applyCurl = (
    idx: number,
    toSock: THREE.Matrix4,
    fromSock: THREE.Matrix4,
    palmSign: number
  ) => {
    v.fromBufferAttribute(clonedPos, idx).applyMatrix4(toSock);
    if (
      Math.abs(v.x) > 0.045 ||
      Math.abs(v.y) > 0.075 ||
      v.z < -0.055 ||
      v.z > 0.075
    ) {
      return false;
    }

    let changed = false;
    if (v.z > 0.004 && v.y < 0.052) {
      const s = v.z - 0.004;
      const tF = Math.min(1, s / 0.052);
      const angle = tF * Math.PI * 1.15;
      const radius = 0.01;
      const px = v.x - palmSign * 0.006;
      v.x = palmSign * (0.003 + radius) - palmSign * Math.cos(angle) * radius + px * (1 - tF * 0.45);
      v.z = 0.004 + Math.sin(angle) * radius - tF * 0.005;
      changed = true;
    } else if (v.y > 0.012 && v.z < -0.006 && v.z > -0.052) {
      const tT = Math.min(1, Math.max(0, (v.y - 0.012) / 0.044));
      v.x += palmSign * tT * 0.02;
      v.y -= tT * 0.03;
      v.z += tT * 0.032;
      changed = true;
    }

    if (!changed) return false;
    v.applyMatrix4(fromSock);
    fistArr[idx * 3] = v.x;
    fistArr[idx * 3 + 1] = v.y;
    fistArr[idx * 3 + 2] = v.z;
    return true;
  };

  for (let i = 0; i < clonedPos.count; i++) {
    const ox = clonedPos.getX(i);
    const oy = clonedPos.getY(i);
    const oz = clonedPos.getZ(i);
    fistArr[i * 3] = ox;
    fistArr[i * 3 + 1] = oy;
    fistArr[i * 3 + 2] = oz;

    // Fast spatial pre-filter around hands in bind pose
    if (Math.abs(ox) < 0.21 || oy < 0.42 || oy > 0.65) continue;

    const j0 = jntAttr.getX(i), j1 = jntAttr.getY(i), j2 = jntAttr.getZ(i), j3 = jntAttr.getW(i);
    const w0 = wgtAttr.getX(i), w1 = wgtAttr.getY(i), w2 = wgtAttr.getZ(i), w3 = wgtAttr.getW(i);

    let wRight = 0;
    let wLeft = 0;
    if (rhIdx >= 0) {
      if (j0 === rhIdx || j0 === rfIdx) wRight += w0;
      if (j1 === rhIdx || j1 === rfIdx) wRight += w1;
      if (j2 === rhIdx || j2 === rfIdx) wRight += w2;
      if (j3 === rhIdx || j3 === rfIdx) wRight += w3;
    }
    if (lhIdx >= 0) {
      if (j0 === lhIdx || j0 === lfIdx) wLeft += w0;
      if (j1 === lhIdx || j1 === lfIdx) wLeft += w1;
      if (j2 === lhIdx || j2 === lfIdx) wLeft += w2;
      if (j3 === lhIdx || j3 === lfIdx) wLeft += w3;
    }

    if (wRight >= 0.5 && rToSock && rFromSock) {
      applyCurl(i, rToSock, rFromSock, 1);
    } else if (wLeft >= 0.5 && lToSock && lFromSock) {
      applyCurl(i, lToSock, lFromSock, -1);
    }
  }

  const fistAttr = new THREE.Float32BufferAttribute(fistArr, 3);
  fistAttr.name = "closedFists";
  clonedGeo.morphAttributes.position = [fistAttr];
  clonedGeo.morphTargetsRelative = false;
  mesh.geometry = clonedGeo;
  mesh.updateMorphTargets();
  if (mesh.morphTargetInfluences && mesh.morphTargetInfluences.length > 0) {
    mesh.morphTargetInfluences[0] = 0.9;
  }
  return clonedGeo;
}

function buildRigInstance(gltf: GLTF): RigInstance {
  const scene = SkeletonUtils.clone(gltf.scene);
  scene.updateMatrixWorld(true);
  const bones: Partial<Record<BoneName, THREE.Object3D>> = {};
  const boneRest: Partial<Record<BoneName, { pos: THREE.Vector3; quat: THREE.Quaternion }>> = {};
  const materials: MaterialBackup[] = [];
  const fistMeshes: THREE.Mesh[] = [];
  const clonedGeometries: THREE.BufferGeometry[] = [];
  const clonedMaterialMap = new Map<THREE.Material, THREE.Material>();

  const boneNameSet = new Set<string>(BONE_NAMES);
  const sockRightObj = scene.getObjectByName("WeaponSocket_RightHand") ?? null;
  const sockLeftObj = scene.getObjectByName("WeaponSocket_LeftHand") ?? null;

  const isMobile =
    typeof window !== "undefined" &&
    ((window.matchMedia?.("(max-width: 850px)").matches ?? window.innerWidth <= 850) ||
      (window.matchMedia?.("(pointer: coarse)").matches ?? false) ||
      /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
      (navigator.maxTouchPoints > 0 && window.innerWidth <= 1180));

  scene.traverse((obj) => {
    if (boneNameSet.has(obj.name)) {
      const name = obj.name as BoneName;
      bones[name] = obj;
      boneRest[name] = {
        pos: obj.position.clone(),
        quat: obj.quaternion.clone(),
      };
    }

    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = !isMobile;
      mesh.receiveShadow = !isMobile;
      mesh.frustumCulled = false;

      if ((obj as THREE.SkinnedMesh).isSkinnedMesh && !isMobile) {
        if (mesh.geometry.morphAttributes?.position?.length) {
          mesh.updateMorphTargets();
          if (mesh.morphTargetInfluences && mesh.morphTargetInfluences.length > 0) {
            mesh.morphTargetInfluences[0] = 0.9;
          }
          fistMeshes.push(mesh);
        } else {
          const clonedGeo = buildClosedFistMorphTarget(
            obj as THREE.SkinnedMesh,
            sockRightObj,
            sockLeftObj
          );
          if (clonedGeo) {
            clonedGeometries.push(clonedGeo);
            fistMeshes.push(mesh);
          }
        }
      }

      const cloneMat = (src: THREE.Material) => {
        const cached = clonedMaterialMap.get(src);
        if (cached) return cached;
        const next = src.clone();
        clonedMaterialMap.set(src, next);
        if (next instanceof THREE.MeshStandardMaterial) {
          materials.push({
            mat: next,
            baseColor: next.color.clone(),
            baseEmissive: next.emissive.clone(),
            baseEmissiveIntensity: next.emissiveIntensity,
            baseMetalness: next.metalness,
            baseRoughness: next.roughness,
            baseEnvMapIntensity: next.envMapIntensity,
          });
        }
        return next;
      };

      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map(cloneMat);
      } else if (mesh.material) {
        mesh.material = cloneMat(mesh.material);
      }
    }
  });

  const weaponSocketRight = sockRightObj ?? bones.RightHand ?? null;
  const mixer = new THREE.AnimationMixer(scene);

  const walkClip = THREE.AnimationClip.findByName(gltf.animations, "Walk");
  const jumpClip = THREE.AnimationClip.findByName(gltf.animations, "Jump");
  const punchClip = THREE.AnimationClip.findByName(gltf.animations, "Punch");

  const walkAction = walkClip ? mixer.clipAction(walkClip) : null;
  if (walkAction) {
    walkAction.setLoop(THREE.LoopRepeat, Infinity);
    walkAction.setEffectiveWeight(0);
    walkAction.play();
  }

  const jumpAction = jumpClip ? mixer.clipAction(jumpClip) : null;
  if (jumpAction) {
    jumpAction.setLoop(THREE.LoopOnce, 1);
    jumpAction.clampWhenFinished = true;
    jumpAction.setEffectiveWeight(0);
  }

  const punchAction = punchClip ? mixer.clipAction(punchClip) : null;
  if (punchAction) {
    punchAction.setLoop(THREE.LoopOnce, 1);
    punchAction.clampWhenFinished = false;
    punchAction.setEffectiveWeight(0);
  }

  return {
    scene,
    bones,
    boneRest,
    weaponSocketRight,
    materials,
    fistMeshes,
    clonedGeometries,
    mixer,
    walkAction,
    jumpAction,
    punchAction,
  };
}

type Props = {
  motion: RickMotion;
  equippedWeapon?: RickWeaponId | null;
  onReady?: () => void;
  phase?: number;
};

export default function RickTaylorCharacterUltra({
  motion,
  equippedWeapon = null,
  onReady,
  phase = 1,
}: Props) {
  const root = useRef<THREE.Group>(null);
  const muzzleRef = useRef<THREE.Group>(null);
  const weaponWrapRef = useRef<THREE.Group>(null);
  const [rig, setRig] = useState<RigInstance | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (!rig) return;
    const isTrans = phase === 3 || phase === 9 || phase === 11;
    for (const entry of rig.materials) {
      entry.mat.transparent = isTrans;
      entry.mat.opacity = isTrans ? 0.58 : 1.0;
      if (isTrans) {
        entry.mat.emissive.set("#4ce6ff");
        entry.mat.emissiveIntensity = phase === 11 ? 0.38 : 0.75;
        entry.mat.roughness = 0.22;
      } else {
        entry.mat.emissive.copy(entry.baseEmissive);
        entry.mat.emissiveIntensity = entry.baseEmissiveIntensity;
        entry.mat.roughness = entry.baseRoughness;
      }
      entry.mat.needsUpdate = true;
    }
  }, [rig, phase]);

  const { gl, scene, camera } = useThree();
  const threeRef = useRef({ gl, scene, camera });
  threeRef.current = { gl, scene, camera };

  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  const animWeights = useRef({ walk: 0, jump: 0, punch: 0 });
  const prevAirRef = useRef(false);
  const crouchRef = useRef(0);
  const crouchGaitRef = useRef(0);
  const gaitPhaseRef = useRef(0);
  const fistWeightRef = useRef(0.9);
  const metalShineRef = useRef(0);
  const poseOverlayRef = useRef<Partial<Record<BoneName, [number, number, number, number]>>>({});
  const boneQuatOverlayRef = useRef<Partial<Record<BoneName, THREE.Quaternion>>>({});

  useEffect(() => {
    let cancelled = false;
    let createdRig: RigInstance | null = null;
    let settled = false;
    const readyTimeout = window.setTimeout(() => {
      if (cancelled || settled) return;
      console.error("[RickUltra] O GLB excedeu 25 segundos de carregamento. Mantendo Rick visível pelo fallback enquanto o download termina.");
      setLoadFailed(true);
      onReadyRef.current?.();
    }, 25000);

    loadRickUltraGltf()
      .then(async (gltf) => {
        if (cancelled) return;
        settled = true;
        window.clearTimeout(readyTimeout);
        try {
          createdRig = buildRigInstance(gltf);
          const { gl: rGl, scene: rScene, camera: rCamera } = threeRef.current;
          await precompileGLTFShaders(createdRig.scene, rGl, rCamera, rScene);
          if (cancelled) return;
          setRig(createdRig);
          setLoadFailed(false);
          onReadyRef.current?.();
        } catch (buildErr) {
          console.warn("Falha ao construir rig de rick-taylor-3D-2.glb, usando fallback procedural:", buildErr);
          if (cancelled) return;
          setLoadFailed(true);
          onReadyRef.current?.();
        }
      })
      .catch((err) => {
        if (cancelled) return;
        settled = true;
        window.clearTimeout(readyTimeout);
        console.error("Falha ao carregar rick-taylor-3D-2.glb, usando fallback procedural:", err);
        setLoadFailed(true);
        onReadyRef.current?.();
      });

    return () => {
      cancelled = true;
      window.clearTimeout(readyTimeout);
      if (createdRig) {
        createdRig.mixer.stopAllAction();
        createdRig.mixer.uncacheRoot(createdRig.scene);
        createdRig.materials.forEach((entry) => entry.mat.dispose());
        createdRig.clonedGeometries.forEach((geo) => geo.dispose());
      }
    };
  }, []);

  const poseBones = useMemo(
    () => [
      "Spine",
      "Spine1",
      "Spine2",
      "Neck",
      "Head",
      "LeftShoulder",
      "LeftArm",
      "LeftArmTwist",
      "LeftForeArm",
      "LeftForeArmTwist",
      "LeftHand",
      "RightShoulder",
      "RightArm",
      "RightArmTwist",
      "RightForeArm",
      "RightForeArmTwist",
      "RightHand",
      "LeftUpLeg",
      "LeftLeg",
      "LeftFoot",
      "RightUpLeg",
      "RightLeg",
      "RightFoot",
    ] as BoneName[],
    []
  );

  useFrame((_, rawDt) => {
    if (!root.current || !rig) return;
    const dt = Math.min(rawDt, 0.05);
    const t = performance.now() * 0.001;
    const activeWeapon = equippedWeapon ?? motion.weapon;

    // 1. Metallic surge effect for "escorrao"
    const targetMetal = motion.specialMove === "escorrao" ? 1 : 0;
    metalShineRef.current = THREE.MathUtils.damp(
      metalShineRef.current,
      targetMetal,
      targetMetal > 0 ? 28 : 16,
      dt
    );
    if (metalShineRef.current < 0.004 && targetMetal === 0) metalShineRef.current = 0;
    const metalS = metalShineRef.current;
    for (const entry of rig.materials) {
      entry.mat.color.copy(entry.baseColor).lerp(_chromeColor, metalS * 0.72);
      entry.mat.metalness = THREE.MathUtils.lerp(entry.baseMetalness, 0.92, metalS);
      entry.mat.roughness = THREE.MathUtils.lerp(entry.baseRoughness, 0.14, metalS);
      entry.mat.envMapIntensity = THREE.MathUtils.lerp(entry.baseEnvMapIntensity || 1, 2.4, metalS);
      entry.mat.emissive.copy(entry.baseEmissive).lerp(_chromeEmissive, metalS);
      entry.mat.emissiveIntensity = THREE.MathUtils.lerp(entry.baseEmissiveIntensity, 0.35, metalS);
    }

    // 2. Determine which GLTF animation clip should drive the base pose
    const crouchingNow = Boolean(motion.crouch);
    crouchRef.current = THREE.MathUtils.damp(crouchRef.current, crouchingNow ? 1 : 0, 16, dt);
    const crouchAmt = crouchRef.current > 0.005 ? crouchRef.current : 0;

    const superJumpAir = motion.specialMove === "superJump" && motion.jumpHeight > 0.05;
    const superJumpTucked = motion.specialMove === "superJump" && Boolean(motion.superJumpTuck);
    const impactActive = motion.specialMove === "impact";
    const impactAmt = impactActive ? smoothstep(0, 0.25, motion.slideTime ?? 0.25) : 0;
    const jumpKickActive = motion.specialMove === "jumpKick" && motion.jumpHeight > 0.04;
    const headKickActive = motion.specialMove === "headKick" && motion.attackTime > 0;
    const escorraoActive = motion.specialMove === "escorrao";
    const slideRem = motion.specialMove === "slide" ? THREE.MathUtils.clamp((motion.slideTime ?? 0) / 0.58, 0, 1) : 0;
    const slideProg = motion.specialMove === "slide" ? 1 - slideRem : 0;
    const sliding =
      motion.specialMove === "slide" && (motion.slideTime ?? 0) > 0
        ? smoothstep(0, 0.14, slideProg) * (1 - smoothstep(0.80, 1.0, slideProg))
        : 0;
    const superPunchActive = motion.specialMove === "superPunch" && motion.attackTime > 0;
    const objectActionActive = motion.specialMove === "pickup" || motion.specialMove === "throw";

    const inAir = motion.jumpHeight > 0.04 && !jumpKickActive;
    const unarmedPunching =
      motion.attackTime > 0 &&
      !activeWeapon &&
      !headKickActive &&
      !jumpKickActive &&
      !superPunchActive;

    const walking =
      motion.moving &&
      !inAir &&
      !crouchingNow &&
      !sliding &&
      !escorraoActive &&
      !headKickActive &&
      !jumpKickActive &&
      !impactActive &&
      !objectActionActive &&
      motion.grabTime <= 0;

    gaitPhaseRef.current += dt * (walking ? 8.4 : 0);
    crouchGaitRef.current += dt * (motion.moving && crouchAmt > 0.01 ? 8.4 : 0);

    // Closed-fist morph target blend: full tight fist on punches, open hand on grab reach & pickup/throw
    const grabDurForFist = motion.grabStyle === "piledriver" ? 1.65 : 1.35;
    const grabProgressForFist = motion.grabTime > 0 ? THREE.MathUtils.clamp(1 - motion.grabTime / grabDurForFist, 0, 1) : 1;
    const grabReachOpen = motion.grabTime > 0 && grabProgressForFist < (motion.grabStyle === "piledriver" ? 0.28 : 0.24);
    const targetFist =
      unarmedPunching || superPunchActive
        ? 1
        : objectActionActive || grabReachOpen
          ? 0
          : motion.grabTime > 0
            ? 0.65
            : 0.9;
    fistWeightRef.current = THREE.MathUtils.damp(fistWeightRef.current, targetFist, 30, dt);
    for (const mesh of rig.fistMeshes) {
      if (mesh.morphTargetInfluences && mesh.morphTargetInfluences.length > 0) {
        mesh.morphTargetInfluences[0] = fistWeightRef.current;
      }
    }

    // Trigger one-shot GLTF Jump clip for standard jumps (skip initial baked crouch-dip & keep pure physics arc)
    const normalJumpAir = inAir && !superJumpAir && !jumpKickActive;
    if (normalJumpAir && !prevAirRef.current && rig.jumpAction) {
      rig.jumpAction.reset();
      rig.jumpAction.time = 0.22;
      rig.jumpAction.setEffectiveTimeScale(0.7);
      rig.jumpAction.play();
    }
    prevAirRef.current = normalJumpAir;

    // Procedural adducted walk replaces wide GLB Walk clip; keep GLB Walk weight 0 to eliminate A-pose splay & puppet arms
    const wTargetWalk = walking ? 1 : 0;
    const wTargetJump = normalJumpAir ? 1 : 0;
    const wTargetPunch = 0;

    animWeights.current.walk = THREE.MathUtils.damp(animWeights.current.walk, wTargetWalk, 18, dt);
    animWeights.current.jump = THREE.MathUtils.damp(animWeights.current.jump, wTargetJump, 18, dt);
    animWeights.current.punch = THREE.MathUtils.damp(animWeights.current.punch, wTargetPunch, 24, dt);

    if (rig.walkAction) {
      rig.walkAction.setEffectiveWeight(0);
    }
    if (rig.jumpAction) {
      rig.jumpAction.setEffectiveWeight(animWeights.current.jump);
    }
    if (rig.punchAction) {
      rig.punchAction.setEffectiveWeight(animWeights.current.punch);
    }

    // Reset bones to exact rest pose before AnimationMixer so partial weights blend cleanly with zero drift
    for (const name of BONE_NAMES) {
      const b = rig.bones[name];
      const rest = rig.boneRest[name];
      if (b && rest) {
        b.position.copy(rest.pos);
        b.quaternion.copy(rest.quat);
      }
    }
    rig.mixer.update(dt);
    if ((normalJumpAir || animWeights.current.jump > 0.005) && rig.bones.Hips && rig.boneRest.Hips) {
      rig.bones.Hips.position.copy(rig.boneRest.Hips.pos);
    }

    // 3. Compute adapted procedural/kinematic bone overrides in GLB local space (+Z forward, -X right, +X left)
    const desired: Partial<
      Record<BoneName, { x?: number; y?: number; z?: number; q?: THREE.Quaternion; w: number }>
    > = {};
    const setBone = (name: BoneName, x: number, y: number, z: number, w = 1) => {
      desired[name] = { x, y, z, w };
    };
    const setBoneQuat = (name: BoneName, q: THREE.Quaternion, w = 1) => {
      desired[name] = { q, w };
    };
    const lockArmTwists = (w = 1) => {
      setBone("LeftArmTwist", 0, 0, 0, w);
      setBone("LeftForeArmTwist", 0, 0, 0, w);
      setBone("RightArmTwist", 0, 0, 0, w);
      setBone("RightForeArmTwist", 0, 0, 0, w);
    };

    const attackDur =
      motion.specialMove === "headKick"
        ? 0.52
        : motion.specialMove === "jumpKick"
          ? 0.45
          : activeWeapon === "shotgun"
            ? 0.42
            : activeWeapon === "pipe"
              ? 0.68
              : activeWeapon === "machete"
                ? 0.56
                : 0.40;
    const p =
      motion.attackTime > 0
        ? activeWeapon === "pipe" && !headKickActive && !jumpKickActive
          ? THREE.MathUtils.clamp(motion.attackProgress, 0, 1)
          : THREE.MathUtils.clamp(1 - motion.attackTime / attackDur, 0, 1)
        : 0;

    // Athletic balanced Idle stance (legs brought together) & natural procedural Walk matching 3D HD
    const walkW = animWeights.current.walk;
    const idleW = THREE.MathUtils.clamp(
      1 - Math.max(walkW, animWeights.current.jump, animWeights.current.punch),
      0,
      1
    );
    const phase = gaitPhaseRef.current;
    const stride = Math.sin(phase);
    const oppositeStride = -stride;
    const swing = walking ? Math.max(0, Math.cos(phase)) : 0;
    const oppositeSwing = walking ? Math.max(0, -Math.cos(phase)) : 0;

    // Precompute walk arm targets so punches while walking blend seamlessly from/to arm swing
    if (stride >= 0) {
      _walkRArmQ.copy(Q_WALK_MID_R_ARM).slerp(Q_WALK_FWD_R_ARM, stride);
      _walkRForeQ.copy(Q_WALK_MID_R_FORE).slerp(Q_WALK_FWD_R_FORE, stride);
      _walkLArmQ.copy(Q_WALK_MID_L_ARM).slerp(Q_WALK_BACK_L_ARM, stride);
      _walkLForeQ.copy(Q_WALK_MID_L_FORE).slerp(Q_WALK_BACK_L_FORE, stride);
    } else {
      const back = -stride;
      _walkRArmQ.copy(Q_WALK_MID_R_ARM).slerp(Q_WALK_BACK_R_ARM, back);
      _walkRForeQ.copy(Q_WALK_MID_R_FORE).slerp(Q_WALK_BACK_R_FORE, back);
      _walkLArmQ.copy(Q_WALK_MID_L_ARM).slerp(Q_WALK_FWD_L_ARM, back);
      _walkLForeQ.copy(Q_WALK_MID_L_FORE).slerp(Q_WALK_FWD_L_FORE, back);
    }

    if (
      idleW > 0.02 &&
      !crouchingNow &&
      !sliding &&
      !escorraoActive &&
      !headKickActive &&
      !jumpKickActive &&
      !impactActive &&
      !objectActionActive &&
      motion.grabTime <= 0 &&
      !superPunchActive &&
      !superJumpAir
    ) {
      const breath = Math.sin(t * 2.2);
      setBone("Spine", 0.02, 0, 0, idleW * 0.85);
      setBone("Spine1", 0.03 + breath * 0.015, 0, 0, idleW * 0.85);
      setBone("Spine2", 0.04 + breath * 0.02, -0.08, 0, idleW * 0.85);
      setBone("Head", -0.04 - breath * 0.015, 0.08, 0, idleW * 0.85);
      lockArmTwists(idleW);
      setBoneQuat("LeftArm", Q_IDLE_L_ARM, idleW);
      setBoneQuat("LeftForeArm", Q_IDLE_L_FORE, idleW);
      setBoneQuat("RightArm", Q_IDLE_R_ARM, idleW);
      setBoneQuat("RightForeArm", Q_IDLE_R_FORE, idleW);
      setBoneQuat("LeftUpLeg", Q_IDLE_L_UPLEG, idleW);
      setBoneQuat("LeftLeg", Q_IDLE_L_LEG, idleW);
      setBoneQuat("LeftFoot", Q_IDLE_L_FOOT, idleW);
      setBoneQuat("RightUpLeg", Q_IDLE_R_UPLEG, idleW);
      setBoneQuat("RightLeg", Q_IDLE_R_LEG, idleW);
      setBoneQuat("RightFoot", Q_IDLE_R_FOOT, idleW);
    }

    if (
      walkW > 0.02 &&
      !crouchingNow &&
      !sliding &&
      !escorraoActive &&
      !headKickActive &&
      !jumpKickActive &&
      !impactActive &&
      !objectActionActive &&
      motion.grabTime <= 0 &&
      !superPunchActive &&
      !superJumpAir
    ) {
      if (rig.bones.Hips && rig.boneRest.Hips) {
        rig.bones.Hips.position.y =
          rig.boneRest.Hips.pos.y + Math.abs(Math.sin(phase * 2)) * 0.016 * walkW;
      }

      if (stride >= 0) {
        _walkLThighQ.copy(Q_WALK_MID_L_UPLEG).slerp(Q_WALK_FWD_L_UPLEG, stride);
        _walkLShinQ.copy(Q_WALK_MID_L_LEG).slerp(Q_WALK_FWD_L_LEG, stride);
        _walkLFootQ.copy(Q_WALK_MID_L_FOOT).slerp(Q_WALK_FWD_L_FOOT, stride);
      } else {
        const back = -stride;
        _walkLThighQ.copy(Q_WALK_MID_L_UPLEG).slerp(Q_WALK_BACK_L_UPLEG, back);
        _walkLShinQ.copy(Q_WALK_MID_L_LEG).slerp(Q_WALK_BACK_L_LEG, back);
        _walkLFootQ.copy(Q_WALK_MID_L_FOOT).slerp(Q_WALK_BACK_L_FOOT, back);
      }
      if (swing > 0.01) {
        _walkLShinQ.slerp(Q_WALK_SWING_L_LEG, swing * 0.85);
        _walkLFootQ.slerp(Q_WALK_SWING_L_FOOT, swing * 0.65);
      }

      if (oppositeStride >= 0) {
        _walkRThighQ.copy(Q_WALK_MID_R_UPLEG).slerp(Q_WALK_FWD_R_UPLEG, oppositeStride);
        _walkRShinQ.copy(Q_WALK_MID_R_LEG).slerp(Q_WALK_FWD_R_LEG, oppositeStride);
        _walkRFootQ.copy(Q_WALK_MID_R_FOOT).slerp(Q_WALK_FWD_R_FOOT, oppositeStride);
      } else {
        const back = -oppositeStride;
        _walkRThighQ.copy(Q_WALK_MID_R_UPLEG).slerp(Q_WALK_BACK_R_UPLEG, back);
        _walkRShinQ.copy(Q_WALK_MID_R_LEG).slerp(Q_WALK_BACK_R_LEG, back);
        _walkRFootQ.copy(Q_WALK_MID_R_FOOT).slerp(Q_WALK_BACK_R_FOOT, back);
      }
      if (oppositeSwing > 0.01) {
        _walkRShinQ.slerp(Q_WALK_SWING_R_LEG, oppositeSwing * 0.85);
        _walkRFootQ.slerp(Q_WALK_SWING_R_FOOT, oppositeSwing * 0.65);
      }

      const torsoLean = 0.035 + swing * 0.025;
      const torsoYaw = stride * 0.045;
      const torsoRoll = -stride * 0.035;
      setBone("Spine", torsoLean * 0.45, torsoYaw * 0.42, torsoRoll * 0.42, walkW);
      setBone("Spine1", torsoLean * 0.55, torsoYaw * 0.52, torsoRoll * 0.5, walkW);
      setBone("Spine2", torsoLean * 0.55, torsoYaw * 0.58, torsoRoll * 0.5, walkW);
      setBone("Head", -torsoLean * 0.6, -torsoYaw * 0.7, 0, walkW);
      lockArmTwists(walkW);
      setBoneQuat("LeftShoulder", Q_WALK_L_SHOULDER, walkW);
      setBoneQuat("RightShoulder", Q_WALK_R_SHOULDER, walkW);
      setBoneQuat("LeftArm", _walkLArmQ, walkW);
      setBoneQuat("LeftForeArm", _walkLForeQ, walkW);
      setBoneQuat("RightArm", _walkRArmQ, walkW);
      setBoneQuat("RightForeArm", _walkRForeQ, walkW);
      setBoneQuat("LeftUpLeg", _walkLThighQ, walkW);
      setBoneQuat("LeftLeg", _walkLShinQ, walkW);
      setBoneQuat("LeftFoot", _walkLFootQ, walkW);
      setBoneQuat("RightUpLeg", _walkRThighQ, walkW);
      setBoneQuat("RightLeg", _walkRShinQ, walkW);
      setBoneQuat("RightFoot", _walkRFootQ, walkW);
    }

    // Weapon holding & adapted strikes (Shotgun, Pipe, Machete/Sickle)
    if (!superPunchActive && activeWeapon === "shotgun") {
      const aimPitch = motion.shotgunAimPitch ?? 0;
      const aimYaw = motion.shotgunAimYaw ?? 0;
      let sgSpineX = 0.02;
      let sgSpineY = -0.04 + aimYaw * 0.25;
      let sgSpine1X = 0.02 - aimPitch * 0.32;
      let sgSpine1Y = -0.05 + aimYaw * 0.32;
      let sgSpine2X = 0.03 - aimPitch * 0.48;
      let sgSpine2Y = -0.06 + aimYaw * 0.42;
      let sgHeadX = -0.04 + aimPitch * 0.35;
      let sgHeadY = 0.10 - aimYaw * 0.35;
      _poseLArmQ.copy(Q_SG_READY_L_ARM);
      _poseLForeQ.copy(Q_SG_READY_L_FORE);
      _poseRArmQ.copy(Q_SG_READY_R_ARM);
      _poseRForeQ.copy(Q_SG_READY_R_FORE);
      _poseRHandQ.copy(Q_SG_READY_R_HAND);

      if (motion.attackTime > 0) {
        const firePitch = motion.shotgunAimPitch ?? 0.14;
        if (p < 0.24) {
          const aimEase = smoothstep(0, 0.2, p);
          sgSpineY = THREE.MathUtils.lerp(-0.04 + aimYaw * 0.25, aimYaw * 0.22, aimEase);
          sgSpine1X = THREE.MathUtils.lerp(0.02 - aimPitch * 0.32, -firePitch * 0.32, aimEase);
          sgSpine1Y = THREE.MathUtils.lerp(-0.05 + aimYaw * 0.32, aimYaw * 0.30, aimEase);
          sgSpine2X = THREE.MathUtils.lerp(0.03 - aimPitch * 0.48, -firePitch * 0.48, aimEase);
          sgSpine2Y = THREE.MathUtils.lerp(-0.06 + aimYaw * 0.42, aimYaw * 0.38, aimEase);
          sgHeadX = THREE.MathUtils.lerp(-0.04 + aimPitch * 0.35, firePitch * 0.35, aimEase);
          sgHeadY = THREE.MathUtils.lerp(0.10 - aimYaw * 0.35, -aimYaw * 0.35, aimEase);
          _poseLArmQ.slerp(Q_SG_AIM_L_ARM, aimEase);
          _poseLForeQ.slerp(Q_SG_AIM_L_FORE, aimEase);
          _poseRArmQ.slerp(Q_SG_AIM_R_ARM, aimEase);
          _poseRForeQ.slerp(Q_SG_AIM_R_FORE, aimEase);
          _poseRHandQ.slerp(Q_SG_AIM_R_HAND, aimEase);
        } else {
          const kick = p < 0.42 ? smoothstep(0.24, 0.32, p) : 1 - smoothstep(0.42, 0.94, p);
          const settle = 1 - smoothstep(0.52, 1.0, p);
          sgSpineX = 0.02 - kick * 0.05;
          sgSpineY = THREE.MathUtils.lerp(-0.04 + aimYaw * 0.25, aimYaw * 0.22, settle);
          sgSpine1X = -THREE.MathUtils.lerp(aimPitch, firePitch, settle) * 0.32 + 0.02 - kick * 0.06;
          sgSpine1Y = THREE.MathUtils.lerp(-0.05 + aimYaw * 0.32, aimYaw * 0.30, settle);
          sgSpine2X = -THREE.MathUtils.lerp(aimPitch, firePitch, settle) * 0.48 + 0.03 - kick * 0.10;
          sgSpine2Y = THREE.MathUtils.lerp(-0.06 + aimYaw * 0.42, aimYaw * 0.38, settle) - kick * 0.06;
          sgHeadX = THREE.MathUtils.lerp(aimPitch, firePitch, settle) * 0.35 - 0.04 + kick * 0.08;
          sgHeadY = 0.10 - aimYaw * 0.35;
          _poseLArmQ.slerp(Q_SG_AIM_L_ARM, settle);
          _poseLForeQ.slerp(Q_SG_AIM_L_FORE, settle);
          _poseRArmQ.slerp(Q_SG_AIM_R_ARM, settle);
          _poseRForeQ.slerp(Q_SG_AIM_R_FORE, settle);
          _poseRHandQ.slerp(Q_SG_AIM_R_HAND, settle);
        }
      }
      setBone("Spine", sgSpineX, sgSpineY, 0, 0.95);
      setBone("Spine1", sgSpine1X, sgSpine1Y, 0, 0.95);
      setBone("Spine2", sgSpine2X, sgSpine2Y, 0, 0.95);
      setBone("Head", sgHeadX, sgHeadY, 0, 0.95);
      setBone("LeftShoulder", 0, 0, 0, 1);
      setBone("RightShoulder", 0, 0, 0, 1);
      lockArmTwists(1);
      setBoneQuat("LeftArm", _poseLArmQ, 1);
      setBoneQuat("LeftForeArm", _poseLForeQ, 1);
      setBoneQuat("RightArm", _poseRArmQ, 1);
      setBoneQuat("RightForeArm", _poseRForeQ, 1);
      setBoneQuat("RightHand", _poseRHandQ, 1);
    } else if (!superPunchActive && (activeWeapon === "pipe" || activeWeapon === "sickle")) {
      let pSpineX = 0.02;
      let pSpineY = -0.03;
      let pSpine1X = 0.02;
      let pSpine1Y = -0.04;
      let pSpine2X = 0.03;
      let pSpine2Y = -0.04;
      let pHeadX = -0.04;
      let pHeadY = 0.08;
      _poseLArmQ.copy(Q_PIPE_READY_L_ARM);
      _poseLForeQ.copy(Q_PIPE_READY_L_FORE);
      _poseRArmQ.copy(Q_PIPE_READY_R_ARM);
      _poseRForeQ.copy(Q_PIPE_READY_R_FORE);
      _poseRHandQ.copy(Q_PIPE_READY_R_HAND);

      if (motion.attackTime > 0) {
        if (activeWeapon === "sickle" || motion.attackStyle === "bat") {
          // Circular baseball-bat horizontal sweep (used by pipe "bat" wall-sticking swing & sickle)
          if (p < 0.28) {
            const w = smoothstep(0, 0.28, p);
            pSpineX = THREE.MathUtils.lerp(0.02, -0.04, w);
            pSpineY = THREE.MathUtils.lerp(-0.03, -0.18, w);
            pSpine1X = THREE.MathUtils.lerp(0.02, -0.05, w);
            pSpine1Y = THREE.MathUtils.lerp(-0.04, -0.22, w);
            pSpine2X = THREE.MathUtils.lerp(0.03, -0.05, w);
            pSpine2Y = THREE.MathUtils.lerp(-0.04, -0.22, w);
            pHeadX = THREE.MathUtils.lerp(-0.04, 0.07, w);
            pHeadY = THREE.MathUtils.lerp(0.08, 0.40, w);
            _poseLArmQ.slerp(Q_PIPE_BAT_WIND_L_ARM, w);
            _poseLForeQ.slerp(Q_PIPE_BAT_WIND_L_FORE, w);
            _poseRArmQ.slerp(Q_PIPE_BAT_WIND_R_ARM, w);
            _poseRForeQ.slerp(Q_PIPE_BAT_WIND_R_FORE, w);
            _poseRHandQ.slerp(Q_PIPE_BAT_WIND_R_HAND, w);
          } else if (p < 0.72) {
            const sw = smoothstep(0.28, 0.72, p);
            const snap = 1 - Math.pow(1 - sw, 2.2);
            if (snap < 0.5) {
              const k = snap * 2;
              pSpineX = THREE.MathUtils.lerp(-0.04, 0.03, k);
              pSpineY = THREE.MathUtils.lerp(-0.18, 0.02, k);
              pSpine1X = THREE.MathUtils.lerp(-0.05, 0.03, k);
              pSpine1Y = THREE.MathUtils.lerp(-0.22, 0.02, k);
              pSpine2X = THREE.MathUtils.lerp(-0.05, 0.03, k);
              pSpine2Y = THREE.MathUtils.lerp(-0.22, 0.02, k);
              pHeadX = THREE.MathUtils.lerp(0.07, -0.04, k);
              pHeadY = THREE.MathUtils.lerp(0.40, -0.03, k);
              _poseLArmQ.copy(Q_PIPE_BAT_WIND_L_ARM).slerp(Q_PIPE_BAT_MID_L_ARM, k);
              _poseLForeQ.copy(Q_PIPE_BAT_WIND_L_FORE).slerp(Q_PIPE_BAT_MID_L_FORE, k);
              _poseRArmQ.copy(Q_PIPE_BAT_WIND_R_ARM).slerp(Q_PIPE_BAT_MID_R_ARM, k);
              _poseRForeQ.copy(Q_PIPE_BAT_WIND_R_FORE).slerp(Q_PIPE_BAT_MID_R_FORE, k);
              _poseRHandQ.copy(Q_PIPE_BAT_WIND_R_HAND).slerp(Q_PIPE_BAT_MID_R_HAND, k);
            } else {
              const k = (snap - 0.5) * 2;
              pSpineX = THREE.MathUtils.lerp(0.03, 0.07, k);
              pSpineY = THREE.MathUtils.lerp(0.02, 0.22, k);
              pSpine1X = THREE.MathUtils.lerp(0.03, 0.08, k);
              pSpine1Y = THREE.MathUtils.lerp(0.02, 0.25, k);
              pSpine2X = THREE.MathUtils.lerp(0.03, 0.08, k);
              pSpine2Y = THREE.MathUtils.lerp(0.02, 0.25, k);
              pHeadX = THREE.MathUtils.lerp(-0.04, -0.12, k);
              pHeadY = THREE.MathUtils.lerp(-0.03, -0.46, k);
              _poseLArmQ.copy(Q_PIPE_BAT_MID_L_ARM).slerp(Q_PIPE_BAT_SW_L_ARM, k);
              _poseLForeQ.copy(Q_PIPE_BAT_MID_L_FORE).slerp(Q_PIPE_BAT_SW_L_FORE, k);
              _poseRArmQ.copy(Q_PIPE_BAT_MID_R_ARM).slerp(Q_PIPE_BAT_SW_R_ARM, k);
              _poseRForeQ.copy(Q_PIPE_BAT_MID_R_FORE).slerp(Q_PIPE_BAT_SW_R_FORE, k);
              _poseRHandQ.copy(Q_PIPE_BAT_MID_R_HAND).slerp(Q_PIPE_BAT_SW_R_HAND, k);
            }
          } else {
            const rec = smoothstep(0.72, 1, p);
            pSpineX = THREE.MathUtils.lerp(0.07, 0.02, rec);
            pSpineY = THREE.MathUtils.lerp(0.22, -0.03, rec);
            pSpine1X = THREE.MathUtils.lerp(0.08, 0.02, rec);
            pSpine1Y = THREE.MathUtils.lerp(0.25, -0.04, rec);
            pSpine2X = THREE.MathUtils.lerp(0.08, 0.03, rec);
            pSpine2Y = THREE.MathUtils.lerp(0.25, -0.04, rec);
            pHeadX = THREE.MathUtils.lerp(-0.12, -0.04, rec);
            pHeadY = THREE.MathUtils.lerp(-0.46, 0.08, rec);
            _poseLArmQ.copy(Q_PIPE_BAT_SW_L_ARM).slerp(Q_PIPE_READY_L_ARM, rec);
            _poseLForeQ.copy(Q_PIPE_BAT_SW_L_FORE).slerp(Q_PIPE_READY_L_FORE, rec);
            _poseRArmQ.copy(Q_PIPE_BAT_SW_R_ARM).slerp(Q_PIPE_READY_R_ARM, rec);
            _poseRForeQ.copy(Q_PIPE_BAT_SW_R_FORE).slerp(Q_PIPE_READY_R_FORE, rec);
            _poseRHandQ.copy(Q_PIPE_BAT_SW_R_HAND).slerp(Q_PIPE_READY_R_HAND, rec);
          }
        } else {
          // Two-handed overhead smash
          if (p < 0.38) {
            const lift = smoothstep(0, 0.38, p);
            pSpineX = THREE.MathUtils.lerp(0.02, -0.08, lift);
            pSpineY = THREE.MathUtils.lerp(-0.03, -0.04, lift);
            pSpine1X = THREE.MathUtils.lerp(0.02, -0.10, lift);
            pSpine1Y = THREE.MathUtils.lerp(-0.04, -0.05, lift);
            pSpine2X = THREE.MathUtils.lerp(0.03, -0.12, lift);
            pSpine2Y = THREE.MathUtils.lerp(-0.04, -0.05, lift);
            pHeadX = THREE.MathUtils.lerp(-0.04, -0.10, lift);
            _poseLArmQ.slerp(Q_PIPE_OVER_LIFT_L_ARM, lift);
            _poseLForeQ.slerp(Q_PIPE_OVER_LIFT_L_FORE, lift);
            _poseRArmQ.slerp(Q_PIPE_OVER_LIFT_R_ARM, lift);
            _poseRForeQ.slerp(Q_PIPE_OVER_LIFT_R_FORE, lift);
            _poseRHandQ.slerp(Q_PIPE_OVER_LIFT_R_HAND, lift);
          } else if (p < 0.66) {
            const down = smoothstep(0.38, 0.66, p);
            const impact = 1 - Math.pow(1 - down, 3);
            pSpineX = THREE.MathUtils.lerp(-0.08, 0.14, impact);
            pSpineY = THREE.MathUtils.lerp(-0.04, 0.04, impact);
            pSpine1X = THREE.MathUtils.lerp(-0.10, 0.16, impact);
            pSpine1Y = THREE.MathUtils.lerp(-0.05, 0.06, impact);
            pSpine2X = THREE.MathUtils.lerp(-0.12, 0.18, impact);
            pSpine2Y = THREE.MathUtils.lerp(-0.05, 0.06, impact);
            pHeadX = THREE.MathUtils.lerp(-0.10, -0.24, impact);
            pHeadY = THREE.MathUtils.lerp(0.08, -0.10, impact);
            _poseLArmQ.copy(Q_PIPE_OVER_LIFT_L_ARM).slerp(Q_PIPE_OVER_SM_L_ARM, impact);
            _poseLForeQ.copy(Q_PIPE_OVER_LIFT_L_FORE).slerp(Q_PIPE_OVER_SM_L_FORE, impact);
            _poseRArmQ.copy(Q_PIPE_OVER_LIFT_R_ARM).slerp(Q_PIPE_OVER_SM_R_ARM, impact);
            _poseRForeQ.copy(Q_PIPE_OVER_LIFT_R_FORE).slerp(Q_PIPE_OVER_SM_R_FORE, impact);
            _poseRHandQ.copy(Q_PIPE_OVER_LIFT_R_HAND).slerp(Q_PIPE_OVER_SM_R_HAND, impact);
          } else {
            const rec = smoothstep(0.66, 1, p);
            pSpineX = THREE.MathUtils.lerp(0.14, 0.02, rec);
            pSpineY = THREE.MathUtils.lerp(0.04, -0.03, rec);
            pSpine1X = THREE.MathUtils.lerp(0.16, 0.02, rec);
            pSpine1Y = THREE.MathUtils.lerp(0.06, -0.04, rec);
            pSpine2X = THREE.MathUtils.lerp(0.18, 0.03, rec);
            pSpine2Y = THREE.MathUtils.lerp(0.06, -0.04, rec);
            pHeadX = THREE.MathUtils.lerp(-0.24, -0.04, rec);
            pHeadY = THREE.MathUtils.lerp(-0.10, 0.08, rec);
            _poseLArmQ.copy(Q_PIPE_OVER_SM_L_ARM).slerp(Q_PIPE_READY_L_ARM, rec);
            _poseLForeQ.copy(Q_PIPE_OVER_SM_L_FORE).slerp(Q_PIPE_READY_L_FORE, rec);
            _poseRArmQ.copy(Q_PIPE_OVER_SM_R_ARM).slerp(Q_PIPE_READY_R_ARM, rec);
            _poseRForeQ.copy(Q_PIPE_OVER_SM_R_FORE).slerp(Q_PIPE_READY_R_FORE, rec);
            _poseRHandQ.copy(Q_PIPE_OVER_SM_R_HAND).slerp(Q_PIPE_READY_R_HAND, rec);
          }
        }
      }
      const pw = motion.attackTime > 0 ? 1 : 0.92;
      setBone("Spine", pSpineX, pSpineY, 0, pw);
      setBone("Spine1", pSpine1X, pSpine1Y, 0, pw);
      setBone("Spine2", pSpine2X, pSpine2Y, 0, pw);
      setBone("Head", pHeadX, pHeadY, 0, pw);
      setBone("LeftShoulder", 0, 0, 0, 1);
      setBone("RightShoulder", 0, 0, 0, 1);
      lockArmTwists(1);
      setBoneQuat("LeftArm", _poseLArmQ, motion.attackTime > 0 ? 1 : 0.72);
      setBoneQuat("LeftForeArm", _poseLForeQ, motion.attackTime > 0 ? 1 : 0.72);
      setBoneQuat("RightArm", _poseRArmQ, 1);
      setBoneQuat("RightForeArm", _poseRForeQ, 1);
      setBoneQuat("RightHand", _poseRHandQ, 1);
    } else if (!superPunchActive && activeWeapon === "machete") {
      let mSpineX = 0.02;
      let mSpineY = -0.03;
      let mSpine1X = 0.02;
      let mSpine1Y = -0.04;
      let mSpine2X = 0.03;
      let mSpine2Y = -0.04;
      let mHeadX = -0.04;
      let mHeadY = 0.08;
      _poseLArmQ.copy(Q_PIPE_READY_L_ARM);
      _poseLForeQ.copy(Q_PIPE_READY_L_FORE);
      _poseRArmQ.copy(Q_PIPE_READY_R_ARM);
      _poseRForeQ.copy(Q_PIPE_READY_R_FORE);
      _poseRHandQ.copy(Q_PIPE_READY_R_HAND);

      if (motion.attackTime > 0) {
        if (motion.attackStyle === "macheteArm") {
          if (p < 0.28) {
            const wind = smoothstep(0, 0.28, p);
            mSpineX = THREE.MathUtils.lerp(0.02, -0.02, wind);
            mSpineY = THREE.MathUtils.lerp(-0.03, 0.10, wind);
            mSpine1X = THREE.MathUtils.lerp(0.02, -0.03, wind);
            mSpine1Y = THREE.MathUtils.lerp(-0.04, 0.12, wind);
            mSpine2X = THREE.MathUtils.lerp(0.03, -0.03, wind);
            mSpine2Y = THREE.MathUtils.lerp(-0.04, 0.14, wind);
            mHeadX = THREE.MathUtils.lerp(-0.04, 0.04, wind);
            mHeadY = THREE.MathUtils.lerp(0.08, -0.22, wind);
            _poseLArmQ.slerp(Q_MACH_ARM_W_L_ARM, wind);
            _poseLForeQ.slerp(Q_MACH_ARM_W_L_FORE, wind);
            _poseRArmQ.slerp(Q_MACH_ARM_W_R_ARM, wind);
            _poseRForeQ.slerp(Q_MACH_ARM_W_R_FORE, wind);
            _poseRHandQ.slerp(Q_MACH_ARM_W_R_HAND, wind);
          } else if (p < 0.62) {
            const cut = smoothstep(0.28, 0.62, p);
            const snap = 1 - Math.pow(1 - cut, 2.5);
            mSpineX = THREE.MathUtils.lerp(-0.02, 0.06, snap);
            mSpineY = THREE.MathUtils.lerp(0.10, -0.18, snap);
            mSpine1X = THREE.MathUtils.lerp(-0.03, 0.08, snap);
            mSpine1Y = THREE.MathUtils.lerp(0.12, -0.22, snap);
            mSpine2X = THREE.MathUtils.lerp(-0.03, 0.08, snap);
            mSpine2Y = THREE.MathUtils.lerp(0.14, -0.24, snap);
            mHeadX = THREE.MathUtils.lerp(0.04, -0.10, snap);
            mHeadY = THREE.MathUtils.lerp(-0.22, 0.38, snap);
            _poseLArmQ.copy(Q_MACH_ARM_W_L_ARM).slerp(Q_MACH_ARM_C_L_ARM, snap);
            _poseLForeQ.copy(Q_MACH_ARM_W_L_FORE).slerp(Q_MACH_ARM_C_L_FORE, snap);
            _poseRArmQ.copy(Q_MACH_ARM_W_R_ARM).slerp(Q_MACH_ARM_C_R_ARM, snap);
            _poseRForeQ.copy(Q_MACH_ARM_W_R_FORE).slerp(Q_MACH_ARM_C_R_FORE, snap);
            _poseRHandQ.copy(Q_MACH_ARM_W_R_HAND).slerp(Q_MACH_ARM_C_R_HAND, snap);
          } else {
            const rec = smoothstep(0.62, 1, p);
            mSpineX = THREE.MathUtils.lerp(0.06, 0.02, rec);
            mSpineY = THREE.MathUtils.lerp(-0.18, -0.03, rec);
            mSpine1X = THREE.MathUtils.lerp(0.08, 0.02, rec);
            mSpine1Y = THREE.MathUtils.lerp(-0.22, -0.04, rec);
            mSpine2X = THREE.MathUtils.lerp(0.08, 0.03, rec);
            mSpine2Y = THREE.MathUtils.lerp(-0.24, -0.04, rec);
            mHeadX = THREE.MathUtils.lerp(-0.10, -0.04, rec);
            mHeadY = THREE.MathUtils.lerp(0.38, 0.08, rec);
            _poseLArmQ.copy(Q_MACH_ARM_C_L_ARM).slerp(Q_PIPE_READY_L_ARM, rec);
            _poseLForeQ.copy(Q_MACH_ARM_C_L_FORE).slerp(Q_PIPE_READY_L_FORE, rec);
            _poseRArmQ.copy(Q_MACH_ARM_C_R_ARM).slerp(Q_PIPE_READY_R_ARM, rec);
            _poseRForeQ.copy(Q_MACH_ARM_C_R_FORE).slerp(Q_PIPE_READY_R_FORE, rec);
            _poseRHandQ.copy(Q_MACH_ARM_C_R_HAND).slerp(Q_PIPE_READY_R_HAND, rec);
          }
        } else {
          if (p < 0.34) {
            const ease = smoothstep(0, 0.34, p);
            mSpineX = THREE.MathUtils.lerp(0.02, -0.04, ease);
            mSpineY = THREE.MathUtils.lerp(-0.03, -0.12, ease);
            mSpine1X = THREE.MathUtils.lerp(0.02, -0.04, ease);
            mSpine1Y = THREE.MathUtils.lerp(-0.04, -0.15, ease);
            mSpine2X = THREE.MathUtils.lerp(0.03, -0.05, ease);
            mSpine2Y = THREE.MathUtils.lerp(-0.04, -0.18, ease);
            mHeadX = THREE.MathUtils.lerp(-0.04, 0.04, ease);
            mHeadY = THREE.MathUtils.lerp(0.08, 0.25, ease);
            _poseLArmQ.slerp(Q_MACH_HD_L_L_ARM, ease);
            _poseLForeQ.slerp(Q_MACH_HD_L_L_FORE, ease);
            _poseRArmQ.slerp(Q_MACH_HD_L_R_ARM, ease);
            _poseRForeQ.slerp(Q_MACH_HD_L_R_FORE, ease);
            _poseRHandQ.slerp(Q_MACH_HD_L_R_HAND, ease);
          } else if (p < 0.62) {
            const s = (p - 0.34) / 0.28;
            const snap = 1 - Math.pow(1 - s, 2.2);
            mSpineX = THREE.MathUtils.lerp(-0.04, 0.08, snap);
            mSpineY = THREE.MathUtils.lerp(-0.12, 0.14, snap);
            mSpine1X = THREE.MathUtils.lerp(-0.04, 0.08, snap);
            mSpine1Y = THREE.MathUtils.lerp(-0.15, 0.18, snap);
            mSpine2X = THREE.MathUtils.lerp(-0.05, 0.10, snap);
            mSpine2Y = THREE.MathUtils.lerp(-0.18, 0.20, snap);
            mHeadX = THREE.MathUtils.lerp(0.04, -0.14, snap);
            mHeadY = THREE.MathUtils.lerp(0.25, -0.32, snap);
            _poseLArmQ.copy(Q_MACH_HD_L_L_ARM).slerp(Q_MACH_HD_C_L_ARM, snap);
            _poseLForeQ.copy(Q_MACH_HD_L_L_FORE).slerp(Q_MACH_HD_C_L_FORE, snap);
            _poseRArmQ.copy(Q_MACH_HD_L_R_ARM).slerp(Q_MACH_HD_C_R_ARM, snap);
            _poseRForeQ.copy(Q_MACH_HD_L_R_FORE).slerp(Q_MACH_HD_C_R_FORE, snap);
            _poseRHandQ.copy(Q_MACH_HD_L_R_HAND).slerp(Q_MACH_HD_C_R_HAND, snap);
          } else {
            const r = smoothstep(0.62, 1, p);
            mSpineX = THREE.MathUtils.lerp(0.08, 0.02, r);
            mSpineY = THREE.MathUtils.lerp(0.14, -0.03, r);
            mSpine1X = THREE.MathUtils.lerp(0.08, 0.02, r);
            mSpine1Y = THREE.MathUtils.lerp(0.18, -0.04, r);
            mSpine2X = THREE.MathUtils.lerp(0.10, 0.03, r);
            mSpine2Y = THREE.MathUtils.lerp(0.20, -0.04, r);
            mHeadX = THREE.MathUtils.lerp(-0.14, -0.04, r);
            mHeadY = THREE.MathUtils.lerp(-0.32, 0.08, r);
            _poseLArmQ.copy(Q_MACH_HD_C_L_ARM).slerp(Q_PIPE_READY_L_ARM, r);
            _poseLForeQ.copy(Q_MACH_HD_C_L_FORE).slerp(Q_PIPE_READY_L_FORE, r);
            _poseRArmQ.copy(Q_MACH_HD_C_R_ARM).slerp(Q_PIPE_READY_R_ARM, r);
            _poseRForeQ.copy(Q_MACH_HD_C_R_FORE).slerp(Q_PIPE_READY_R_FORE, r);
            _poseRHandQ.copy(Q_MACH_HD_C_R_HAND).slerp(Q_PIPE_READY_R_HAND, r);
          }
        }
      }
      const mw = motion.attackTime > 0 ? 1 : 0.85;
      setBone("Spine", mSpineX, mSpineY, 0, mw);
      setBone("Spine1", mSpine1X, mSpine1Y, 0, mw);
      setBone("Spine2", mSpine2X, mSpine2Y, 0, mw);
      setBone("Head", mHeadX, mHeadY, 0, mw);
      setBone("LeftShoulder", 0, 0, 0, 1);
      setBone("RightShoulder", 0, 0, 0, 1);
      lockArmTwists(1);
      if (motion.attackTime > 0) {
        setBoneQuat("LeftArm", _poseLArmQ, 0.95);
        setBoneQuat("LeftForeArm", _poseLForeQ, 0.95);
      }
      setBoneQuat("RightArm", _poseRArmQ, 1);
      setBoneQuat("RightForeArm", _poseRForeQ, 1);
      setBoneQuat("RightHand", _poseRHandQ, 1);
    }

    // Super Punch 3-hit blazing combo: Right (fire) -> Left (no fire) -> Right (fire) + forward slide
    if (superPunchActive) {
      const q = THREE.MathUtils.clamp(motion.attackProgress ?? 0, 0, 1);
      const step = motion.superPunchStep ?? 0;
      const isLeftStep = step === 1;
      let spSpineX = 0.06;
      let spSpineY = 0;
      let spSpine1X = 0.06;
      let spSpine1Y = 0;
      let spSpine2X = 0.08;
      let spSpine2Y = 0;
      let spHeadX = -0.10;
      let spHeadY = 0;
      let spShY = 0;
      let spShZ = 0;

      const windArmQ = isLeftStep ? Q_PUNCH_WIND_L_ARM : Q_PUNCH_WIND_R_ARM;
      const windForeQ = isLeftStep ? Q_PUNCH_WIND_L_FORE : Q_PUNCH_WIND_R_FORE;
      const midArmQ = isLeftStep ? Q_PUNCH_MID_L_ARM : Q_PUNCH_MID_R_ARM;
      const midForeQ = isLeftStep ? Q_PUNCH_MID_L_FORE : Q_PUNCH_MID_R_FORE;
      const extArmQ = isLeftStep ? Q_PUNCH_EXT_L_ARM : Q_PUNCH_EXT_R_ARM;
      const extForeQ = isLeftStep ? Q_PUNCH_EXT_L_FORE : Q_PUNCH_EXT_R_FORE;
      const guardArmQ = isLeftStep ? Q_GUARD_R_ARM : Q_GUARD_L_ARM;
      const guardForeQ = isLeftStep ? Q_GUARD_R_FORE : Q_GUARD_L_FORE;
      const counterArmQ = isLeftStep ? Q_COUNTER_R_ARM : Q_COUNTER_L_ARM;
      const counterForeQ = isLeftStep ? Q_COUNTER_R_FORE : Q_COUNTER_L_FORE;
      const idlePunchArmQ = isLeftStep ? Q_IDLE_L_ARM : Q_IDLE_R_ARM;
      const idlePunchForeQ = isLeftStep ? Q_IDLE_L_FORE : Q_IDLE_R_FORE;

      const punchArmOut = isLeftStep ? _punchLArmQuat : _punchRArmQuat;
      const punchForeOut = isLeftStep ? _punchLForeQuat : _punchRForeQuat;
      const guardArmOut = isLeftStep ? _punchRArmQuat : _punchLArmQuat;
      const guardForeOut = isLeftStep ? _punchRForeQuat : _punchLForeQuat;

      const punchHandOut = isLeftStep ? _punchLHandQuat : _punchRHandQuat;
      const punchHandTarget = isLeftStep ? Q_PUNCH_EXT_L_HAND : Q_PUNCH_EXT_R_HAND;
      const guardHandOut = isLeftStep ? _punchRHandQuat : _punchLHandQuat;
      guardHandOut.copy(Q_REST_HAND);

      if (q < 0.24) {
        const w = smoothstep(0, 0.24, q);
        const fromIdle = step === 0;
        spSpineY = THREE.MathUtils.lerp(0, -0.16, w);
        spSpine1Y = THREE.MathUtils.lerp(0, -0.22, w);
        spSpine2Y = THREE.MathUtils.lerp(0, -0.25, w);
        spHeadY = THREE.MathUtils.lerp(0, 0.36, w);
        spShY = THREE.MathUtils.lerp(0, -0.24, w);
        spShZ = THREE.MathUtils.lerp(0, -0.04, w);
        punchArmOut.copy(fromIdle ? idlePunchArmQ : windArmQ).slerp(windArmQ, w);
        punchForeOut.copy(fromIdle ? idlePunchForeQ : windForeQ).slerp(windForeQ, w);
        punchHandOut.copy(Q_REST_HAND);
        guardArmOut.copy(guardArmQ);
        guardForeOut.copy(guardForeQ);
      } else if (q < 0.54) {
        const s = (q - 0.24) / 0.30;
        const snap = 1 - Math.pow(1 - s, 3);
        spSpineX = THREE.MathUtils.lerp(0.06, 0.01, snap);
        spSpineY = THREE.MathUtils.lerp(-0.16, 0.19, snap);
        spSpine1X = THREE.MathUtils.lerp(0.06, 0.01, snap);
        spSpine1Y = THREE.MathUtils.lerp(-0.22, 0.26, snap);
        spSpine2X = THREE.MathUtils.lerp(0.08, 0.02, snap);
        spSpine2Y = THREE.MathUtils.lerp(-0.25, 0.29, snap);
        spHeadX = THREE.MathUtils.lerp(-0.10, -0.04, snap);
        spHeadY = THREE.MathUtils.lerp(0.36, -0.46, snap);
        spShY = THREE.MathUtils.lerp(-0.24, 0.38, snap);
        spShZ = THREE.MathUtils.lerp(-0.04, -0.06, snap);
        if (snap < 0.45) {
          const k = snap / 0.45;
          punchArmOut.copy(windArmQ).slerp(midArmQ, k);
          punchForeOut.copy(windForeQ).slerp(midForeQ, k);
        } else {
          const k = (snap - 0.45) / 0.55;
          punchArmOut.copy(midArmQ).slerp(extArmQ, k);
          punchForeOut.copy(midForeQ).slerp(extForeQ, k);
        }
        punchHandOut.copy(Q_REST_HAND).slerp(punchHandTarget, snap);
        const cw = smoothstep(0.2, 0.9, snap);
        guardArmOut.copy(guardArmQ).slerp(counterArmQ, cw);
        guardForeOut.copy(guardForeQ).slerp(counterForeQ, cw);
      } else if (q < 0.68) {
        spSpineX = 0.01;
        spSpineY = 0.19;
        spSpine1X = 0.01;
        spSpine1Y = 0.26;
        spSpine2X = 0.02;
        spSpine2Y = 0.29;
        spHeadX = -0.04;
        spHeadY = -0.46;
        spShY = 0.38;
        spShZ = -0.06;
        punchArmOut.copy(extArmQ);
        punchForeOut.copy(extForeQ);
        punchHandOut.copy(punchHandTarget);
        guardArmOut.copy(counterArmQ);
        guardForeOut.copy(counterForeQ);
      } else {
        const r = smoothstep(0.68, 1.0, q);
        spSpineX = THREE.MathUtils.lerp(0.01, 0.04, r);
        spSpineY = THREE.MathUtils.lerp(0.19, -0.12, r);
        spSpine1X = THREE.MathUtils.lerp(0.01, 0.04, r);
        spSpine1Y = THREE.MathUtils.lerp(0.26, -0.16, r);
        spSpine2X = THREE.MathUtils.lerp(0.02, 0.06, r);
        spSpine2Y = THREE.MathUtils.lerp(0.29, -0.20, r);
        spHeadX = THREE.MathUtils.lerp(-0.04, -0.08, r);
        spHeadY = THREE.MathUtils.lerp(-0.46, 0.28, r);
        spShY = THREE.MathUtils.lerp(0.38, -0.18, r);
        spShZ = THREE.MathUtils.lerp(-0.06, -0.02, r);
        if (r < 0.45) {
          const k = r / 0.45;
          punchArmOut.copy(extArmQ).slerp(midArmQ, k);
          punchForeOut.copy(extForeQ).slerp(midForeQ, k);
        } else {
          const k = (r - 0.45) / 0.55;
          const finalRecover = step === 2;
          punchArmOut.copy(midArmQ).slerp(finalRecover ? idlePunchArmQ : windArmQ, k);
          punchForeOut.copy(midForeQ).slerp(finalRecover ? idlePunchForeQ : windForeQ, k);
        }
        punchHandOut.copy(punchHandTarget).slerp(Q_REST_HAND, r);
        guardArmOut.copy(counterArmQ).slerp(guardArmQ, r);
        guardForeOut.copy(counterForeQ).slerp(guardForeQ, r);
      }

      const yawSign = isLeftStep ? -1 : 1;
      setBone("Spine", spSpineX, spSpineY * yawSign, 0, 1);
      setBone("Spine1", spSpine1X, spSpine1Y * yawSign, 0, 1);
      setBone("Spine2", spSpine2X, spSpine2Y * yawSign, 0, 1);
      setBone("Head", spHeadX, spHeadY * yawSign, 0, 1);
      setBone("RightShoulder", 0, isLeftStep ? 0 : spShY, isLeftStep ? 0 : spShZ, 1);
      setBone("RightArmTwist", 0, 0, 0, 1);
      setBone("RightForeArmTwist", 0, 0, 0, 1);
      setBoneQuat("RightArm", _punchRArmQuat, 1);
      setBoneQuat("RightForeArm", _punchRForeQuat, 1);
      setBoneQuat("RightHand", _punchRHandQuat, 1);
      setBone("LeftShoulder", 0, isLeftStep ? -spShY : 0, isLeftStep ? -spShZ : 0, 1);
      setBone("LeftArmTwist", 0, 0, 0, 1);
      setBone("LeftForeArmTwist", 0, 0, 0, 1);
      setBoneQuat("LeftArm", _punchLArmQuat, 1);
      setBoneQuat("LeftForeArm", _punchLForeQuat, 1);
      setBoneQuat("LeftHand", _punchLHandQuat, 1);
      setBoneQuat("LeftUpLeg", Q_SP_SLIDE_L_UPLEG, 1);
      setBoneQuat("LeftLeg", Q_SP_SLIDE_L_LEG, 1);
      setBoneQuat("RightUpLeg", Q_SP_SLIDE_R_UPLEG, 1);
      setBoneQuat("RightLeg", Q_SP_SLIDE_R_LEG, 1);
    }

    // Unarmed Punch: 3-phase straight punch matching RickTaylorCharacter.tsx (windup -> snap extension -> recovery)
    // Only overrides upper body so Walk legs stay striding at full speed when punching on the move.
    if (unarmedPunching) {
      let pSpineX = 0.01;
      let pSpineY = 0;
      let pSpine1X = 0.01;
      let pSpine1Y = 0;
      let pSpine2X = 0.02;
      let pSpine2Y = 0;
      let pHeadX = -0.03;
      let pHeadY = 0;
      let pShY = 0;
      let pShZ = 0;
      let punchWeight = 1;

      if (p < 0.16) {
        const w = smoothstep(0, 0.16, p);
        pSpineY = THREE.MathUtils.lerp(0, -0.14, w);
        pSpine1Y = THREE.MathUtils.lerp(0, -0.19, w);
        pSpine2Y = THREE.MathUtils.lerp(0, -0.22, w);
        pHeadY = THREE.MathUtils.lerp(0, 0.34, w);
        pShY = THREE.MathUtils.lerp(0, -0.22, w);
        pShZ = THREE.MathUtils.lerp(0, -0.04, w);
        _punchRArmQuat.copy(walking ? _walkRArmQ : Q_IDLE_R_ARM).slerp(Q_PUNCH_WIND_R_ARM, w);
        _punchRForeQuat.copy(walking ? _walkRForeQ : Q_IDLE_R_FORE).slerp(Q_PUNCH_WIND_R_FORE, w);
        _punchRHandQuat.copy(Q_REST_HAND);
        _punchLArmQuat.copy(walking ? _walkLArmQ : Q_IDLE_L_ARM).slerp(Q_GUARD_L_ARM, w);
        _punchLForeQuat.copy(walking ? _walkLForeQ : Q_IDLE_L_FORE).slerp(Q_GUARD_L_FORE, w);
      } else if (p < 0.38) {
        const s = (p - 0.16) / 0.22;
        const snap = 1 - Math.pow(1 - s, 3);
        pSpineY = THREE.MathUtils.lerp(-0.14, 0.16, snap);
        pSpine1X = THREE.MathUtils.lerp(0.01, 0.01, snap);
        pSpine1Y = THREE.MathUtils.lerp(-0.19, 0.22, snap);
        pSpine2X = THREE.MathUtils.lerp(0.02, 0.02, snap);
        pSpine2Y = THREE.MathUtils.lerp(-0.22, 0.25, snap);
        pHeadX = THREE.MathUtils.lerp(-0.03, -0.04, snap);
        pHeadY = THREE.MathUtils.lerp(0.34, -0.42, snap);
        pShY = THREE.MathUtils.lerp(-0.22, 0.38, snap);
        pShZ = THREE.MathUtils.lerp(-0.04, -0.06, snap);
        if (snap < 0.42) {
          const k = snap / 0.42;
          _punchRArmQuat.copy(Q_PUNCH_WIND_R_ARM).slerp(Q_PUNCH_MID_R_ARM, k);
          _punchRForeQuat.copy(Q_PUNCH_WIND_R_FORE).slerp(Q_PUNCH_MID_R_FORE, k);
        } else {
          const k = (snap - 0.42) / 0.58;
          _punchRArmQuat.copy(Q_PUNCH_MID_R_ARM).slerp(Q_PUNCH_EXT_R_ARM, k);
          _punchRForeQuat.copy(Q_PUNCH_MID_R_FORE).slerp(Q_PUNCH_EXT_R_FORE, k);
        }
        _punchRHandQuat.copy(Q_REST_HAND).slerp(Q_PUNCH_EXT_R_HAND, snap);
        const cw = smoothstep(0.2, 0.9, snap);
        _punchLArmQuat.copy(Q_GUARD_L_ARM).slerp(Q_COUNTER_L_ARM, cw);
        _punchLForeQuat.copy(Q_GUARD_L_FORE).slerp(Q_COUNTER_L_FORE, cw);
      } else if (p < 0.62) {
        pSpineY = 0.16;
        pSpine1X = 0.01;
        pSpine1Y = 0.22;
        pSpine2X = 0.02;
        pSpine2Y = 0.25;
        pHeadX = -0.04;
        pHeadY = -0.42;
        pShY = 0.38;
        pShZ = -0.06;
        _punchRArmQuat.copy(Q_PUNCH_EXT_R_ARM);
        _punchRForeQuat.copy(Q_PUNCH_EXT_R_FORE);
        _punchRHandQuat.copy(Q_PUNCH_EXT_R_HAND);
        _punchLArmQuat.copy(Q_COUNTER_L_ARM);
        _punchLForeQuat.copy(Q_COUNTER_L_FORE);
      } else {
        const r = (p - 0.62) / 0.38;
        const rEase = smoothstep(0, 1, r);
        pSpineX = THREE.MathUtils.lerp(0.01, 0.02, rEase);
        pSpineY = THREE.MathUtils.lerp(0.16, 0, rEase);
        pSpine1X = THREE.MathUtils.lerp(0.01, 0.03, rEase);
        pSpine1Y = THREE.MathUtils.lerp(0.22, 0, rEase);
        pSpine2X = THREE.MathUtils.lerp(0.02, 0.04, rEase);
        pSpine2Y = THREE.MathUtils.lerp(0.25, walking ? 0 : -0.08, rEase);
        pHeadX = THREE.MathUtils.lerp(-0.04, -0.04, rEase);
        pHeadY = THREE.MathUtils.lerp(-0.42, walking ? 0 : 0.08, rEase);
        pShY = THREE.MathUtils.lerp(0.38, 0, rEase);
        pShZ = THREE.MathUtils.lerp(-0.06, 0, rEase);
        if (rEase < 0.42) {
          const k = rEase / 0.42;
          _punchRArmQuat.copy(Q_PUNCH_EXT_R_ARM).slerp(Q_PUNCH_MID_R_ARM, k);
          _punchRForeQuat.copy(Q_PUNCH_EXT_R_FORE).slerp(Q_PUNCH_MID_R_FORE, k);
        } else {
          const k = (rEase - 0.42) / 0.58;
          _punchRArmQuat.copy(Q_PUNCH_MID_R_ARM).slerp(walking ? _walkRArmQ : Q_IDLE_R_ARM, k);
          _punchRForeQuat.copy(Q_PUNCH_MID_R_FORE).slerp(walking ? _walkRForeQ : Q_IDLE_R_FORE, k);
        }
        _punchRHandQuat.copy(Q_PUNCH_EXT_R_HAND).slerp(Q_REST_HAND, rEase);
        _punchLArmQuat.copy(Q_COUNTER_L_ARM).slerp(walking ? _walkLArmQ : Q_IDLE_L_ARM, rEase);
        _punchLForeQuat.copy(Q_COUNTER_L_FORE).slerp(walking ? _walkLForeQ : Q_IDLE_L_FORE, rEase);
        if (walking) {
          punchWeight = 1 - smoothstep(0.76, 1.0, p);
        }
      }

      setBone("Spine", pSpineX, pSpineY, 0, punchWeight);
      setBone("Spine1", pSpine1X, pSpine1Y, 0, punchWeight);
      setBone("Spine2", pSpine2X, pSpine2Y, 0, punchWeight);
      setBone("Head", pHeadX, pHeadY, 0, punchWeight);
      setBone("RightShoulder", 0, pShY, pShZ, punchWeight);
      setBone("RightArmTwist", 0, 0, 0, punchWeight);
      setBone("RightForeArmTwist", 0, 0, 0, punchWeight);
      setBoneQuat("RightArm", _punchRArmQuat, punchWeight);
      setBoneQuat("RightForeArm", _punchRForeQuat, punchWeight);
      setBoneQuat("RightHand", _punchRHandQuat, punchWeight);
      setBone("LeftShoulder", 0, 0, 0, punchWeight);
      setBone("LeftArmTwist", 0, 0, 0, punchWeight);
      setBone("LeftForeArmTwist", 0, 0, 0, punchWeight);
      setBoneQuat("LeftArm", _punchLArmQuat, punchWeight);
      setBoneQuat("LeftForeArm", _punchLForeQuat, punchWeight);
    }

    // Grab / Throw / Piledriver (adapted symmetric two-handed kinematics)
    let piledriverCrouch = 0;
    if (motion.grabTime > 0) {
      const grabDur = motion.grabStyle === "piledriver" ? 1.65 : 1.35;
      const gp = THREE.MathUtils.clamp(1 - motion.grabTime / grabDur, 0, 1);
      lockArmTwists(1);
      if (motion.grabStyle === "piledriver") {
        if (gp < 0.28) {
          const reach = smoothstep(0, 0.14, gp);
          setBone("Spine", 0.06 * reach, 0, 0, 1);
          setBone("Spine1", 0.08 * reach, 0, 0, 1);
          setBone("Spine2", 0.10 * reach, 0, 0, 1);
          setBone("Head", -0.12 * reach, 0, 0, 1);
          _poseLArmQ.copy(Q_IDLE_L_ARM).slerp(Q_GRAB_REACH_L_ARM, reach);
          _poseLForeQ.copy(Q_IDLE_L_FORE).slerp(Q_GRAB_REACH_L_FORE, reach);
          _poseRArmQ.copy(Q_IDLE_R_ARM).slerp(Q_GRAB_REACH_R_ARM, reach);
          _poseRForeQ.copy(Q_IDLE_R_FORE).slerp(Q_GRAB_REACH_R_FORE, reach);
          _poseLThighQ.copy(Q_REST_HAND).slerp(Q_GRAB_REACH_L_SHOULDER, reach);
          _poseRThighQ.copy(Q_REST_HAND).slerp(Q_GRAB_REACH_R_SHOULDER, reach);
          setBoneQuat("LeftShoulder", _poseLThighQ, 1);
          setBoneQuat("RightShoulder", _poseRThighQ, 1);
          setBoneQuat("LeftArm", _poseLArmQ, 1);
          setBoneQuat("LeftForeArm", _poseLForeQ, 1);
          setBoneQuat("RightArm", _poseRArmQ, 1);
          setBoneQuat("RightForeArm", _poseRForeQ, 1);
        } else if (gp < 0.62) {
          const lift = smoothstep(0.28, 0.62, gp);
          setBone("Spine", THREE.MathUtils.lerp(0.06, -0.06, lift), 0, 0, 1);
          setBone("Spine1", THREE.MathUtils.lerp(0.08, -0.06, lift), 0, 0, 1);
          setBone("Spine2", THREE.MathUtils.lerp(0.10, -0.08, lift), 0, 0, 1);
          setBone("Head", THREE.MathUtils.lerp(-0.12, -0.10, lift), 0, 0, 1);
          _poseLArmQ.copy(Q_GRAB_REACH_L_ARM).slerp(Q_GRAB_LIFT_L_ARM, lift);
          _poseLForeQ.copy(Q_GRAB_REACH_L_FORE).slerp(Q_GRAB_LIFT_L_FORE, lift);
          _poseRArmQ.copy(Q_GRAB_REACH_R_ARM).slerp(Q_GRAB_LIFT_R_ARM, lift);
          _poseRForeQ.copy(Q_GRAB_REACH_R_FORE).slerp(Q_GRAB_LIFT_R_FORE, lift);
          _poseLThighQ.copy(Q_GRAB_REACH_L_SHOULDER).slerp(Q_REST_HAND, lift);
          _poseRThighQ.copy(Q_GRAB_REACH_R_SHOULDER).slerp(Q_REST_HAND, lift);
          setBoneQuat("LeftShoulder", _poseLThighQ, 1);
          setBoneQuat("RightShoulder", _poseRThighQ, 1);
          setBoneQuat("LeftArm", _poseLArmQ, 1);
          setBoneQuat("LeftForeArm", _poseLForeQ, 1);
          setBoneQuat("RightArm", _poseRArmQ, 1);
          setBoneQuat("RightForeArm", _poseRForeQ, 1);
        } else if (gp < 0.82) {
          const slam = ((gp - 0.62) / 0.2) ** 2;
          piledriverCrouch = slam;
          setBone("Spine", THREE.MathUtils.lerp(-0.06, 0.14, slam), 0, 0, 1);
          setBone("Spine1", THREE.MathUtils.lerp(-0.06, 0.16, slam), 0, 0, 1);
          setBone("Spine2", THREE.MathUtils.lerp(-0.08, 0.18, slam), 0, 0, 1);
          setBone("Head", THREE.MathUtils.lerp(-0.10, -0.25, slam), 0, 0, 1);
          _poseLArmQ.copy(Q_GRAB_LIFT_L_ARM).slerp(Q_PILE_L_ARM, slam);
          _poseLForeQ.copy(Q_GRAB_LIFT_L_FORE).slerp(Q_PILE_L_FORE, slam);
          _poseRArmQ.copy(Q_GRAB_LIFT_R_ARM).slerp(Q_PILE_R_ARM, slam);
          _poseRForeQ.copy(Q_GRAB_LIFT_R_FORE).slerp(Q_PILE_R_FORE, slam);
          _poseLThighQ.copy(Q_IDLE_L_UPLEG).slerp(Q_SQUAT_L_UPLEG, slam);
          _poseLShinQ.copy(Q_IDLE_L_LEG).slerp(Q_SQUAT_L_LEG, slam);
          _poseLFootQ.copy(Q_IDLE_L_FOOT).slerp(Q_SQUAT_L_FOOT, slam);
          _poseRThighQ.copy(Q_IDLE_R_UPLEG).slerp(Q_SQUAT_R_UPLEG, slam);
          _poseRShinQ.copy(Q_IDLE_R_LEG).slerp(Q_SQUAT_R_LEG, slam);
          _poseRFootQ.copy(Q_IDLE_R_FOOT).slerp(Q_SQUAT_R_FOOT, slam);
          setBoneQuat("LeftArm", _poseLArmQ, 1);
          setBoneQuat("LeftForeArm", _poseLForeQ, 1);
          setBoneQuat("RightArm", _poseRArmQ, 1);
          setBoneQuat("RightForeArm", _poseRForeQ, 1);
          setBoneQuat("LeftUpLeg", _poseLThighQ, 1);
          setBoneQuat("LeftLeg", _poseLShinQ, 1);
          setBoneQuat("LeftFoot", _poseLFootQ, 1);
          setBoneQuat("RightUpLeg", _poseRThighQ, 1);
          setBoneQuat("RightLeg", _poseRShinQ, 1);
          setBoneQuat("RightFoot", _poseRFootQ, 1);
        } else {
          const rec = smoothstep(0.82, 1, gp);
          piledriverCrouch = 1 - rec;
          setBone("Spine", THREE.MathUtils.lerp(0.14, 0.02, rec), 0, 0, 1);
          setBone("Spine1", THREE.MathUtils.lerp(0.16, 0.03, rec), 0, 0, 1);
          setBone("Spine2", THREE.MathUtils.lerp(0.18, 0.04, rec), 0, 0, 1);
          setBone("Head", THREE.MathUtils.lerp(-0.25, -0.04, rec), 0, 0, 1);
          _poseLArmQ.copy(Q_PILE_L_ARM).slerp(Q_IDLE_L_ARM, rec);
          _poseLForeQ.copy(Q_PILE_L_FORE).slerp(Q_IDLE_L_FORE, rec);
          _poseRArmQ.copy(Q_PILE_R_ARM).slerp(Q_IDLE_R_ARM, rec);
          _poseRForeQ.copy(Q_PILE_R_FORE).slerp(Q_IDLE_R_FORE, rec);
          _poseLThighQ.copy(Q_SQUAT_L_UPLEG).slerp(Q_IDLE_L_UPLEG, rec);
          _poseLShinQ.copy(Q_SQUAT_L_LEG).slerp(Q_IDLE_L_LEG, rec);
          _poseLFootQ.copy(Q_SQUAT_L_FOOT).slerp(Q_IDLE_L_FOOT, rec);
          _poseRThighQ.copy(Q_SQUAT_R_UPLEG).slerp(Q_IDLE_R_UPLEG, rec);
          _poseRShinQ.copy(Q_SQUAT_R_LEG).slerp(Q_IDLE_R_LEG, rec);
          _poseRFootQ.copy(Q_SQUAT_R_FOOT).slerp(Q_IDLE_R_FOOT, rec);
          setBoneQuat("LeftArm", _poseLArmQ, 1);
          setBoneQuat("LeftForeArm", _poseLForeQ, 1);
          setBoneQuat("RightArm", _poseRArmQ, 1);
          setBoneQuat("RightForeArm", _poseRForeQ, 1);
          setBoneQuat("LeftUpLeg", _poseLThighQ, 1);
          setBoneQuat("LeftLeg", _poseLShinQ, 1);
          setBoneQuat("LeftFoot", _poseLFootQ, 1);
          setBoneQuat("RightUpLeg", _poseRThighQ, 1);
          setBoneQuat("RightLeg", _poseRShinQ, 1);
          setBoneQuat("RightFoot", _poseRFootQ, 1);
        }
      } else {
        if (gp < 0.24) {
          const reach = smoothstep(0, 0.12, gp);
          setBone("Spine", 0.06 * reach, 0, 0, 1);
          setBone("Spine1", 0.08 * reach, 0, 0, 1);
          setBone("Spine2", 0.10 * reach, 0, 0, 1);
          setBone("Head", -0.12 * reach, 0, 0, 1);
          _poseLArmQ.copy(Q_IDLE_L_ARM).slerp(Q_GRAB_REACH_L_ARM, reach);
          _poseLForeQ.copy(Q_IDLE_L_FORE).slerp(Q_GRAB_REACH_L_FORE, reach);
          _poseRArmQ.copy(Q_IDLE_R_ARM).slerp(Q_GRAB_REACH_R_ARM, reach);
          _poseRForeQ.copy(Q_IDLE_R_FORE).slerp(Q_GRAB_REACH_R_FORE, reach);
          _poseLThighQ.copy(Q_REST_HAND).slerp(Q_GRAB_REACH_L_SHOULDER, reach);
          _poseRThighQ.copy(Q_REST_HAND).slerp(Q_GRAB_REACH_R_SHOULDER, reach);
          setBoneQuat("LeftShoulder", _poseLThighQ, 1);
          setBoneQuat("RightShoulder", _poseRThighQ, 1);
        } else if (gp < 0.68) {
          const lift = smoothstep(0.24, 0.68, gp);
          setBone("Spine", THREE.MathUtils.lerp(0.06, -0.06, lift), 0, 0, 1);
          setBone("Spine1", THREE.MathUtils.lerp(0.08, -0.06, lift), 0, 0, 1);
          setBone("Spine2", THREE.MathUtils.lerp(0.10, -0.08, lift), 0, 0, 1);
          setBone("Head", THREE.MathUtils.lerp(-0.12, -0.10, lift), 0, 0, 1);
          _poseLArmQ.copy(Q_GRAB_REACH_L_ARM).slerp(Q_GRAB_LIFT_L_ARM, lift);
          _poseLForeQ.copy(Q_GRAB_REACH_L_FORE).slerp(Q_GRAB_LIFT_L_FORE, lift);
          _poseRArmQ.copy(Q_GRAB_REACH_R_ARM).slerp(Q_GRAB_LIFT_R_ARM, lift);
          _poseRForeQ.copy(Q_GRAB_REACH_R_FORE).slerp(Q_GRAB_LIFT_R_FORE, lift);
          _poseLThighQ.copy(Q_GRAB_REACH_L_SHOULDER).slerp(Q_REST_HAND, lift);
          _poseRThighQ.copy(Q_GRAB_REACH_R_SHOULDER).slerp(Q_REST_HAND, lift);
          setBoneQuat("LeftShoulder", _poseLThighQ, 1);
          setBoneQuat("RightShoulder", _poseRThighQ, 1);
        } else {
          const snap = Math.sin(((gp - 0.68) / 0.32) * Math.PI * 0.5);
          setBone("Spine", THREE.MathUtils.lerp(-0.06, -0.05, snap), -0.08 * snap, 0, 1);
          setBone("Spine1", THREE.MathUtils.lerp(-0.06, -0.05, snap), -0.10 * snap, 0, 1);
          setBone("Spine2", THREE.MathUtils.lerp(-0.08, -0.06, snap), -0.12 * snap, 0, 1);
          setBone("Head", THREE.MathUtils.lerp(-0.10, 0.08, snap), 0.25 * snap, 0, 1);
          _poseLArmQ.copy(Q_GRAB_LIFT_L_ARM).slerp(Q_GRAB_THROW_L_ARM, snap);
          _poseLForeQ.copy(Q_GRAB_LIFT_L_FORE).slerp(Q_GRAB_THROW_L_FORE, snap);
          _poseRArmQ.copy(Q_GRAB_LIFT_R_ARM).slerp(Q_GRAB_THROW_R_ARM, snap);
          _poseRForeQ.copy(Q_GRAB_LIFT_R_FORE).slerp(Q_GRAB_THROW_R_FORE, snap);
        }
        setBoneQuat("LeftArm", _poseLArmQ, 1);
        setBoneQuat("LeftForeArm", _poseLForeQ, 1);
        setBoneQuat("RightArm", _poseRArmQ, 1);
        setBoneQuat("RightForeArm", _poseRForeQ, 1);
      }
    }

    // Object pickup / throw (adapted crouch & overhand throw)
    let objectCrouch = 0;
    const objP = THREE.MathUtils.clamp(motion.actionProgress ?? 0, 0, 1);
    if (motion.specialMove === "pickup") {
      const ease = objP < 0.52 ? smoothstep(0, 0.52, objP) : 1 - smoothstep(0.52, 1, objP);
      objectCrouch = ease;
      setBone("Spine", THREE.MathUtils.lerp(0.02, 0.16, ease), 0, 0, 1);
      setBone("Spine1", THREE.MathUtils.lerp(0.03, 0.18, ease), 0, 0, 1);
      setBone("Spine2", THREE.MathUtils.lerp(0.04, 0.22, ease), 0, 0, 1);
      setBone("Head", THREE.MathUtils.lerp(-0.04, -0.30, ease), 0, 0, 1);
      lockArmTwists(1);
      _poseLArmQ.copy(Q_IDLE_L_ARM).slerp(Q_PICKUP_L_ARM, ease);
      _poseLForeQ.copy(Q_IDLE_L_FORE).slerp(Q_PICKUP_L_FORE, ease);
      _poseRArmQ.copy(Q_IDLE_R_ARM).slerp(Q_PICKUP_R_ARM, ease);
      _poseRForeQ.copy(Q_IDLE_R_FORE).slerp(Q_PICKUP_R_FORE, ease);
      _poseLThighQ.copy(Q_IDLE_L_UPLEG).slerp(Q_SQUAT_L_UPLEG, ease);
      _poseLShinQ.copy(Q_IDLE_L_LEG).slerp(Q_SQUAT_L_LEG, ease);
      _poseLFootQ.copy(Q_IDLE_L_FOOT).slerp(Q_SQUAT_L_FOOT, ease);
      _poseRThighQ.copy(Q_IDLE_R_UPLEG).slerp(Q_SQUAT_R_UPLEG, ease);
      _poseRShinQ.copy(Q_IDLE_R_LEG).slerp(Q_SQUAT_R_LEG, ease);
      _poseRFootQ.copy(Q_IDLE_R_FOOT).slerp(Q_SQUAT_R_FOOT, ease);
      setBoneQuat("LeftArm", _poseLArmQ, 1);
      setBoneQuat("LeftForeArm", _poseLForeQ, 1);
      setBoneQuat("RightArm", _poseRArmQ, 1);
      setBoneQuat("RightForeArm", _poseRForeQ, 1);
      setBoneQuat("LeftUpLeg", _poseLThighQ, 1);
      setBoneQuat("LeftLeg", _poseLShinQ, 1);
      setBoneQuat("LeftFoot", _poseLFootQ, 1);
      setBoneQuat("RightUpLeg", _poseRThighQ, 1);
      setBoneQuat("RightLeg", _poseRShinQ, 1);
      setBoneQuat("RightFoot", _poseRFootQ, 1);
    } else if (motion.specialMove === "throw") {
      lockArmTwists(1);
      if (objP < 0.36) {
        const ease = smoothstep(0, 0.36, objP);
        setBone("Spine", -0.04 * ease, -0.14 * ease, 0, 1);
        setBone("Spine1", -0.06 * ease, -0.18 * ease, 0, 1);
        setBone("Spine2", -0.06 * ease, -0.20 * ease, 0, 1);
        setBone("Head", 0.08 * ease, 0.35 * ease, 0, 1);
        _poseLArmQ.copy(Q_IDLE_L_ARM).slerp(Q_OBJ_WIND_L_ARM, ease);
        _poseLForeQ.copy(Q_IDLE_L_FORE).slerp(Q_OBJ_WIND_L_FORE, ease);
        _poseRArmQ.copy(Q_IDLE_R_ARM).slerp(Q_OBJ_WIND_R_ARM, ease);
        _poseRForeQ.copy(Q_IDLE_R_FORE).slerp(Q_OBJ_WIND_R_FORE, ease);
      } else if (objP < 0.72) {
        const rel = (objP - 0.36) / 0.36;
        const ease = 1 - Math.pow(1 - rel, 3);
        setBone("Spine", THREE.MathUtils.lerp(-0.04, 0.06, ease), THREE.MathUtils.lerp(-0.14, 0.16, ease), 0, 1);
        setBone("Spine1", THREE.MathUtils.lerp(-0.06, 0.06, ease), THREE.MathUtils.lerp(-0.18, 0.22, ease), 0, 1);
        setBone("Spine2", THREE.MathUtils.lerp(-0.06, 0.08, ease), THREE.MathUtils.lerp(-0.20, 0.24, ease), 0, 1);
        setBone("Head", THREE.MathUtils.lerp(0.08, -0.12, ease), THREE.MathUtils.lerp(0.35, -0.45, ease), 0, 1);
        _poseLArmQ.copy(Q_OBJ_WIND_L_ARM).slerp(Q_OBJ_REL_L_ARM, ease);
        _poseLForeQ.copy(Q_OBJ_WIND_L_FORE).slerp(Q_OBJ_REL_L_FORE, ease);
        _poseRArmQ.copy(Q_OBJ_WIND_R_ARM).slerp(Q_OBJ_REL_R_ARM, ease);
        _poseRForeQ.copy(Q_OBJ_WIND_R_FORE).slerp(Q_OBJ_REL_R_FORE, ease);
      } else {
        const ease = smoothstep(0.72, 1, objP);
        setBone("Spine", THREE.MathUtils.lerp(0.06, 0.02, ease), THREE.MathUtils.lerp(0.16, 0, ease), 0, 1);
        setBone("Spine1", THREE.MathUtils.lerp(0.06, 0.03, ease), THREE.MathUtils.lerp(0.22, 0, ease), 0, 1);
        setBone("Spine2", THREE.MathUtils.lerp(0.08, 0.04, ease), THREE.MathUtils.lerp(0.24, -0.08, ease), 0, 1);
        setBone("Head", THREE.MathUtils.lerp(-0.12, -0.04, ease), THREE.MathUtils.lerp(-0.45, 0.08, ease), 0, 1);
        _poseLArmQ.copy(Q_OBJ_REL_L_ARM).slerp(Q_IDLE_L_ARM, ease);
        _poseLForeQ.copy(Q_OBJ_REL_L_FORE).slerp(Q_IDLE_L_FORE, ease);
        _poseRArmQ.copy(Q_OBJ_REL_R_ARM).slerp(Q_IDLE_R_ARM, ease);
        _poseRForeQ.copy(Q_OBJ_REL_R_FORE).slerp(Q_IDLE_R_FORE, ease);
      }
      setBoneQuat("LeftArm", _poseLArmQ, 1);
      setBoneQuat("LeftForeArm", _poseLForeQ, 1);
      setBoneQuat("RightArm", _poseRArmQ, 1);
      setBoneQuat("RightForeArm", _poseRForeQ, 1);
    }

    // Special strikes & stances (all adapted with verified GLB quaternions)
    if (jumpKickActive) {
      const ext = smoothstep(0, 0.14, p);
      setBone("Spine", -0.10 * ext, -0.12 * ext, 0, 1);
      setBone("Spine1", -0.12 * ext, -0.14 * ext, 0, 1);
      setBone("Spine2", -0.14 * ext, -0.16 * ext, 0, 1);
      setBone("Head", 0.18 * ext, 0.34 * ext, 0, 1);
      lockArmTwists(1);
      _poseLArmQ.copy(Q_IDLE_L_ARM).slerp(Q_JK_L_ARM, ext);
      _poseLForeQ.copy(Q_IDLE_L_FORE).slerp(Q_JK_L_FORE, ext);
      _poseRArmQ.copy(Q_IDLE_R_ARM).slerp(Q_JK_R_ARM, ext);
      _poseRForeQ.copy(Q_IDLE_R_FORE).slerp(Q_JK_R_FORE, ext);
      _poseLThighQ.copy(Q_IDLE_L_UPLEG).slerp(Q_JK_L_UPLEG, ext);
      _poseLShinQ.copy(Q_IDLE_L_LEG).slerp(Q_JK_L_LEG, ext);
      _poseLFootQ.copy(Q_IDLE_L_FOOT).slerp(Q_JK_L_FOOT, ext);
      _poseRThighQ.copy(Q_IDLE_R_UPLEG).slerp(Q_JK_R_UPLEG, ext);
      _poseRShinQ.copy(Q_IDLE_R_LEG).slerp(Q_JK_R_LEG, ext);
      setBoneQuat("LeftArm", _poseLArmQ, 1);
      setBoneQuat("LeftForeArm", _poseLForeQ, 1);
      setBoneQuat("RightArm", _poseRArmQ, 1);
      setBoneQuat("RightForeArm", _poseRForeQ, 1);
      setBoneQuat("LeftUpLeg", _poseLThighQ, 1);
      setBoneQuat("LeftLeg", _poseLShinQ, 1);
      setBoneQuat("LeftFoot", _poseLFootQ, 1);
      setBoneQuat("RightUpLeg", _poseRThighQ, 1);
      setBoneQuat("RightLeg", _poseRShinQ, 1);
    } else if (headKickActive) {
      let hkSpineX = 0;
      let hkSpineY = 0;
      let hkSpine1X = 0;
      let hkSpine1Y = 0;
      let hkSpine2X = 0;
      let hkSpine2Y = 0;
      let hkHeadX = 0;
      let hkHeadY = 0;
      lockArmTwists(1);
      if (p < 0.25) {
        const k = smoothstep(0, 0.25, p);
        hkSpineX = -0.03 * k;
        hkSpineY = -0.05 * k;
        hkSpine1X = -0.03 * k;
        hkSpine1Y = -0.08 * k;
        hkSpine2X = -0.04 * k;
        hkSpine2Y = -0.10 * k;
        hkHeadX = 0.05 * k;
        hkHeadY = 0.18 * k;
        _poseLArmQ.copy(Q_IDLE_L_ARM).slerp(Q_HK_CH_L_ARM, k);
        _poseLForeQ.copy(Q_IDLE_L_FORE).slerp(Q_HK_CH_L_FORE, k);
        _poseRArmQ.copy(Q_IDLE_R_ARM).slerp(Q_HK_CH_R_ARM, k);
        _poseRForeQ.copy(Q_IDLE_R_FORE).slerp(Q_HK_CH_R_FORE, k);
        _poseLThighQ.copy(Q_IDLE_L_UPLEG).slerp(Q_HK_CH_L_UPLEG, k);
        _poseLShinQ.copy(Q_IDLE_L_LEG).slerp(Q_HK_CH_L_LEG, k);
        _poseLFootQ.copy(Q_IDLE_L_FOOT);
        _poseRThighQ.copy(Q_IDLE_R_UPLEG).slerp(Q_HK_CH_R_UPLEG, k);
        _poseRShinQ.copy(Q_IDLE_R_LEG).slerp(Q_HK_CH_R_LEG, k);
        _poseRFootQ.copy(Q_IDLE_R_FOOT).slerp(Q_HK_CH_R_FOOT, k);
      } else if (p < 0.65) {
        const snap = Math.sin(((p - 0.25) / 0.4) * Math.PI * 0.5);
        hkSpineX = THREE.MathUtils.lerp(-0.03, -0.08, snap);
        hkSpineY = THREE.MathUtils.lerp(-0.05, -0.12, snap);
        hkSpine1X = THREE.MathUtils.lerp(-0.03, -0.08, snap);
        hkSpine1Y = THREE.MathUtils.lerp(-0.08, -0.15, snap);
        hkSpine2X = THREE.MathUtils.lerp(-0.04, -0.10, snap);
        hkSpine2Y = THREE.MathUtils.lerp(-0.10, -0.18, snap);
        hkHeadX = THREE.MathUtils.lerp(0.05, 0.15, snap);
        hkHeadY = THREE.MathUtils.lerp(0.18, 0.35, snap);
        _poseLArmQ.copy(Q_HK_CH_L_ARM).slerp(Q_HK_SN_L_ARM, snap);
        _poseLForeQ.copy(Q_HK_CH_L_FORE).slerp(Q_HK_SN_L_FORE, snap);
        _poseRArmQ.copy(Q_HK_CH_R_ARM).slerp(Q_HK_SN_R_ARM, snap);
        _poseRForeQ.copy(Q_HK_CH_R_FORE).slerp(Q_HK_SN_R_FORE, snap);
        _poseLThighQ.copy(Q_HK_CH_L_UPLEG).slerp(Q_HK_SN_L_UPLEG, snap);
        _poseLShinQ.copy(Q_HK_CH_L_LEG).slerp(Q_HK_SN_L_LEG, snap);
        _poseLFootQ.copy(Q_IDLE_L_FOOT).slerp(Q_HK_SN_L_FOOT, snap);
        _poseRThighQ.copy(Q_HK_CH_R_UPLEG).slerp(Q_HK_SN_R_UPLEG, snap);
        _poseRShinQ.copy(Q_HK_CH_R_LEG).slerp(Q_HK_SN_R_LEG, snap);
        _poseRFootQ.copy(Q_HK_CH_R_FOOT).slerp(Q_HK_SN_R_FOOT, snap);
      } else {
        const r = smoothstep(0.65, 1.0, p);
        hkSpineX = THREE.MathUtils.lerp(-0.08, 0.02, r);
        hkSpineY = THREE.MathUtils.lerp(-0.12, 0, r);
        hkSpine1X = THREE.MathUtils.lerp(-0.08, 0.03, r);
        hkSpine1Y = THREE.MathUtils.lerp(-0.15, 0, r);
        hkSpine2X = THREE.MathUtils.lerp(-0.10, 0.04, r);
        hkSpine2Y = THREE.MathUtils.lerp(-0.18, -0.08, r);
        hkHeadX = THREE.MathUtils.lerp(0.15, -0.04, r);
        hkHeadY = THREE.MathUtils.lerp(0.35, 0.08, r);
        _poseLArmQ.copy(Q_HK_SN_L_ARM).slerp(Q_IDLE_L_ARM, r);
        _poseLForeQ.copy(Q_HK_SN_L_FORE).slerp(Q_IDLE_L_FORE, r);
        _poseRArmQ.copy(Q_HK_SN_R_ARM).slerp(Q_IDLE_R_ARM, r);
        _poseRForeQ.copy(Q_HK_SN_R_FORE).slerp(Q_IDLE_R_FORE, r);
        _poseLThighQ.copy(Q_HK_SN_L_UPLEG).slerp(Q_IDLE_L_UPLEG, r);
        _poseLShinQ.copy(Q_HK_SN_L_LEG).slerp(Q_IDLE_L_LEG, r);
        _poseLFootQ.copy(Q_HK_SN_L_FOOT).slerp(Q_IDLE_L_FOOT, r);
        _poseRThighQ.copy(Q_HK_SN_R_UPLEG).slerp(Q_IDLE_R_UPLEG, r);
        _poseRShinQ.copy(Q_HK_SN_R_LEG).slerp(Q_IDLE_R_LEG, r);
        _poseRFootQ.copy(Q_HK_SN_R_FOOT).slerp(Q_IDLE_R_FOOT, r);
      }
      setBone("Spine", hkSpineX, hkSpineY, 0, 1);
      setBone("Spine1", hkSpine1X, hkSpine1Y, 0, 1);
      setBone("Spine2", hkSpine2X, hkSpine2Y, 0, 1);
      setBone("Head", hkHeadX, hkHeadY, 0, 1);
      setBoneQuat("LeftArm", _poseLArmQ, 1);
      setBoneQuat("LeftForeArm", _poseLForeQ, 1);
      setBoneQuat("RightArm", _poseRArmQ, 1);
      setBoneQuat("RightForeArm", _poseRForeQ, 1);
      setBoneQuat("LeftUpLeg", _poseLThighQ, 1);
      setBoneQuat("LeftLeg", _poseLShinQ, 1);
      setBoneQuat("LeftFoot", _poseLFootQ, 1);
      setBoneQuat("RightUpLeg", _poseRThighQ, 1);
      setBoneQuat("RightLeg", _poseRShinQ, 1);
      setBoneQuat("RightFoot", _poseRFootQ, 1);
    } else if (escorraoActive) {
      setBone("Spine", 0.10, 0.16, -0.04, 1);
      setBone("Spine1", 0.12, 0.22, -0.06, 1);
      setBone("Spine2", 0.14, 0.26, -0.08, 1);
      setBone("Head", -0.22, -0.48, 0.08, 1);
      lockArmTwists(1);
      setBoneQuat("LeftArm", Q_ESC_L_ARM, 1);
      setBoneQuat("LeftForeArm", Q_ESC_L_FORE, 1);
      setBoneQuat("RightArm", Q_ESC_R_ARM, 1);
      setBoneQuat("RightForeArm", Q_ESC_R_FORE, 1);
      setBoneQuat("LeftUpLeg", Q_ESC_L_UPLEG, 1);
      setBoneQuat("LeftLeg", Q_ESC_L_LEG, 1);
      setBoneQuat("LeftFoot", Q_ESC_L_FOOT, 1);
      setBoneQuat("RightUpLeg", Q_ESC_R_UPLEG, 1);
      setBoneQuat("RightLeg", Q_ESC_R_LEG, 1);
    } else if (sliding > 0.02) {
      setBone("Spine", 0.02 * sliding, 0, 0, 1);
      setBone("Spine1", 0.03 * sliding, 0, 0, 1);
      setBone("Spine2", 0.05 * sliding, 0, 0, 1);
      setBone("Neck", 0.52 * sliding, 0, 0, 1);
      setBone("Head", 0.96 * sliding, 0, 0, 1);
      lockArmTwists(1);
      setBoneQuat("LeftArm", Q_SLIDE_L_ARM, 1);
      setBoneQuat("LeftForeArm", Q_SLIDE_L_FORE, 1);
      setBoneQuat("RightArm", Q_SLIDE_R_ARM, 1);
      setBoneQuat("RightForeArm", Q_SLIDE_R_FORE, 1);
      setBoneQuat("LeftUpLeg", Q_SLIDE_L_UPLEG, 1);
      setBoneQuat("LeftLeg", Q_SLIDE_L_LEG, 1);
      setBoneQuat("LeftFoot", Q_SLIDE_L_FOOT, 1);
      setBoneQuat("RightUpLeg", Q_SLIDE_R_UPLEG, 1);
      setBoneQuat("RightLeg", Q_SLIDE_R_LEG, 1);
      setBoneQuat("RightFoot", Q_SLIDE_R_FOOT, 1);
    } else if (impactActive) {
      setBone("Spine", 0.14 * impactAmt, 0, 0, impactAmt);
      setBone("Spine1", 0.18 * impactAmt, 0, 0, impactAmt);
      setBone("Spine2", 0.22 * impactAmt, 0, 0, impactAmt);
      setBone("Head", -0.28 * impactAmt, 0, 0, impactAmt);
      lockArmTwists(impactAmt);
      setBoneQuat("LeftArm", Q_IMPACT_L_ARM, impactAmt);
      setBoneQuat("LeftForeArm", Q_IMPACT_L_FORE, impactAmt);
      setBoneQuat("RightArm", Q_IMPACT_R_ARM, impactAmt);
      setBoneQuat("RightForeArm", Q_IMPACT_R_FORE, impactAmt);
      setBoneQuat("LeftUpLeg", Q_IMPACT_L_UPLEG, impactAmt);
      setBoneQuat("LeftLeg", Q_IMPACT_L_LEG, impactAmt);
      setBoneQuat("LeftFoot", Q_IMPACT_L_FOOT, impactAmt);
      setBoneQuat("RightUpLeg", Q_IMPACT_R_UPLEG, impactAmt);
      setBoneQuat("RightLeg", Q_IMPACT_R_LEG, impactAmt);
      setBoneQuat("RightFoot", Q_IMPACT_R_FOOT, impactAmt);
    } else if (superJumpAir && superJumpTucked) {
      setBone("Spine", 0.12, 0, 0, 1);
      setBone("Spine1", 0.16, 0, 0, 1);
      setBone("Spine2", 0.22, 0, 0, 1);
      setBone("Head", 0.15, 0, 0, 1);
      lockArmTwists(1);
      setBoneQuat("LeftArm", Q_SJ_TUCK_L_ARM, 1);
      setBoneQuat("LeftForeArm", Q_SJ_TUCK_L_FORE, 1);
      setBoneQuat("RightArm", Q_SJ_TUCK_R_ARM, 1);
      setBoneQuat("RightForeArm", Q_SJ_TUCK_R_FORE, 1);
      setBoneQuat("LeftUpLeg", Q_SJ_TUCK_L_UPLEG, 1);
      setBoneQuat("LeftLeg", Q_SJ_TUCK_L_LEG, 1);
      setBoneQuat("RightUpLeg", Q_SJ_TUCK_R_UPLEG, 1);
      setBoneQuat("RightLeg", Q_SJ_TUCK_R_LEG, 1);
    } else if (superJumpAir) {
      setBone("Spine", -0.06, 0, 0, 1);
      setBone("Spine1", -0.08, 0, 0, 1);
      setBone("Spine2", -0.10, 0, 0, 1);
      setBone("Head", -0.15, 0, 0, 1);
      lockArmTwists(1);
      setBoneQuat("LeftArm", Q_SJ_AIR_L_ARM, 1);
      setBoneQuat("LeftForeArm", Q_SJ_AIR_L_FORE, 1);
      setBoneQuat("RightArm", Q_SJ_AIR_R_ARM, 1);
      setBoneQuat("RightForeArm", Q_SJ_AIR_R_FORE, 1);
      setBoneQuat("LeftUpLeg", Q_SJ_AIR_L_UPLEG, 1);
      setBoneQuat("LeftLeg", Q_SJ_AIR_L_LEG, 1);
      setBoneQuat("RightUpLeg", Q_SJ_AIR_R_UPLEG, 1);
      setBoneQuat("RightLeg", Q_SJ_AIR_R_LEG, 1);
    } else if (crouchAmt > 0.01) {
      const crouchStride = motion.moving ? Math.sin(crouchGaitRef.current) : 0;
      if (motion.attackTime <= 0 && !activeWeapon) {
        setBone("Spine", crouchAmt * 0.10, 0, 0, crouchAmt);
        setBone("Spine1", crouchAmt * 0.14, 0, 0, crouchAmt);
        setBone("Spine2", crouchAmt * 0.18, 0, 0, crouchAmt);
        setBone("Head", -crouchAmt * 0.25, 0, 0, crouchAmt);
        lockArmTwists(crouchAmt);
        setBoneQuat("LeftArm", Q_CROUCH_L_ARM, crouchAmt);
        setBoneQuat("LeftForeArm", Q_CROUCH_L_FORE, crouchAmt);
        setBoneQuat("RightArm", Q_CROUCH_R_ARM, crouchAmt);
        setBoneQuat("RightForeArm", Q_CROUCH_R_FORE, crouchAmt);
      }

      if (crouchStride >= 0) {
        _poseLThighQ.copy(Q_CROUCH_L_UPLEG).slerp(Q_CROUCH_FWD_L_UPLEG, crouchStride);
        _poseLShinQ.copy(Q_CROUCH_L_LEG).slerp(Q_CROUCH_FWD_L_LEG, crouchStride);
        _poseLFootQ.copy(Q_CROUCH_L_FOOT).slerp(Q_CROUCH_FWD_L_FOOT, crouchStride);
        _poseRThighQ.copy(Q_CROUCH_R_UPLEG).slerp(Q_CROUCH_FWD_R_UPLEG, crouchStride);
        _poseRShinQ.copy(Q_CROUCH_R_LEG).slerp(Q_CROUCH_FWD_R_LEG, crouchStride);
        _poseRFootQ.copy(Q_CROUCH_R_FOOT).slerp(Q_CROUCH_FWD_R_FOOT, crouchStride);
      } else {
        const backAmt = -crouchStride;
        _poseLThighQ.copy(Q_CROUCH_L_UPLEG).slerp(Q_CROUCH_BACK_L_UPLEG, backAmt);
        _poseLShinQ.copy(Q_CROUCH_L_LEG).slerp(Q_CROUCH_BACK_L_LEG, backAmt);
        _poseLFootQ.copy(Q_CROUCH_L_FOOT).slerp(Q_CROUCH_BACK_L_FOOT, backAmt);
        _poseRThighQ.copy(Q_CROUCH_R_UPLEG).slerp(Q_CROUCH_BACK_R_UPLEG, backAmt);
        _poseRShinQ.copy(Q_CROUCH_R_LEG).slerp(Q_CROUCH_BACK_R_LEG, backAmt);
        _poseRFootQ.copy(Q_CROUCH_R_FOOT).slerp(Q_CROUCH_BACK_R_FOOT, backAmt);
      }
      setBoneQuat("LeftUpLeg", _poseLThighQ, crouchAmt);
      setBoneQuat("LeftLeg", _poseLShinQ, crouchAmt);
      setBoneQuat("LeftFoot", _poseLFootQ, crouchAmt);
      setBoneQuat("RightUpLeg", _poseRThighQ, crouchAmt);
      setBoneQuat("RightLeg", _poseRShinQ, crouchAmt);
      setBoneQuat("RightFoot", _poseRFootQ, crouchAmt);
    }

    // Smoothly damp and slerp procedural overlays onto the mixed skeleton
    const overlays = poseOverlayRef.current;
    const quatOverlays = boneQuatOverlayRef.current;
    const dampRate =
      superPunchActive
        ? 75
        : unarmedPunching
          ? 85
          : motion.grabTime > 0 ||
              ((activeWeapon === "shotgun" || activeWeapon === "sickle" || activeWeapon === "pipe" || activeWeapon === "machete") &&
                motion.attackTime > 0)
            ? 38
            : jumpKickActive
              ? 38
              : sliding > 0.02
                ? 36
                : headKickActive || impactActive
                  ? 30
                  : superJumpAir
                    ? 7.5
                    : 18;
    const quatStep = 1 - Math.exp(-dampRate * dt);

    for (const boneName of poseBones) {
      const bone = rig.bones[boneName];
      if (!bone) continue;
      const target = desired[boneName];
      const prev = overlays[boneName] ?? [0, 0, 0, 0];
      const tw = target ? target.w : 0;
      const nextW = THREE.MathUtils.damp(prev[3], tw, dampRate, dt);

      let qOverlay = quatOverlays[boneName];
      if (!qOverlay) {
        qOverlay = new THREE.Quaternion().copy(bone.quaternion);
        quatOverlays[boneName] = qOverlay;
      }

      if (target?.q) {
        if (prev[3] <= 0.005) {
          qOverlay.copy(bone.quaternion);
        }
        qOverlay.slerp(target.q, quatStep);
        _tmpEuler.setFromQuaternion(qOverlay, "XYZ");
        overlays[boneName] = [_tmpEuler.x, _tmpEuler.y, _tmpEuler.z, nextW];
      } else if (target) {
        const nextX = THREE.MathUtils.damp(prev[0], target.x ?? 0, dampRate, dt);
        const nextY = THREE.MathUtils.damp(prev[1], target.y ?? 0, dampRate, dt);
        const nextZ = THREE.MathUtils.damp(prev[2], target.z ?? 0, dampRate, dt);
        overlays[boneName] = [nextX, nextY, nextZ, nextW];
        _tmpEuler.set(nextX, nextY, nextZ, "XYZ");
        _tmpQuat.setFromEuler(_tmpEuler);
        qOverlay.copy(_tmpQuat);
      } else {
        const nextX = THREE.MathUtils.damp(prev[0], 0, dampRate, dt);
        const nextY = THREE.MathUtils.damp(prev[1], 0, dampRate, dt);
        const nextZ = THREE.MathUtils.damp(prev[2], 0, dampRate, dt);
        overlays[boneName] = [nextX, nextY, nextZ, nextW];
      }

      if (nextW > 0.005) {
        bone.quaternion.slerp(qOverlay, THREE.MathUtils.clamp(nextW, 0, 1));
      }
    }

    if (muzzleRef.current) {
      muzzleRef.current.visible =
        activeWeapon === "shotgun" && motion.attackTime > 0 && p >= 0.18 && p <= 0.4;
    }
    if (weaponWrapRef.current) {
      weaponWrapRef.current.visible = !superPunchActive;
    }

    // Ground & tilt sync matching RickTaylorCharacter3DHDPlayer hitboxes and grounded foot placement
    root.current.position.y =
      motion.jumpHeight +
      sliding * 0.08 -
      (escorraoActive ? 0.14 : 0) -
      (superPunchActive ? 0.05 : 0) -
      impactAmt * 0.26 -
      piledriverCrouch * 0.26 -
      objectCrouch * 0.26 -
      crouchAmt * 0.28;
    root.current.rotation.x = THREE.MathUtils.damp(
      root.current.rotation.x,
      sliding * 1.48 +
        (escorraoActive ? 0.16 : 0) +
        (superPunchActive ? 0.14 : 0) +
        (headKickActive ? -0.10 : 0) +
        (jumpKickActive ? -0.14 : 0) +
        (superJumpAir && !superJumpTucked ? -0.12 : 0) +
        (superJumpAir && superJumpTucked ? 0.16 : 0),
      superJumpAir ? 7.5 : sliding > 0.02 ? 36 : 18,
      dt
    );
  });

  if (loadFailed || !rig) {
    return <RickTaylorCharacter motion={motion} equippedWeapon={equippedWeapon} />;
  }

  const activeWeapon = equippedWeapon ?? motion.weapon;

  return (
    <group ref={root} dispose={null}>
      {rig && (
        <>
          {/* GLB character faces +Z; rotate PI around Y so forward aligns with -Z game convention */}
          <group rotation={[0, Math.PI, 0]} scale={ULTRA_SCALE}>
            <primitive object={rig.scene} />
          </group>
          {rig.weaponSocketRight &&
            createPortal(
              <>
                <UltraSuperPunchFlame motion={motion} />
                <group ref={weaponWrapRef}>
                  {activeWeapon && (
                    <UltraHeldWeaponMesh id={activeWeapon} muzzleRef={muzzleRef} hasFlashlight={phase === 11} />
                  )}
                </group>
              </>,
              rig.weaponSocketRight
            )}
        </>
      )}
    </group>
  );
}
