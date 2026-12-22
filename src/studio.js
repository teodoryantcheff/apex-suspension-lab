import * as T from 'three'

// The dark room around the motorcycle: softbox reflections, a backdrop with a
// cool glow and a concrete floor. The blueprint of the engineering view uses
// the same meshes. Positions are in mm with the bike at the origin.
const RADIUS = 8200
// The floor shadow is filtered once into a small texture over this area.
const AREA = [2500, 1700]

// A room with large softboxes, prefiltered once for every reflection.
export function studioEnvironment(pmrem) {
  const room = new T.Scene()
  room.background = new T.Color(0.011, 0.012, 0.014)
  const softbox = (x, y, z, w, h, power, color) => {
    const m = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power), side: T.DoubleSide }),
    )
    m.position.set(x, y, z)
    m.lookAt(0, 0.5, 0)
    room.add(m)
  }
  softbox(-0.2, 3.1, 0.55, 3.6, 0.9, 15, 0xfff6ea)
  // Slim strips on both sides draw the long highlights along tank and tubes.
  softbox(0.3, 2.6, -1.25, 3.8, 0.34, 34, 0xdcebff)
  softbox(0.9, 1.35, 4.2, 3.4, 0.5, 6.5, 0xfffaf2)
  softbox(-0.9, 1.35, -4.2, 3.4, 0.5, 6.5, 0xf2f7ff)
  // Cool from behind, warm from the front.
  softbox(-3.2, 1.35, -1.3, 0.5, 2.3, 26, 0xcadfff)
  softbox(3.3, 1.4, -1, 0.5, 2.4, 26, 0xffd9b4)
  softbox(-3.1, 1.2, 2.2, 0.3, 1.8, 12, 0xd7e6ff)
  softbox(3.4, 1.1, 2.4, 0.3, 1.7, 9, 0xffe2c4)
  const floor = new T.Mesh(
    new T.PlaneGeometry(14, 14).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: new T.Color(0.03, 0.029, 0.028) }),
  )
  room.add(floor)
  const env = pmrem.fromScene(room, 0.012, 0.1, 40, { position: new T.Vector3(0, 0.55, 0) }).texture
  room.traverse((o) => {
    o.geometry?.dispose()
    o.material?.dispose()
  })
  return env
}

// Mottled concrete with pores and fine scratches. R is tone, G is gloss.
function concrete(n = 512) {
  const c = document.createElement('canvas')
  c.width = c.height = n
  const ctx = c.getContext('2d', { willReadFrequently: true })
  let seed = 5501
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, n, n)
  // Draw across the edges so that the texture repeats without a seam.
  const wrapped = (x, y, r, draw) => {
    for (const i of [-n, 0, n])
      for (const j of [-n, 0, n])
        if (x + i > -r && x + i < n + r && y + j > -r && y + j < n + r) draw(x + i, y + j)
  }
  for (let i = 0; i < 1100; i++) {
    const r = 5 + rand() ** 3 * 110,
      tone = rand() > 0.5 ? '255,255,255' : '0,0,0',
      strength = 0.02 + rand() * 0.055
    wrapped(rand() * n, rand() * n, r, (x, y) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, `rgba(${tone},${strength})`)
      g.addColorStop(1, `rgba(${tone},0)`)
      ctx.fillStyle = g
      ctx.fillRect(x - r, y - r, r * 2, r * 2)
    })
  }
  for (let i = 0; i < 90; i++) {
    const a = rand() * 6.3,
      l = 20 + rand() * 90
    ctx.strokeStyle = `rgba(255,255,255,${0.02 + rand() * 0.05})`
    ctx.lineWidth = 0.4 + rand() * 0.7
    wrapped(rand() * n, rand() * n, l, (x, y) => {
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 4, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l)
      ctx.stroke()
    })
  }
  const image = ctx.getImageData(0, 0, n, n)
  for (let i = 0; i < image.data.length; i += 4) {
    const pore = rand() > 0.996 ? -34 : 0
    image.data[i + 1] = image.data[i] + (rand() - 0.5) * 26
    image.data[i] += (rand() - 0.5) * 20 + pore
  }
  const t = new T.DataTexture(new Uint8Array(image.data.buffer), n, n)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

