import {Color} from 'three/webgpu';

// sRGB pigment swatches converted to linear albedos by Color, with room for
// lighting. Preserve each peak's *relative* height even on the small islands.
// The three realms use separate skies, atmospheres and water materials.
export const scrollPigments=Object.freeze({
  warm:0xb59866,
  green:0x789765,
  jade:0x539977,
  blue:0x397fa3,
  deep:0x2b5b88,
});

export function ridgePalette(a=.5,b=.5,c=.5) {
  const p=scrollPigments;
  a-=.5;b-=.5;c-=.5;
  return {
    warm:new Color(p.warm).offsetHSL(a*.024,b*.06,c*.052),
    green:new Color(p.green).offsetHSL(b*.029,a*.061,c*.041),
    jade:new Color(p.jade).offsetHSL(c*.021,a*.076,b*.044),
    blue:new Color(p.blue).offsetHSL(a*.021,b*.058,c*.041),
    deep:new Color(p.deep).offsetHSL(c*.017,a*.054,b*.039),
  };
}
