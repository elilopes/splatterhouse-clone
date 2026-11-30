import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import MonsterProceduralCharacter from "./characters/MonsterProceduralCharacter";

function Stone({position,scale,color="#29252a",rotation}:{position:[number,number,number];scale:[number,number,number];color?:string;rotation?:[number,number,number]}) {
  return <mesh position={position} scale={scale} rotation={rotation} castShadow receiveShadow><boxGeometry args={[1,1,1]}/><meshStandardMaterial color={color} roughness={0.94}/></mesh>;
}
function RotatingTrap({position}:{position:[number,number,number]}) {
  const rotor=useRef<THREE.Group>(null);
  useFrame((_,dt)=>{if(rotor.current)rotor.current.rotation.z+=dt*2.6;});
  return <group position={position}>
    <mesh><cylinderGeometry args={[0.58,0.58,0.18,16]}/><meshStandardMaterial color="#41464a" metalness={0.8} roughness={0.3}/></mesh>
    <group ref={rotor}>
      {Array.from({length:8},(_,i)=><mesh key={i} position={[Math.cos(i*Math.PI/4)*0.45,0,Math.sin(i*Math.PI/4)*0.45]} rotation={[0,0,-i*Math.PI/4]}><boxGeometry args={[0.48,0.11,0.16]}/><meshStandardMaterial color="#9b9da0" metalness={0.82} roughness={0.24}/></mesh>)}
    </group>
    <pointLight position={[0,0.5,0]} intensity={0.35} color="#b52c28" distance={2.5}/>
  </group>;
}

function WallTorch({position}:{position:[number,number,number]}) {
  return <group position={position}>
    <mesh position={[0,0.42,0]}><cylinderGeometry args={[0.045,0.07,0.65,8]}/><meshStandardMaterial color="#39251d"/></mesh>
    <mesh position={[0,0.83,0]}><sphereGeometry args={[0.12,10,8]}/><meshBasicMaterial color="#ff8a36"/></mesh>
    <pointLight position={[0,0.9,0]} color="#ff7137" intensity={2.1} distance={6}/>
  </group>;
}

export function MansionBasement() {
  return <group>
    <color attach="background" args={["#080709"]}/>
    <Stone position={[0,-0.35,0]} scale={[13,0.7,42]} color="#29252a"/>
    <Stone position={[0,3.35,-20.7]} scale={[13,7,0.8]} color="#252127"/>
    <Stone position={[-6.3,3.1,0]} scale={[0.7,6.4,42]} color="#211d23"/>
    <Stone position={[6.3,3.1,0]} scale={[0.7,6.4,42]} color="#211d23"/>
    {Array.from({length:7},(_,i)=><group key={i} position={[i%2?-5.25:5.25,0,-16+i*5.1]}>
      <Stone position={[0,1.55,0]} scale={[0.25,3.1,3.9]} color="#423a40"/>
      {[-1.1,-0.55,0,0.55,1.1].map(x=><mesh key={x} position={[x,1.55,0.16]}><cylinderGeometry args={[0.035,0.035,2.8,7]}/><meshStandardMaterial color="#70666b" metalness={0.7} roughness={0.42}/></mesh>)}
      <Stone position={[0,3.05,0]} scale={[2.5,0.18,0.25]} color="#66595f"/>
      <Stone position={[0,0.38,-1.38]} scale={[1.5,0.5,1.0]} color="#51474c"/>
    </group>)}
    {Array.from({length:9},(_,i)=><group key={i} position={[-5.4+i*1.35,5.15,-17+(i%3)*13]}>
      <mesh rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[0.11,0.11,1.25,10]}/><meshStandardMaterial color="#4c5657" metalness={0.72} roughness={0.36}/></mesh>
      <mesh position={[0,-0.5,0]}><cylinderGeometry args={[0.035,0.035,0.8,8]}/><meshStandardMaterial color="#3d4748" metalness={0.6}/></mesh>
    </group>)}
    {[-15,-6,3,12].map(z=><WallTorch key={z} position={[-5.5,2.45,z]}/>)}
    {[-11,-1,9].map(z=><WallTorch key={z} position={[5.5,2.45,z]}/>)}
    <group position={[0,0,-17.5]}>
      <Stone position={[0,1.5,0]} scale={[4.8,3,0.55]} color="#171317"/>
      <Stone position={[0,3.1,0]} scale={[5.1,0.2,0.8]} color="#66575a"/>
      <mesh position={[0,1.5,0.31]}><planeGeometry args={[2.6,1.8]}/><meshStandardMaterial color="#4a2025" emissive="#28080c" emissiveIntensity={0.7}/></mesh>
      <Stone position={[-3.25,0.48,0]} scale={[0.4,0.96,0.65]} color="#594a4d"/>
      <Stone position={[3.25,0.48,0]} scale={[0.4,0.96,0.65]} color="#594a4d"/>
    </group>
    <Stone position={[0,2.25,5.8]} scale={[4.5,0.24,0.55]} color="#55474b"/>
    <Stone position={[-1.35,1.0,5.8]} scale={[0.18,2,0.18]} color="#8b7774"/>
    <Stone position={[1.35,1.0,5.8]} scale={[0.18,2,0.18]} color="#8b7774"/>
    <RotatingTrap position={[-2.5,0.18,2.5]}/>
    <RotatingTrap position={[2.5,0.18,-5.5]}/>
    <Stone position={[0,-0.04,2.5]} scale={[1.25,0.1,2.0]} color="#111013"/>
    <pointLight position={[0,4,-16]} intensity={2.6} color="#a52f3b" distance={13}/>
  </group>;
}