const roomShader = `
uniform float blueprint;
// Soft pools of cool light, one behind the bike in every preset view.
float pool(vec3 d,vec3 at,float width){vec3 v=(d-at)*vec3(1.,1.25,1.);return exp(-dot(v,v)/(width*width));}
vec3 backdrop(vec3 d){
  if(blueprint>.5)return mix(vec3(.0028,.0036,.0056),vec3(.0085,.0125,.021),exp(-abs(d.y-.05)*3.2));
  float g=pool(d,vec3(.42,.16,-.9),.54)+.8*pool(d,vec3(-.42,.16,.9),.54)
    +.45*pool(d,vec3(-.96,.16,.25),.42)+.35*pool(d,vec3(.99,.16,.1),.3);
  return vec3(.0022,.0023,.0026)+vec3(.108,.118,.13)*g;
}
float speck(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
// Dark gradients band on 8 bit displays without a little noise.
vec3 undither(vec3 c){return c+(speck(gl_FragCoord.xy)-.5)/255.;}`

export function makeStudio(scene, key, plain = false) {
  const blueprint = { value: 0 }
  const wall = new T.Mesh(
    new T.CylinderGeometry(RADIUS, RADIUS, 16000, 96, 1, true).translate(0, 7990, 0),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { blueprint },
      vertexShader: `varying vec3 at;
      void main(){at=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 at;${roomShader}
      void main(){
        gl_FragColor=vec4(backdrop(normalize(at-vec3(0.,300.,0.))),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb=undither(gl_FragColor.rgb);
      }`,
    }),
  )
  // The room is drawn last, so that the bike hides most of its cost.
  wall.renderOrder = 6
  const target = new T.WebGLRenderTarget(256, 176, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    depthBuffer: false,
  })
  const wheels = [new T.Vector4(720, 0, 0, 310), new T.Vector4(-720, 0, 0, 310)]
  const stone = concrete()
  if (plain) stone.anisotropy = 1
  const uniforms = {
    blueprint,
    stone: { value: stone },
    shadow: { value: target.texture },
    // Contact patch x, lift, z and radius of the front and rear wheel.
    wheels: { value: wheels },
    lean: { value: new T.Vector2(1, 0) },
    paint: { value: new T.Color() },
    offset: { value: 0 },
    streak: { value: 0 },
  }
  const floor = new T.Mesh(
    new T.PlaneGeometry(40000, 40000).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      uniforms,
      defines: plain ? { PLAIN: '' } : {},
      vertexShader: `varying vec3 at;
      void main(){at=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}`,
      fragmentShader: `varying vec3 at;
      uniform sampler2D stone,shadow;uniform vec4 wheels[2];uniform vec2 lean;uniform vec3 paint;
      uniform float offset,streak;${roomShader}
      float lines(vec2 uv){vec2 w=fwidth(uv),l=abs(fract(uv-.5)-.5)/w;
        return (1.-min(1.,min(l.x,l.y)))*(1.-smoothstep(.25,.6,max(w.x,w.y)));}
      float box(vec2 p,vec2 c,vec2 r,float soft){vec2 d=abs(p-c)-r;
        return 1.-smoothstep(-soft,soft,length(max(d,0.))+min(max(d.x,d.y),0.));}
      // Light that reaches the floor. x keeps the contact edges, y is broad.
      float shade(vec2 p){
        vec2 uv=p/vec2(${AREA.map((v) => v * 2 + '.').join()})+.5;
        float near=max(exp(-dot(p-wheels[0].xz,p-wheels[0].xz)/90000.),exp(-dot(p-wheels[1].xz,p-wheels[1].xz)/90000.));
        vec2 s=vec2(texture2D(shadow,uv).r,textureLod(shadow,uv,2.).g);
        return mix(s.y,s.x,near*.8);
      }
      void main(){
        vec2 p=at.xz;
        vec3 color;
        float seen=shade(p);
        if(blueprint>.5){
          vec2 q=p+vec2(offset,0.);
          float fade=1.-smoothstep(1500.,6800.,length(p));
          float grid=max(lines(q/100.)*.16,lines(q/500.)*.5);
          float datum=1.-smoothstep(0.,1.5*fwidth(p.y),abs(p.y));
          color=mix(vec3(.0034,.0046,.0074),vec3(.0085,.0125,.021),smoothstep(2500.,8200.,length(p)));
          color+=vec3(.005,.0075,.0125)*exp(-dot(p,p)/7e6);
          color*=.35+.65*seen;
          color+=vec3(.1,.18,.32)*max(grid,datum*.8)*fade;
        }else{
          vec2 q=(p+vec2(offset,0.))/2300.;
          // Travel blurs the concrete along the road, as a camera would.
          vec2 dx=dFdx(q),dy=dFdy(q);
          dx.x+=streak/2300.;
          vec4 s=textureGrad(stone,q,dx,dy);
          // A second, closer layer adds pores without visible repetition.
          vec4 fine=textureGrad(stone,q.yx*3.7+.31,dx.yx*3.7,dy.yx*3.7);
          float level=1.-.6*smoothstep(1200.,4500.,length(p));
          float tone=.5+(s.r-.5+(fine.r-.5)*.8)*level,gloss=s.g+(fine.g-.5)*.9;
          vec3 view=normalize(at-cameraPosition),r=vec3(view.x,-view.y,view.z);
          // The softboxes above light an oval around the bike.
          float lit=exp(-dot(p*vec2(.00031,.00046),p*vec2(.00031,.00046)));
          float contact=1.;
          for(int i=0;i<2;i++){
            vec2 d=(p-wheels[i].xz)/vec2(230.,120.);
            contact*=1.-.85*exp(-dot(d,d))*exp(-wheels[i].y/70.);
          }
          vec3 stoneColor=vec3(.052,.046,.042)*max(.1,.34+1.15*tone+.9*(tone-.5)*abs(tone-.5)*4.);
          color=stoneColor*(lit*(.05+.95*seen)+.02)*(.25+.75*contact);
          #ifndef PLAIN
          // Polished concrete returns a blurred image of the backdrop, the
          // side lights and the bike. The bike is reduced to a few soft shapes
          // on its own leaning plane, which is all this gloss resolves.
          float facing=clamp(-view.y,0.,1.);
          float fresnel=.035+.6*pow(1.-facing,4.5);
          vec3 far=vec3(p.x,0.,p.y),wallDir;
          float b=dot(p,r.xz),k=dot(r.xz,r.xz);
          float t=(-b+sqrt(max(b*b+k*(${RADIUS * RADIUS}.-dot(p,p)),0.)))/k;
          wallDir=normalize(far+r*t-vec3(0.,300.,0.));
          vec3 image=backdrop(wallDir)*1.5;
          image+=vec3(.52,.58,.66)*pool(r,vec3(-.92,.2,-.34),.3)+vec3(.62,.5,.38)*.7*pool(r,vec3(.93,.2,-.3),.26);
          image+=vec3(.52,.55,.6)*.6*pool(r,vec3(-.92,.2,.36),.24);
          vec3 n=vec3(0.,-lean.y,lean.x);
          float hit=-dot(vec3(p.x,0.,p.y),n)/dot(r,n);
          if(hit>0.){
            vec3 h=vec3(p.x,0.,p.y)+r*hit;
            vec2 m=vec2(h.x,dot(h,vec3(0.,lean.x,lean.y)));
            float soft=16.+m.y*.3;
            float hide=0.;
            for(int i=0;i<2;i++){
              vec2 c=vec2(wheels[i].x,wheels[i].y+wheels[i].w);
              hide=max(hide,1.-smoothstep(-soft,soft,abs(length(m-c)-wheels[i].w*.84)-wheels[i].w*.16));
            }
            float middle=(wheels[0].x+wheels[1].x)*.5,up=(wheels[0].y+wheels[1].y)*.5;
            hide=max(hide,.85*box(m,vec2(middle+20.,up+480.),vec2(250.,230.),soft+60.));
            float tank=box(m,vec2(middle+60.,up+850.),vec2(270.,90.),soft+60.);
            // Gloss this low loses the image with height.
            float kept=exp(-m.y/420.);
            image=mix(image,vec3(.003),min(1.,hide)*kept);
            image=mix(image,paint*.1,tank*.6);
          }
          color+=image*fresnel*clamp(.95+2.6*(gloss-.5),.2,2.)*mix(.45,1.,contact);
          #endif
          color=mix(color,backdrop(normalize(vec3(p.x,-300.,p.y)))*.55,smoothstep(4200.,8200.,length(p)));
        }
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb=undither(gl_FragColor.rgb);
      }`,
    }),
  )
  floor.renderOrder = 5
  scene.add(wall, floor)

  // Spread the shadow map into R, a tight, and G, a wide penumbra. The key is
  // a long softbox, so the penumbra is wider along the bike.
  const blur = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { map: { value: null }, matrix: { value: key.shadow.matrix } },
    vertexShader: `varying vec2 at;void main(){at=position.xy*vec2(${AREA.join('.,')}.);gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `precision highp sampler2DShadow;
    varying vec2 at;uniform sampler2DShadow map;uniform mat4 matrix;
    float lit(vec2 p){vec4 c=matrix*vec4(p.x,0.,p.y,1.);c.z-=.0012;
      if(any(greaterThan(abs(c.xy-.5),vec2(.5))))return 1.;return texture(map,c.xyz);}
    void main(){
      float tight=0.,wide=0.;
      for(int i=0;i<20;i++){
        float a=float(i)*2.39996323,r=sqrt((float(i)+.5)/20.);
        vec2 o=vec2(cos(a),sin(a))*r;
        wide+=lit(at+o*vec2(230.,130.));
        if(i<8)tight+=lit(at+o*1.55*vec2(26.,17.));
      }
      gl_FragColor=vec4(tight/8.,wide/20.,0.,1.);
    }`,
  })
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), blur),
    stage = new T.Scene(),
    lens = new T.Camera()
  quad.frustumCulled = false
  stage.add(quad)
  // Draws the shadow map ahead of the frame, then filters it. Changing targets
  // in the middle of an antialiased frame costs far more than this.
  const away = new T.OrthographicCamera(-1, 1, 1, -1, 1, 2)
  away.position.set(0, -1e6, 0)
  away.updateMatrixWorld()
  return {
    wall,
    floor,
    show(room, ground, drawing) {
      wall.visible = room
      floor.visible = ground
      blueprint.value = +drawing
    },
    castShadows(renderer) {
      renderer.setRenderTarget(target)
      renderer.shadowMap.needsUpdate = true
      renderer.render(scene, away)
      blur.uniforms.map.value = key.shadow.map.depthTexture
      renderer.render(stage, lens)
      renderer.setRenderTarget(null)
    },
    // `patches` are the contact points and `points` the wheel centers.
    place(sim, patches, points, color) {
      const lean = (sim.lean * Math.PI) / 180
      uniforms.lean.value.set(Math.cos(lean), Math.sin(lean))
      ;[points.front, points.rear].forEach((c, i) => {
        const radius = i ? sim.p.rr : sim.p.fr
        wheels[i].set(c.x, Math.max(0, c.y / Math.max(0.3, Math.cos(lean)) - radius), patches[i].z, radius)
      })
      uniforms.offset.value = blueprint.value ? sim.roll % 500 : sim.roll % 2300
      // Travel during a 1/125 s exposure. Outside a run the floor drifts slowly.
      uniforms.streak.value = Math.min(260, Math.abs(sim.speed || 0) * (sim.course ? 8 : 0.4))
      if (color) uniforms.paint.value.copy(color)
    },
  }
}
