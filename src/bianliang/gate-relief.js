import {joinery,signs,STONE,brass,METAL} from '../world/landmark-joinery.js';
import {carving} from './stone-chisel.js';
import {cloudDragon} from './gate-dragon.js';
import {flyingPhoenix} from './gate-phoenix.js';

export function flightPanels(ornate){
  const m=joinery(ornate);
  for(const s of signs){
    m.frame(s*36.792,7.225,7.473);
    m.box(0x464238,0,0,-.448,13.91,7.166,1.022,STONE);
    m.box(0x625f53,0,0,.041,13.466,6.751,.183,STONE);
    m.box(0x645e50,0,0,.127,12.966,6.167,.106,STONE);
    for(const k of signs){
      m.box(0x998e7c,0,k*3.126,.116,13.48,.291,.249,STONE);
      m.box(0x928572,k*6.523,0,.137,.326,5.983,.206,STONE);
      m.box(0xa49173,k*6.211,0,.197,.072,5.817,.068,STONE);
      m.box(0xb09d75,0,k*2.857,.197,12.456,.071,.068,STONE);
      if(ornate)for(const j of signs){
        m.box(brass,k*6.032,j*2.748,.218,.432,.054,.061,METAL);
        m.box(brass,k*6.055,j*2.637,.218,.053,.472,.065,METAL);
      }
    }
    m.box(0x544d40,0,3.404,.052,14.048,.269,.695,STONE);
    m.box(0x918771,0,3.628,-.189,14.497,.189,1.499,STONE);
    m.box(0x8d836e,0,-3.381,.078,14.302,.244,.655,STONE);
    // Retain the relief's silhouette from the market and the far banks.
    // The carver reduces the sections and omits the narrowest incisions.
    const draw=s<0?cloudDragon:flyingPhoenix;
    draw(carving(m,0,0,.18,1,-s));
  }
  const result=m.finish();
  result.name='xuande-flying-clouds';
  return result;
}