export function UndergroundDungeon() {
  return <group>
    <color attach="background" args={["#08090c"]}/>
    <Stone position={[0,-0.35,0]} scale={[140,0.7,16]} color="#29272a"/>
    <Stone position={[0,6.35,0]} scale={[140,0.65,16]} color="#17171b"/>
    <Stone position={[0,2.7,-7.7]} scale={[140,5.7,0.9]} color="#302b30"/>
    {/* Entrada frontal aberta: a câmera lateral fica no lado +Z e precisa enxergar a masmorra. */}
    {Array.from({length:8},(_,i)=><group key={i} position={[-35+Math.floor(i/2)*17,(0),i%2?-4.8:4.8]}>
      <mesh position={[0,1.65,0]}><cylinderGeometry args={[0.62,0.82,3.3,7]}/><meshStandardMaterial color="#51494d" roughness={1}/></mesh>
      <mesh position={[0,3.35,0]}><cylinderGeometry args={[0.95,0.95,0.28,7]}/><meshStandardMaterial color="#77686b"/></mesh>
    </group>)}
    {Array.from({length:28},(_,i)=><mesh key={i} position={[-39+(i*3.95)%106,5.5-(0.8+(i%5)*0.28)/2,-6+(i*3.17)%12]}><coneGeometry args={[0.22+(i%3)*0.06,0.8+(i%5)*0.28,6]}/><meshStandardMaterial color="#39343a"/></mesh>)}
    {[-30,-5,20,45,65].map(x=><group key={x}><WallTorch position={[x,2,-6.7]}/><WallTorch position={[x,2,6.7]}/></group>)}
    {[-20,10,40].map(x=><group key={x} position={[x,0,0]}>
      <Stone position={[0,0.14,0]} scale={[5.2,0.28,2.2]} color="#494146"/>
      {Array.from({length:7},(_,i)=><mesh key={i} position={[-2+i*0.66,0.52,0]}><coneGeometry args={[0.23,0.7,4]}/><meshStandardMaterial color="#8b7779" metalness={0.25}/></mesh>)}
    </group>)}
    <group position={[65,0,0]}>
      <Stone position={[0,2.2,0]} scale={[6.5,4.4,0.9]} color="#211c22"/>
      <mesh position={[0,2.2,0.52]}><circleGeometry args={[1.5,14]}/><meshStandardMaterial color="#5b1b28" emissive="#3b0710" emissiveIntensity={1.1}/></mesh>
      <mesh position={[0,2.2,0.6]}><torusGeometry args={[1.95,0.14,8,18]}/><meshStandardMaterial color="#92745c" metalness={0.35}/></mesh>
    </group>
  </group>;
}

