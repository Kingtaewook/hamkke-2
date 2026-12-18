// Clay look for the chapel: a shading pass that makes every surface look hand-pressed,
// plus a few clay props (planters, round trees, hanging globe lamps).
// The shading uses world-space noise, so big walls and small chairs get the same fine texture
// without any image files.

const CLAY_NOISE = `
varying vec3 vClayPos;
float clayHash(vec3 p){p=fract(p*0.3183099+.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float clayNoise(vec3 x){vec3 i=floor(x);vec3 f=fract(x);f=f*f*(3.0-2.0*f);
  return mix(mix(mix(clayHash(i+vec3(0,0,0)),clayHash(i+vec3(1,0,0)),f.x),mix(clayHash(i+vec3(0,1,0)),clayHash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(clayHash(i+vec3(0,0,1)),clayHash(i+vec3(1,0,1)),f.x),mix(clayHash(i+vec3(0,1,1)),clayHash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float clayField(vec3 p){return clayNoise(p*3.1)*.65+clayNoise(p*9.7)*.35;}
`;

export function clayShade(THREE, root, {strength = 1} = {}) {
  const seen = new Set();
  root.traverse(object => {
    if (!object.isMesh) return;
    for (const material of [].concat(object.material)) {
      if (!material || seen.has(material) || material.userData.clay) continue;
      seen.add(material);
      // Only lit, untextured surfaces: screens, labels, artwork and glowing lamps stay untouched.
      if (!material.isMeshStandardMaterial || material.map || material.transparent) continue;
      material.userData.clay = true;
      material.metalness = 0;
      material.roughness = Math.max(material.roughness ?? .8, .72);
      const amp = (.22 * strength).toFixed(3), tint = (.07 * strength).toFixed(3);
      material.onBeforeCompile = shader => {
        shader.vertexShader = 'varying vec3 vClayPos;\n' + shader.vertexShader.replace('#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vec4 clayP = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            clayP = instanceMatrix * clayP;
          #endif
          vClayPos = (modelMatrix * clayP).xyz;`);
        shader.fragmentShader = CLAY_NOISE + shader.fragmentShader
          .replace('#include <color_fragment>', `#include <color_fragment>
            float clayN = clayField(vClayPos);
            diffuseColor.rgb *= 1.0 + (clayN - .5) * ${tint} * 2.0;`)
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            {
              float e = .045, c = clayField(vClayPos);
              vec3 g = vec3(clayField(vClayPos + vec3(e,0,0)) - c, clayField(vClayPos + vec3(0,e,0)) - c, clayField(vClayPos + vec3(0,0,e)) - c) / e;
              normal = normalize(normal - (viewMatrix * vec4(g, 0.0)).xyz * ${amp} * .06);
            }`);
      };
      material.customProgramCacheKey = () => 'clay-' + amp;
      material.needsUpdate = true;
    }
  });
}

function soft(THREE, color, roughness = .86) { return new THREE.MeshStandardMaterial({color, roughness, metalness: 0}); }

