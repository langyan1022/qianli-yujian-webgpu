import { Fn, If, abs, vec2, vec3, vec4, uv, dot, max, min, mix, select, smoothstep, textureSize } from 'three/tsl';

// Directional subpixel reconstruction, fused into the existing composite.
// Derive contrast in perceptual space, but mix the actual linear radiance.
// Keep the centre alpha untouched: the veil uses values above one.
export function edgeFilter(source,centre) {
  return Fn(()=>{
    const point=uv(), pixel=vec2(1).div(vec2(textureSize(source)));
    const tap=offset=>source.sample(point.add(offset.mul(pixel))).level(0).rgb;
    const luma=c=>{
      const y=max(dot(c,vec3(.213,.715,.072)),0);
      return y.div(y.add(1)).sqrt();
    };
    const out=centre.rgb.toVar();
    const nw=luma(tap(vec2(-1,-1))), ne=luma(tap(vec2(1,-1)));
    const sw=luma(tap(vec2(-1,1))), se=luma(tap(vec2(1,1)));
    const mid=luma(centre.rgb);
    const lo=min(mid,min(min(nw,ne),min(sw,se)));
    const hi=max(mid,max(max(nw,ne),max(sw,se)));
    const contrast=hi.sub(lo);
    const threshold=max(.038,hi.mul(.092));
    If(contrast.greaterThan(threshold),()=>{
      const axis=vec2(sw.add(se).sub(nw.add(ne)),nw.add(sw).sub(ne.add(se)));
      const bias=max(.008,nw.add(ne).add(sw).add(se).mul(.03125));
      const dir=axis.div(min(abs(axis.x),abs(axis.y)).add(bias)).clamp(-5,5);
      const pair=t=>tap(dir.mul(t)).add(tap(dir.mul(-t))).mul(.5);
      const inner=pair(1/6);
      const outer=inner.add(pair(.5)).mul(.5);
      const test=luma(outer);
      const resolved=select(test.lessThan(lo).or(test.greaterThan(hi)),inner,outer);
      const weight=smoothstep(threshold,threshold.mul(2.15),contrast).mul(.92);
      out.assign(mix(centre.rgb,min(resolved,vec3(12)),weight));
    });
    return vec4(out,centre.a);
  })();
}