type TreeLimbProps = { start:[number,number,number]; end:[number,number,number]; radius:number; color:string };
function TreeLimb({start,end,radius,color}:TreeLimbProps) {
  const dx=end[0]-start[0],dy=end[1]-start[1],dz=end[2]-start[2];
  const length=Math.hypot(dx,dy,dz);
  return <mesh position={[(start[0]+end[0])/2,(start[1]+end[1])/2,(start[2]+end[2])/2]} rotation={[Math.atan2(dz,dy),0,-Math.atan2(dx,Math.hypot(dy,dz))]} castShadow receiveShadow>
    <cylinderGeometry args={[radius*0.72,radius,length,7]}/>
    <meshStandardMaterial color={color} roughness={1}/>
  </mesh>;
}

function CemeteryDeadTree({position,variant=0,scale=1}:{position:[number,number,number];variant?:number;scale?:number}) {
  const lean=((variant%5)-2)*0.075;
  const height=(5.3+(variant%4)*0.58)*scale;
  const trunk: [number,number,number][] = [
    [0,0,0],[lean*0.35,height*0.24,0.035],[lean*0.8,height*0.49,-0.035],
    [lean*1.45,height*0.73,0.045],[lean*1.9,height,0]
  ];
  const bark=["#211a18","#29201c","#30231e","#241c1b"][variant%4];
  const barkLight=["#49352a","#514034","#463329","#594333"][variant%4];
  const limbs:{start:[number,number,number];end:[number,number,number];radius:number;color:string}[]=[];
  for(let s=0;s<trunk.length-1;s++) limbs.push({start:trunk[s],end:trunk[s+1],radius:(0.34-s*0.065)*scale,color:bark});
  const branchSpecs=[
    {h:.34,side:-1,len:1.8,up:.92,z:.22},{h:.48,side:1,len:2.05,up:1.12,z:-.18},
    {h:.61,side:-1,len:1.45,up:.84,z:-.24},{h:.72,side:1,len:1.55,up:.78,z:.2},
    {h:.83,side:-1,len:1.05,up:.72,z:.12},{h:.9,side:1,len:1.0,up:.52,z:-.16}
  ];
  branchSpecs.forEach((b,i)=>{
    const base: [number,number,number]=[lean*b.h*1.9,height*b.h,b.z*scale];
    const end: [number,number,number]=[base[0]+b.side*b.len*scale,base[1]+b.up*scale,base[2]+(i%2?-.16:.16)*scale];
    const fork: [number,number,number]=[end[0]+b.side*(.48+(i%3)*.12)*scale,end[1]+(.52+(i%2)*.16)*scale,end[2]+(i%2?.18:-.18)*scale];
    limbs.push({start:base,end,radius:.135*scale,color:bark});
    limbs.push({start:end,end:fork,radius:.078*scale,color:barkLight});
    const brokenEnd: [number,number,number]=[fork[0]+b.side*.22*scale,fork[1]+.3*scale,fork[2]];
    limbs.push({start:fork,end:brokenEnd,radius:.035*scale,color:bark});
    if(i%2===0){
      const twig: [number,number,number]=[end[0]-b.side*.42*scale,end[1]+.38*scale,end[2]+.12*scale];
      limbs.push({start:end,end:twig,radius:.045*scale,color:barkLight});
    }
  });
  return <group position={position} rotation={[0,(variant%7-3)*.12,0]} scale={scale}>
    {limbs.map((limb,i)=><TreeLimb key={i} {...limb}/>)}
    {trunk.slice(0,3).map((point,i)=><mesh key={i} position={[point[0],point[1]+.08,point[2]]} rotation={[0,0,(i%2?-.32:.24)]} castShadow>
      <sphereGeometry args={[(.31-i*.055)*scale,.19*scale,.28*scale,9,7]}/>
      <meshStandardMaterial color={i%2?barkLight:bark} roughness={1}/>
    </mesh>)}
    {[-1,1].map(side=><TreeLimb key={side} start={[0,.22,0]} end={[side*(.72+(variant%3)*.13),.035,side*.18]} radius={.2*scale} color={bark}/>)}
    <TreeLimb start={[0,.18,0]} end={[.12,.025,.78]} radius={.16*scale} color={barkLight}/>
    <TreeLimb start={[0,.16,0]} end={[-.18,.02,-.66]} radius={.15*scale} color={bark}/>
    <mesh position={[lean*1.9,height+.01,0]} rotation={[0,0,.2]}><coneGeometry args={[.075*scale,.42*scale,5]}/><meshStandardMaterial color={barkLight} roughness={1}/></mesh>
  </group>;
}

