import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";

function LabBlock({position,scale,color="#292b2d",metalness=0.15}:{position:[number,number,number];scale:[number,number,number];color?:string;metalness?:number}) {
  return <mesh position={position} scale={scale} castShadow receiveShadow><boxGeometry args={[1,1,1]}/><meshStandardMaterial color={color} roughness={0.82} metalness={metalness}/></mesh>;
}
function ContainmentTank({position,index}:{position:[number,number,number];index:number}) {
  const pulse=useRef<THREE.Mesh>(null);
  useFrame(({clock})=>{if(pulse.current){const v=0.5+0.5*Math.sin(clock.elapsedTime*1.7+index);(pulse.current.material as THREE.MeshStandardMaterial).emissiveIntensity=0.35+v*0.8;}});
  return <group position={position}>
    <mesh position={[0,2.1,0]}><cylinderGeometry args={[0.78,0.84,4.1,18,1,true]}/><meshPhysicalMaterial color="#82b7ad" transparent opacity={0.2} roughness={0.12} metalness={0.3} side={THREE.DoubleSide}/></mesh>
    <mesh position={[0,.08,0]}><cylinderGeometry args={[.92,.92,.24,18]}/><meshStandardMaterial color="#555c5e" metalness={.82}/></mesh>
    <mesh position={[0,4.18,0]}><cylinderGeometry args={[.92,.92,.24,18]}/><meshStandardMaterial color="#555c5e" metalness={.82}/></mesh>
    <mesh ref={pulse} position={[0,2,0]}><sphereGeometry args={[.38,14,12]}/><meshStandardMaterial color={index%2?"#9b4c48":"#76a69a"} emissive={index%2?"#781d22":"#285f54"} emissiveIntensity={.7}/></mesh>
    <pointLight position={[0,2,0]} color={index%2?"#b63c43":"#6dc8b1"} intensity={1.5} distance={5}/>
  </group>;
}
export function AbandonedLaboratory() {
  return <group>
    <color attach="background" args={["#08090b"]}/><fog attach="fog" args={["#08090b",26,94]}/>
    <LabBlock position={[18,-.38,0]} scale={[110,.76,16]} color="#282a2c"/>
    <mesh position={[18,0.018,0]} rotation={[-Math.PI/2,0,0]} receiveShadow><planeGeometry args={[109,15.4]}/><meshStandardMaterial color="#3b4042" roughness={0.96} metalness={0.12}/></mesh>
    {Array.from({length:18},(_,i)=><mesh key={`floor-seam-${i}`} position={[-34+i*6.1,0.027,0]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[0.045,15.2]}/><meshStandardMaterial color="#171a1c" roughness={1}/></mesh>)}
    {[-5.9,5.9].map(z=><mesh key={`floor-edge-${z}`} position={[18,0.03,z]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[109,0.12]}/><meshStandardMaterial color="#a33a36" emissive="#4b1718" emissiveIntensity={0.35}/></mesh>)}
    <LabBlock position={[18,6.2,-7.75]} scale={[110,12.4,.7]} color="#171a1d"/>
    <LabBlock position={[18,6.2,7.75]} scale={[110,12.4,.7]} color="#1a1c1f"/>
    <LabBlock position={[18,9.3,0]} scale={[110,.4,15.2]} color="#111316"/>
    {Array.from({length:14},(_,i)=><group key={i} position={[-30+i*7.5,0,0]}>
      <LabBlock position={[0,0,0]} scale={[.12,.08,15]} color="#5a5b5d"/>
      <LabBlock position={[0,8.55,0]} scale={[.18,.12,14]} color="#62676a" metalness={.8}/>
      <pointLight position={[0,7.7,0]} color={i%2?"#a8d4c9":"#c34b48"} intensity={1.15} distance={10}/>
    </group>)}
    {[-22,-3,16,35,54].map((x,i)=><ContainmentTank key={x} position={[x,0,i%2?4.65:-4.65]} index={i}/>)}
    {[-27,-8,11,30,49,66].map((x,i)=><group key={x} position={[x,0,i%2?-5.9:5.9]}>
      <LabBlock position={[0,1.2,0]} scale={[3.7,.28,1.45]} color="#55585a"/>
      <LabBlock position={[-1.5,.6,0]} scale={[.2,1.2,.2]} color="#393d40" metalness={.65}/>
      <LabBlock position={[1.5,.6,0]} scale={[.2,1.2,.2]} color="#393d40" metalness={.65}/>
      <LabBlock position={[0,1.38,.1]} scale={[2.7,.08,.9]} color="#82746b" metalness={.55}/>
      <LabBlock position={[0,1.5,.1]} scale={[.72,.12,.56]} color="#57242a"/>
      <pointLight position={[0,2.5,0]} color="#c84740" intensity={.85} distance={5}/>
    </group>)}
    {[-18,1,20,39,58].map((x,i)=><group key={x} position={[x,5.7,0]}>
      <LabBlock position={[0,0,0]} scale={[.45,2.7,.45]} color="#454b4e" metalness={.7}/>
      <LabBlock position={[0,-1.35,0]} scale={[1.4,.12,1.4]} color="#77716c" metalness={.65}/>
      <pointLight position={[0,-.2,0]} color={i%2?"#d04b42":"#76c4b0"} intensity={1.5} distance={8}/>
    </group>)}
    {[-30,-10,10,30,50,68].map(x=><group key={x}>
      <LabBlock position={[x,3.1,-7.25]} scale={[.45,6.2,.35]} color="#42474a"/>
      <LabBlock position={[x,3.1,7.25]} scale={[.45,6.2,.35]} color="#42474a"/>
    </group>)}
    <group position={[61,0,0]}>
      <LabBlock position={[0,2.8,0]} scale={[3.8,5.6,5.8]} color="#171719"/>
      <LabBlock position={[0,5.7,0]} scale={[4.2,.3,6.2]} color="#6b6263"/>
      <mesh position={[0,2.8,3]}><planeGeometry args={[2.4,3.8]}/><meshStandardMaterial color="#52171d" emissive="#a51d29" emissiveIntensity={.9}/></mesh>
      <pointLight position={[0,3,3.8]} intensity={4} distance={12} color="#c32d3a"/>
    </group>
    <pointLight position={[-22,5,0]} intensity={3.2} distance={24} color="#5b9e91"/>
    <pointLight position={[20,5,0]} intensity={3.0} distance={26} color="#9e353b"/>
    <pointLight position={[-2,6.8,0]} intensity={2.6} distance={22} color="#8eb9a9"/>
    <pointLight position={[43,6.8,0]} intensity={2.8} distance={22} color="#bd5148"/>
  </group>;
}
export function DoctorWestBoss({animation=0,fallen=false}:{animation?:number;fallen?:boolean}) {
  const bob=Math.sin(animation*2.2)*.04;
  return <group position={[0,bob,0]} rotation={[0,0,fallen?Math.PI/2:0]}>
    <mesh position={[0,1.35,0]} castShadow><capsuleGeometry args={[.62,1.15,8,12]}/><meshStandardMaterial color="#d0c8b7" roughness={.92}/></mesh>
    <mesh position={[0,1.4,.12]}><boxGeometry args={[.82,1.15,.16]}/><meshStandardMaterial color="#5b252a"/></mesh>
    <mesh position={[0,2.45,.04]} castShadow><sphereGeometry args={[.43,16,12]}/><meshStandardMaterial color="#a77d69"/></mesh>
    <mesh position={[0,2.48,.43]}><boxGeometry args={[.58,.22,.12]}/><meshStandardMaterial color="#292729" metalness={.35}/></mesh>
    {[-.13,.13].map(x=><mesh key={x} position={[x,2.53,.51]}><sphereGeometry args={[.055,8,8]}/><meshBasicMaterial color="#d4e9db"/></mesh>)}
    {[-1,1].map(side=><group key={side} position={[side*.72,1.78,0]}>
      <mesh rotation={[0,0,side*.18]} castShadow><capsuleGeometry args={[.2,.85,6,10]}/><meshStandardMaterial color="#c8c0b2"/></mesh>
      <mesh position={[side*.13,-.68,.16]} rotation={[0,0,side*.45]}><cylinderGeometry args={[.07,.1,.55,8]}/><meshStandardMaterial color="#9babb0" metalness={.78}/></mesh>
    </group>)}
    {[-.24,.24].map(x=><mesh key={x} position={[x,.25,0]}><capsuleGeometry args={[.22,.65,6,9]}/><meshStandardMaterial color="#292b30"/></mesh>)}
    <mesh position={[0,3,0]}><cylinderGeometry args={[.12,.18,.34,8]}/><meshStandardMaterial color="#4b5154" metalness={.7}/></mesh>
    <pointLight position={[0,2.5,.8]} intensity={.6} distance={3} color="#b83b36"/>
  </group>;
}