// Rounded planter box with clay flowers.
function planter(THREE, parent, x, z, length, palette) {
  const group = new THREE.Group(); group.position.set(x, 0, z); parent.add(group);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(.32, length, 6, 16), soft(THREE, '#e9b79f'));
  body.rotation.z = Math.PI / 2; body.position.y = .3; body.scale.z = .9; group.add(body);
  const soil = new THREE.Mesh(new THREE.CapsuleGeometry(.25, length, 4, 12), soft(THREE, '#8a6a55', .95));
  soil.rotation.z = Math.PI / 2; soil.position.y = .46; soil.scale.set(1, .35, .8); group.add(soil);
  const stem = soft(THREE, '#7fb06f'), centre = soft(THREE, '#ffe08a');
  const count = Math.max(3, Math.round(length / .55));
  for (let i = 0; i < count; i++) {
    const fx = -length / 2 + (i + .5) * length / count, h = .55 + (i % 3) * .12;
    const s = new THREE.Mesh(new THREE.CylinderGeometry(.025, .03, h, 6), stem); s.position.set(fx, .45 + h / 2, (i % 2 - .5) * .14); group.add(s);
    const petal = soft(THREE, palette[i % palette.length]);
    for (let p = 0; p < 5; p++) {
      const a = p / 5 * Math.PI * 2;
      const pm = new THREE.Mesh(new THREE.SphereGeometry(.13, 12, 8), petal);
      pm.position.set(fx + Math.cos(a) * .13, .47 + h, s.position.z + Math.sin(a) * .13); pm.scale.y = .55; group.add(pm);
    }
    const c = new THREE.Mesh(new THREE.SphereGeometry(.09, 10, 8), centre); c.position.set(fx, .5 + h, s.position.z); group.add(c);
  }
  group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return group;
}

// Lollipop-shaped clay tree in a round pot.
function tree(THREE, parent, x, z, scale = 1) {
  const group = new THREE.Group(); group.position.set(x, 0, z); group.scale.setScalar(scale); parent.add(group);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(.55, .42, .75, 24), soft(THREE, '#f0c4a8')); pot.position.y = .38; group.add(pot);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.55, .08, 10, 28), soft(THREE, '#f6d3bd')); rim.rotation.x = Math.PI / 2; rim.position.y = .76; group.add(rim);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.09, .13, 1.6, 10), soft(THREE, '#a77a5c')); trunk.position.y = 1.5; group.add(trunk);
  const leaf = [soft(THREE, '#8fc48a'), soft(THREE, '#a9d39b'), soft(THREE, '#7db67d')];
  for (const [lx, ly, lz, r] of [[0, 2.75, 0, .78], [-.45, 2.45, .15, .52], [.48, 2.5, -.1, .55], [.05, 3.2, .1, .5], [.1, 2.4, -.42, .45]]) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), leaf[Math.round(r * 10) % 3]); ball.position.set(lx, ly, lz); group.add(ball);
  }
  group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
}

// Hanging globe lamps: emissive clay balls on cords (no extra lights, so they cost almost nothing).
function lamps(THREE, parent) {
  const cord = new THREE.MeshBasicMaterial({color: '#7c6157'});
  const shade = new THREE.MeshStandardMaterial({color: '#fff3dc', emissive: '#ffd9a0', emissiveIntensity: .9, roughness: .7});
  const cap = soft(THREE, '#e7a98f');
  for (const z of [4, 18, 30]) for (const x of [-7.5, 7.5]) {
    const drop = 3.2 + ((x > 0) ? .6 : 0) + (z % 4) * .2;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, drop, 4), cord); c.position.set(x, 21.9 - drop / 2, z); parent.add(c);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(.55, 24, 16), shade); globe.position.set(x, 21.9 - drop - .45, z); parent.add(globe);
    const top = new THREE.Mesh(new THREE.SphereGeometry(.22, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), cap); top.position.set(x, 21.9 - drop + .05, z); parent.add(top);
  }
}

export function addClayDecor(THREE, scene) {
  const group = new THREE.Group(); group.name = 'clay-decor'; scene.add(group);
  // Planters on the stage lip, leaving the centre and the lectern side free.
  planter(THREE, group, -9.5, -12.95, 5.2, ['#f7a1b5', '#ffc6d3', '#f9d27a']);
  planter(THREE, group, 9.5, -12.95, 5.2, ['#b9a3e3', '#f7a1b5', '#ffd6a5']);
  // Round trees in the four corners of the hall.
  tree(THREE, group, -14.6, -15.6, 1.05); tree(THREE, group, 14.6, -15.6, 1.05);
  tree(THREE, group, -14.4, 45.5, 1.2); tree(THREE, group, 14.4, 45.5, 1.2);
  lamps(THREE, group);
  return group;
}