function CemeteryHangingMonster({position,kind}:{position:[number,number,number];kind:"crawler"|"brute"|"spitter"}) {
  return <group position={position}>
    <mesh position={[0,0.65,0]} castShadow><cylinderGeometry args={[0.035,0.045,1.3,7]}/><meshStandardMaterial color="#30231e" roughness={1}/></mesh>
    <mesh position={[0,0.06,0]} rotation={[Math.PI/2,0,0]}><torusGeometry args={[0.16,0.035,7,12]}/><meshStandardMaterial color="#443128" roughness={1}/></mesh>
    <group position={[0,-0.12,0]} rotation={[0,0,Math.PI]} scale={[0.72,0.72,0.72]}>
      <MonsterProceduralCharacter kind={kind} moving={false} attackPulse={0}/>
    </group>
  </group>;
}

export function HauntedCemetery({destroyedGraves,fallenMonsters}:{destroyedGraves:Set<number>;fallenMonsters:Set<number>}) {
  return <>
    <color attach="background" args={["#090b12"]}/>
    <group rotation={[0.075,0,0]}>
    <Stone position={[0,-0.3,0]} scale={[130,0.6,18]} color="#29272a"/>
    <mesh position={[0,0.02,0]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[130,18]}/><meshStandardMaterial color="#37302d" roughness={1}/></mesh>
    {Array.from({length:27},(_,i)=>{
      const x=-34+i*3.45,z=(i%3-1)*1.0,broken=i%6===0;
      if(destroyedGraves.has(i))return null;
      return <group key={i} position={[x,0,z]} rotation={[0,(i%5-2)*0.07,0]}>
        <mesh position={[0,0.65,0]} rotation={[broken?0.18:0,0,0]} castShadow><boxGeometry args={[0.82,1.3,0.24]}/><meshStandardMaterial color={broken?"#4b4548":"#777174"} roughness={1}/></mesh>
        <mesh position={[0,1.34,0]}><boxGeometry args={[0.98,0.14,0.32]}/><meshStandardMaterial color="#5c5559"/></mesh>
        {broken&&<mesh position={[0.28,0.36,0.2]} rotation={[0.2,0.2,0.5]}><boxGeometry args={[0.4,0.12,0.13]}/><meshStandardMaterial color="#70666a"/></mesh>}
      </group>;
    })}
    {Array.from({length:15},(_,i)=>{
      const x=-39+i*7.35+(i%3-1)*1.15;
      const z=-3.15-(i%4)*0.42;
      const variant=(i*7+3)%11;
      const scale=0.78+(i%4)*0.12;
      return <CemeteryDeadTree key={i} position={[x,0,z]} variant={variant} scale={scale}/>;
    })}
    {[1,4,7,10,13].filter(i=>!fallenMonsters.has(i)).map(i=>{
      const x=-39+i*7.35+(i%3-1)*1.15;
      const z=-3.15-(i%4)*0.42;
      const variant=(i*7+3)%11;
      const scale=0.78+(i%4)*0.12;
      const height=(5.3+(variant%4)*0.58)*scale;
      const kind=i%3===0?"brute":i%2===0?"spitter":"crawler";
      return <CemeteryHangingMonster key={`hanging-${i}`} position={[x,height*0.76-1.3,z]} kind={kind}/>;
    })}
    <group position={[54,0,-0.7]}>
      <mesh position={[0,1.7,0]}><boxGeometry args={[7,3.4,2.8]}/><meshStandardMaterial color="#39333a" roughness={1}/></mesh>
      <mesh position={[0,3.55,0]}><coneGeometry args={[4.2,1.2,4]}/><meshStandardMaterial color="#28222a"/></mesh>
      <mesh position={[0,1.7,1.45]}><planeGeometry args={[2.1,2.5]}/><meshStandardMaterial color="#120f14" emissive="#321017" emissiveIntensity={0.6}/></mesh>
    </group>
    {[-30,-10,10,30,50,65].map(x=><pointLight key={x} position={[x,3.7,-3]} color="#95617f" intensity={0.9} distance={11}/>)}
    </group>
  </>;
}


export function CaveBossArena() {
  return <group>
    <color attach="background" args={["#090609"]}/>
    <fog attach="fog" args={["#090609",18,48]}/>
    <group rotation={[0.075,0,0]}>
    <Stone position={[0,-0.42,0]} scale={[30,0.8,18]} color="#292329"/>
    <Stone position={[0,5.5,-8.6]} scale={[30,11,0.8]} color="#211b23"/>
    <Stone position={[-14.7,4.8,0]} scale={[0.8,9.6,18]} color="#1b171e"/>
    <Stone position={[14.7,4.8,0]} scale={[0.8,9.6,18]} color="#1b171e"/>
    <Stone position={[0,10.4,0]} scale={[30,0.7,18]} color="#17131a"/>
    {Array.from({length:52},(_,i)=>{
      const x=-14.1+(i%13)*2.35;
      const y=0.65+Math.floor(i/13)*2.55+((i*7)%5)*0.24;
      const z=-8.05-((i*11)%4)*0.13;
      const size=0.42+((i*13)%7)*0.12;
      return <mesh key={`wall-rock-${i}`} position={[x,y,z]} rotation={[((i*3)%7)*0.08,((i*5)%9)*0.1,((i*7)%11)*0.07]} scale={[size*1.45,size,size*0.62]} castShadow><dodecahedronGeometry args={[1,1]}/><meshStandardMaterial color={i%3===0?"#51434a":i%3===1?"#392f37":"#62515a"} roughness={0.98}/></mesh>;
    })}
    {Array.from({length:19},(_,i)=><mesh key={`stal-${i}`} position={[-13.5+i*1.5,8.8-(i%4)*0.42,-5.9+(i%3)*0.5]} rotation={[0,0,Math.PI]}><coneGeometry args={[0.38+(i%3)*0.12,1.6+(i%4)*0.5,6]}/><meshStandardMaterial color={i%2?"#3c3039":"#4a3a43"} roughness={1}/></mesh>)}
    {Array.from({length:15},(_,i)=><mesh key={`rock-${i}`} position={[-13.2+i*1.85,0.25+(i%3)*0.12,5.7+(i%2)*0.45]} scale={[0.7+(i%3)*0.25,0.6+(i%4)*0.22,0.65]}><dodecahedronGeometry args={[1,0]}/><meshStandardMaterial color="#302630" roughness={1}/></mesh>)}
    {[-12,-8,-4,0,4,8,12].map((x,i)=><group key={`torch-${i}`} position={[x,3.4,-7.8]}><mesh position={[0,0.45,0]}><cylinderGeometry args={[0.08,0.12,0.8,8]}/><meshStandardMaterial color="#34231d"/></mesh><mesh position={[0,0.98,0]}><icosahedronGeometry args={[0.2,1]}/><meshBasicMaterial color="#ff6a25"/></mesh><pointLight position={[0,1,0]} color={i%2?"#ff4b26":"#e68b42"} intensity={1.8} distance={8}/></group>)}
    {[-10,-5,0,5,10].map((x,i)=><group key={`crystal-${i}`} position={[x,0.1,4.7]}><mesh position={[0,0.75,0]} rotation={[0,0,(i%2?-.16:.16)]}><octahedronGeometry args={[0.65+(i%3)*0.18,0]}/><meshStandardMaterial color="#632b3b" emissive="#2b0b18" emissiveIntensity={0.45} roughness={0.28} metalness={0.25}/></mesh><pointLight position={[0,0.9,0]} color="#9b263f" intensity={0.5} distance={3}/></group>)}
    <mesh position={[0,0.025,0]} rotation={[-Math.PI/2,0,0]}><circleGeometry args={[3.2,48]}/><meshStandardMaterial color="#171016" roughness={0.9}/></mesh>
    <mesh position={[0,0.04,0]} rotation={[-Math.PI/2,0,0]}><ringGeometry args={[3.05,3.18,48]}/><meshBasicMaterial color="#873143"/></mesh>
    <pointLight position={[0,7,0]} color="#a12c43" intensity={2.4} distance={20}/>
    </group>
  </group>;
}

export function CaveSkullBoss({hurt=false}:{hurt?:boolean}) {
  const armor=hurt?"#d13b36":"#861b24";
  const bone="#e6e0d0";
  const dark="#170d12";
  return <group>
    {/* Broad, muscular demon torso: tapered waist, massive chest and abdominal plates */}
    <mesh position={[0,2.05,0]} scale={[0.9,0.92,0.52]} castShadow><capsuleGeometry args={[0.52,0.82,10,20]}/><meshStandardMaterial color={armor} metalness={0.48} roughness={0.27}/></mesh>
    <mesh position={[0,1.53,0.035]} scale={[0.66,0.54,0.48]} castShadow><dodecahedronGeometry args={[1,1]}/><meshStandardMaterial color="#59141d" metalness={0.38} roughness={0.34}/></mesh>
    {[-1,1].map(side=><group key={`pec-${side}`} position={[side*0.39,2.27,0.36]} rotation={[0,0,-side*0.08]}><mesh scale={[0.55,0.39,0.24]} castShadow><sphereGeometry args={[1,20,14]}/><meshStandardMaterial color={armor} metalness={0.42} roughness={0.28}/></mesh><mesh position={[0,-0.45,0.02]} scale={[0.29,0.25,0.22]}><sphereGeometry args={[1,16,12]}/><meshStandardMaterial color="#701820" metalness={0.35}/></mesh></group>)}
    {[-1,1].map(side=><group key={`shoulder-${side}`} position={[side*0.98,2.48,0.02]} rotation={[0,0,-side*0.15]}>
      <mesh scale={[0.62,0.5,0.57]} castShadow><icosahedronGeometry args={[1,2]}/><meshStandardMaterial color="#a5222c" metalness={0.58} roughness={0.24}/></mesh>
      <mesh position={[side*0.12,-0.48,0.02]} rotation={[0,0,side*0.1]}><capsuleGeometry args={[0.27,0.88,8,14]}/><meshStandardMaterial color="#64151d" metalness={0.42} roughness={0.3}/></mesh>
      <mesh position={[side*0.15,-0.96,0.12]} scale={[0.3,0.28,0.29]}><sphereGeometry args={[1,16,12]}/><meshStandardMaterial color="#9c252c" metalness={0.48}/></mesh>
      <mesh position={[side*0.15,-1.17,0.23]}><coneGeometry args={[0.17,0.36,6]}/><meshStandardMaterial color="#d4b7a3" metalness={0.2}/></mesh>
    </group>)}
    {/* Oversized skull dominates the silhouette, with a pronounced brow and jaw */}
    <group position={[0,3.52,0.12]}>
      <mesh scale={[0.86,0.91,0.67]} castShadow><sphereGeometry args={[1,32,24]}/><meshStandardMaterial color={bone} roughness={0.78}/></mesh>
      <mesh position={[0,0.57,0.015]} scale={[0.91,0.24,0.68]} castShadow><sphereGeometry args={[1,24,16]}/><meshStandardMaterial color="#f0eadb" roughness={0.72}/></mesh>
      <mesh position={[0,-0.52,0.18]} scale={[0.62,0.37,0.51]} castShadow><boxGeometry args={[1,1,1]}/><meshStandardMaterial color="#d2cabb" roughness={0.8}/></mesh>
      {[-1,1].map(side=><group key={`socket-${side}`} position={[side*0.34,0.08,0.57]} rotation={[0,0,-side*0.12]}>
        <mesh scale={[0.27,0.31,0.12]}><sphereGeometry args={[1,20,16]}/><meshStandardMaterial color={dark} roughness={0.35}/></mesh>
        <mesh position={[0,0,0.105]} scale={[0.105,0.12,0.055]}><sphereGeometry args={[1,16,12]}/><meshBasicMaterial color="#ff2026"/></mesh>
        <mesh position={[0.02,0.02,0.15]} scale={[0.035,0.095,0.02]}><sphereGeometry args={[1,10,8]}/><meshBasicMaterial color="#fff0d6"/></mesh>
        <mesh position={[0,0.34,0.015]} rotation={[0,0,side*0.12]} scale={[0.35,0.12,0.16]}><sphereGeometry args={[1,16,12]}/><meshStandardMaterial color="#c9c1b4" roughness={0.75}/></mesh>
      </group>)}
      <mesh position={[0,-0.18,0.65]} scale={[0.13,0.19,0.1]}><coneGeometry args={[1,1,5]}/><meshStandardMaterial color="#a49b8e"/></mesh>
      <mesh position={[0,-0.48,0.61]} scale={[0.43,0.16,0.12]}><boxGeometry args={[1,1,1]}/><meshStandardMaterial color="#25151a"/></mesh>
      {Array.from({length:8},(_,i)=><mesh key={`fang-${i}`} position={[-0.34+i*0.097,-0.5,0.72]}><coneGeometry args={[0.045,0.2,5]}/><meshStandardMaterial color="#fff4df" roughness={0.6}/></mesh>)}
      {[-1,1].map(side=><group key={`horn-${side}`} position={[side*0.61,0.73,0.02]} rotation={[0,0,-side*0.48]}>
        <mesh position={[0,0.27,0]}><coneGeometry args={[0.16,0.72,7]}/><meshStandardMaterial color="#b51e2a" metalness={0.45} roughness={0.25}/></mesh>
        <mesh position={[0,-0.04,0.04]}><sphereGeometry args={[0.17,14,10]}/><meshStandardMaterial color="#e52c31" emissive="#8c1018" emissiveIntensity={0.7}/></mesh>
      </group>)}
        <mesh position={[-0.83,-0.26,0.02]} rotation={[0,0,0.5]}><coneGeometry args={[0.12,0.34,6]}/><meshStandardMaterial color="#bcb4a6"/></mesh>
        <mesh position={[0.83,-0.26,0.02]} rotation={[0,0,-0.5]}><coneGeometry args={[0.12,0.34,6]}/><meshStandardMaterial color="#bcb4a6"/></mesh>
    </group>
    {/* Heavy armored thighs, shins and broad clawed feet */}
    {[-1,1].map(side=><group key={`leg-${side}`} position={[side*0.43,0.92,0]}>
      <mesh position={[0,0.02,0]} scale={[0.36,0.62,0.4]} castShadow><capsuleGeometry args={[0.27,0.58,8,14]}/><meshStandardMaterial color="#65151e" metalness={0.38} roughness={0.32}/></mesh>
      <mesh position={[0,-0.48,0.04]} scale={[0.31,0.38,0.35]}><dodecahedronGeometry args={[1,1]}/><meshStandardMaterial color="#a3232b" metalness={0.5}/></mesh>
      <mesh position={[0,-0.83,0.19]} scale={[0.43,0.2,0.62]}><boxGeometry args={[1,1,1]}/><meshStandardMaterial color="#8e1d27" metalness={0.48}/></mesh>
      {[-0.22,0,0.22].map((x,i)=><mesh key={i} position={[x,-0.9,0.62]} rotation={[0.2,0,0]}><coneGeometry args={[0.09,0.26,5]}/><meshStandardMaterial color="#d8c9b4" metalness={0.2}/></mesh>)}
    </group>)}
    {/* Spiked crimson back plates */}
    {[-0.42,-0.14,0.14,0.42].map((x,i)=><mesh key={i} position={[x,2.08,-0.49]} rotation={[0.2,0,(i-1.5)*0.1]}><coneGeometry args={[0.17,0.54,6]}/><meshStandardMaterial color="#d43a35" metalness={0.52}/></mesh>)}
    <pointLight position={[0,3.55,0.9]} color="#ff252b" intensity={1.1} distance={4}/>
  </group>;
}
