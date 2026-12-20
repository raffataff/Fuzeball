'use strict';
// FUZEBALL: GLOBAL CONFIG
// Axes: X = goal to goal, Z = width, Y = up. Field at y = 0, goals at x = ±L/2. Left net red, right net blue.
const CONFIG = {

  /* ---- logo ----------------------------------------------------------- */
  logo:{
   src:'assets/fuzeball_logo.png',     // path to the logo image (FUZEBALL alone, trimmed)
   width:460,                       // max width in px
   glow:'#5090ff',                  // glow colour for the drop-shadow + pulse
   glowSize:28,                     // base glow spread (px)
   pulseSize:44,                    // glow spread at pulse peak (px)
   pulseSpeed:3                     // pulse cycle duration (s)
  },

  /* ---- intro cinematic (boot splash → main menu) ----------------------- */
  intro:{
   on:true,          // master switch
   skip:false,        // allow key/click to skip
   ask:true,         // wait on "Click to start" before the menu: a browser starts audio only from a click or key
   fuseT:2.05,       // spark travel time before detonation (s)
   igniteT:0.35,     // darkness before the spark lights (s)
   slamDelay:0.10,   // detonation → logo slam start (s)
   shineDelay:0.85,  // slam start → specular sweep (s)
   tagDelay:0.55,    // slam start → tagline letters begin (s)
   revealT:4.35,     // time the start prompt shows (or the menu-reveal morph begins, ask off) (s)
   holdMax:40,       // extra wait for slow asset loads (s); a cold first run spends most of it on shader compiles (CONFIG.warm)
   burstN:240,       // detonation ember count
   shake:24,         // detonation screen-shake amplitude (px)
   sparkRate:9,      // sparks sprayed from the fuse head per frame
   emberGrav:520,    // gravity on detonation embers (px/s²)
   fuseGlow:'#ffb347',// fuse trail / spark tint
   ringCol:'255,178,80' // shockwave ring rgb
  },

  /* ---- match / rules -------------------------------------------------- */
  match:{
  countIn:3.6,      // opening countdown length (s)
  recount:1.5,      // countdown length after a goal/out
  goalHold:4.0,     // 'goal' celebration phase before re-count (s)
  goalSlowmo:0.15,  // time-scale during that phase (slow-mo)
  outHold:1.5,      // pause after a ball goes out (s)
  warnT:5          // clock turns red and each second lands as a tick in the last N seconds
 },

  // ---- HUD (js/hud.js) ----
  // layout lives in hud.js; these are the calls that are taste rather than geometry
  hud:{
  scale:1,          // multiplies the automatic UI scale (which follows window height: 900px = 1)
  kickGuide:{near:1.5, line:4.5}, // fade beyond reach and arrow length, in ball radii
  hintHold:9,       // the controls hint stays at full strength this long after kickoff (s)...
  hintDim:.38,      // ...then settles to this opacity. 1 = never dims
  beads:true,       // scoring beads under the team names — the wire a real table keeps score on
  beadMax:12,       // a goal target above this skips the beads (they stop fitting under a name)
  glint:true        // one light sweep across a banner headline as it lands (off under Reduced effects)
 },

// ---- moments (js/moments.js) ----
// saves, woodwork and the goal banner copy; on:false restores the flat HYPE copy
 moments:{
on:true,
   inTraining:false,   // false = a pinch would fight freeze/step in the training sandbox

  // on-target projection: straight-line ballistic to the goal plane, spin not modelled
  target:{
   maxT:1.6,        // ignore a projection further ahead than this (s) — a slow roller isn't a shot
   minVX:12         // ball must be closing on the goal faster than this in x (u/s)
  },

  /* Woodwork. Fires off the EXISTING post/crossbar contacts in goalFrameCollide. */
  wood:{
   minImp:26,       // contact normal speed to count as a ring rather than a nudge (u/s)
   cd:0.6,          // per-ball lockout — a ball rattling post-to-bar is ONE moment, not four (s)
   recall:2.5,      // a goal within this long of the ring reads as "off the post and in" (s)
   pinch:0.45,      // S.timeScale dip (main.js ramps it back at .9/s — no new machinery)
   dur:1.2          // notice dwell (s)
  },

  // keeper saves: GK only, a DEF block fires nothing
  save:{
   minSpeed:24,     // incoming |v.x| to count as a shot worth saving (u/s)
   lineDist:6.0,    // contact within this of the goal line reads as OFF THE LINE
   pinch:0.5,
   linePinch:0.35,  // deeper dip — the rarest and loudest of the two
   dur:1.2,
   cd:1.0           // per-ball lockout: one save per shot, not one per substep contact
  },

  /* Goal classification */
  goal:{
   spFast:90,       // at the line: screamer (u/s)
   spSlow:10,       // at the line: scrappy / trickles in (u/s)
   curlDeg:30,      // spin curl: at least this many degrees of side-spin on the ball (deg)
   longDist:45,     // struck this far from the goal line = from distance (u)
   topY:0.62,       // top-bins: y above this fraction of goalH...
   topZ:0.55,       // ...and |z| beyond this fraction of the goal half-width
   showSpeed:true,  // append the measured pace to the sub chip
   kmh:0.35         // u/s -> km/h, same conversion the win screen already uses
  },

  /* Tuning aid */
  debug:false,


  lines:{
   ownGoal:['INTO HIS OWN NET','OH NO','DISASTER','WHAT HAS HE DONE'],
   woodwork:['OFF THE POST AND IN','IN OFF THE UPRIGHT','VIA THE WOODWORK','THE POST COULD NOT SAVE HIM'],
   curler:['CURLER','BENT IT ROUND','SWERVED IN','WHIPPED IT'],
   snake:['SNAKE SHOT','ROLLED IT OVER','SNAKE BITE','OFF THE ROLLOVER'],
   screamer:['SCREAMER','UNSTOPPABLE','RIPPED IT','ABSOLUTE ROCKET'],
   topBins:['TOP BINS','UPPER 90','ROOF OF THE NET','POSTAGE STAMP'],
   longRange:['FROM DISTANCE','ALL THE WAY','FROM DOWNTOWN','HE SAW HIM OFF HIS LINE'],
   deflected:['DEFLECTED IN','TOOK A TOUCH','WICKED DEFLECTION','OFF THE DEFENDER'],
   scrappy:['SCRAPPY','TRICKLES IN','SCRUFFY BUT IT COUNTS','THEY ALL COUNT'],
   fuze:['FUZED','FUZE SHOT','LIT THE FUZE','DETONATED']
  },
  ogCol:'var(--gold)'   // own-goal banner accent — neither team's colour claims it
 },

 /* ---- match stats */
matchStats:{
 on:true,          // false: sheet falls back to the old three-number panel

 // SHOT = a swing contact that sends the ball goalward; one per swing (the swing latch)
 shotVX:26,        // goalward speed off the boot to count as an attempt (u/s)
 shotWide:3.0,     // max miss of a shot's projection, in goal half-widths from centre (wider is a clearance)
 // ON TARGET reuses the keeper-save projection; a shot too slow to project (MOM.target.maxT) isn't on target

 passT:2.5,        // a teammate rod receiving the ball within this long of another of its rods' swing = one completed pass

 thirds:3,         // territory buckets across the long axis; the bar's key labels two ends and a middle, so keep it 3

 /* Units. m = kmh/3.6 (derived — retune this if the pace conversion is ever retuned). */
 m:0.097222,   // = kmh/3.6
 kmh:0.35,

 barGrow:0.55,     // comparison-bar grow animation (s). 0 = bars appear at full width.
 barStagger:0.045  // ...per row, so the sheet fills top-down instead of all at once (s)
},

 /* ---- frame profiler (js/perf.js · M key) ----------------------------- */
 perf:{
  pub:500,        // ms between panel repaints (shows the worst frame since the last)
  spikeMs:45,     // frames longer than this are always logged (ms)
  spikeMult:2.6,  // ...or this many times the running-typical frame
  spikeMax:14,    // spike lines kept in the ring
  gcDrop:6        // heap drop in one frame counted as a GC (MB, Chrome only)
 },

 /* ---- simulation timing ---------------------------------------------- */
 sim:{
  hz:120,        // fixed physics rate (steps/sec)
  maxSteps:7     // max fixed steps per frame (drops the backlog after a stall)
 },

// ---- seeded sim rng (js/rng.js) ----
// reproducible runs; cosmetic draws stay on Math.random; read at kickoff
 rng:{
  on:true,     // false = every seeded site falls back to Math.random() — the old behaviour exactly
  log:false    // console the seed at kickoff - the number you quote to reproduce a run
 },

 /* ---- table geometry ------------------------------------------------- */
 table:{ L:120, W:68, wallH:10, goalHalf:11, goalH:10.2, goalDepth:9 },

// Sleeve, joint metal, enamel, inlay, light intensity. Mapped sleeves borrow the skin's PBR material.
 goalFinishes:{
  classic:{
   wood:          [0xffefce,0xd79a50,0x551f25,0xffda83,0],
   sundayLeague:  [0xfff6dd,0xb98551,0x194737,0xffcb65,0],
   proLeague:     [0xe3edf4,0x9baebf,0x142039,0x74d8ff,.35],
   premierLeague: [0xfff3d9,0xf1bc5f,0x221c30,0xffdc8c,0],
   strike:        [0xf9f9ef,0x586170,0x24232c,0xff5326,.55],
   alienTech:     [0x3c4960,0x9097ad,0x1d1834,0x65ffdc,1.6]
  },
  arena:{
   standard:         [0xffcc69,0xe8a443,0x2c1937,0xfff1ae,.45],
   federationFinals: [0xbb7b45,0xe8b564,0x103645,0xffdb86,0],
   heliosRunners:    [0xfff0ca,0xf7b95f,0xae2410,0xfff0bc,.55]
  },
  circuit:{
   standard:      [0xe4e8eb,0x9ca6af,0x241f29,0xff4436,1.1],
   obsidianVolt:  [0x243043,0x788c98,0x0b1524,0x21eaff,1.8],
   silverCircuit: [0xc7d7df,0xe3eef9,0x192a3a,0x94e5ff,.45],
   synapticRelic: [0x662578,0xd59350,0x2f1638,0x60faff,1.35],
   solarForge:    [0x332822,0xc5783c,0x241618,0xff6416,1.9]
  }
 },

/* ---- procedural goal nets and cloth contact ------------------------- */
 goalNet:{ bevel:{ r:0.48, segs:4 }, cell:1.6, backInset:0.98,
  arena:{across:16,deep:6,high:7,slack:.2,clearance:1.75,hem:1.1,
   radius:.048,cord:0xfff1d6,binding:0x163245,clips:0xd69a44},
  wedge:{roof:2.7,hem:.13,cell:1.55,radius:.047,cord:0xeee1c5,binding:0x682c3a,
   tables:[ 'classic' ],
   corner:{ r:0.48, fade:2.7, drop:0 },   // keep the bound seam inside the round frame
   give:{ spread:32, poke:34, max:3.2, hz:9, damp:2.6, back:0.8 } } },   // the cloth: dent size (higher = wider), a poke's speed per unit of bulge, the most it gives, ring rate (rad/s), ring decay (1/s), share of the leaving ball's speed it springs back with

/* ---- rod sets (models.js loadRodSet) ----------------------------------- */
// a skin's `rods` picks one, else its table's `rods`, else the stock assets/rods/; a size missing from a set borrows the stock rod
 rodSets:{
  classic:{ folder:'assets/tables/classic/rods/' },   // files:{1:'name.glb'} overrides one size's file name
  wood:{ folder:'assets/rods/wood/' },
  proLeague:{ folder:'assets/rods/pro_league/' },
  strike:{ folder:'assets/rods/strike/' },
  premierChampionship:{ folder:'assets/rods/premier_championship/' },
  alien:{ folder:'assets/rods/alien/' },
  synapticRelic:{ folder:'assets/rods/synaptic_relic/' },
  solarForge:{ folder:'assets/rods/solar_forge/' },
  circuitStandard:{ folder:'assets/rods/circuit_standard/' },
  silverCircuit:{ folder:'assets/rods/silver_circuit/' },
  obsidianVolt:{ folder:'assets/rods/obsidian_volt/' },
  arenaComet:{ folder:'assets/rods/arena_comet/' },
  federationFinals:{ folder:'assets/rods/federation_finals/' },
  heliosRunners:{ folder:'assets/rods/helios_runners/' },

 },

/* ---- table registry --------------------------------------------------- */
 tables:{
  classic:{
   name:'Classic',
   folder:'assets/tables/classic/',
   collision:'flat',                        // flat box walls
   wallH:11,                                // top of the drawn walls (a table without one uses CONFIG.table.wallH); a ball clears them above wallH + ballR
   room:null,                               // no backdrop; uses the shared ground plane
   defTheme:'classic',
   defSkin:'wood', // must match a skins entry
   rods:'wood',                          // CONFIG.rodSets id; a skin's own rods:'<id>' wins
   skins:{
      wood:          {name:'Wood',           glb:'fuzeball_table_classic_wood.glb',          rods:'wood',                  pitch:'pub_classic'},
      sundayLeague:  {name:'Sunday League',  glb:'fuzeball_table_classic_sundayLeague.glb',  rods:'wood',                  pitch:'cork'},
      proLeague:     {name:'Pro League',     glb:'fuzeball_table_classic_proLeague.glb',     rods:'proLeague'},
      premierLeague: {name:'Premier League', glb:'fuzeball_table_classic_championship.glb',  rods:'premierChampionship',   pitch:'premier_championship'},
      strike:        {name:'Strike',         glb:'fuzeball_table_classic_strike.glb',        rods:'strike',                pitch:'strike'},
      alienTech:     {name:'Alien Tech',     glb:'fuzeball_table_classic_alienTech.glb',     rods:'alien',                 pitch:'alien_tech'},                            
      //alienShip: {name:'Alien Ship',  glb:'fuzeball_table_classic.glb', glbFallback:'assets/fuzeball_table.glb'}, 
   },
   // corner pockets where the dead-ball timer runs faster (|x|>xMin and |z|>zMin, all four corners); `mult` overrides zoneMult
   deadzones:[
    {xMin:46, zMin:13.3}   // corner pockets
   ]
  },
  arena:{
   name:'Arena',
   folder:'assets/tables/arena/',
   collision:'bowl',                        // curved bowl (arena.js SDF)
   defTheme:'neon',
   defSkin:'standard',
   skins:{ standard:          {name:'Standard',          glb:'fuzeball_table_arena_standard.glb'},
           federationFinals:  {name:'Federation Finals', glb:'fuzeball_table_arena_federation.glb',   rods:'federationFinals', pitch:'federation_finals'},
           heliosRunners:     {name:'Helios Runners',    glb:'fuzeball_table_arena_helios.glb',       rods:'heliosRunners', pitch:'helios_runners'} },
   rods:'arenaComet',
   bowl:{
   length:120,        // bowl length along x — keep at the table length (see TUNING.md)
   width:68,          // bowl width along z
   cornerR:12,        // plan-view corner radius
   creaseR:4,         // floor↔wall fillet radius (0 = sharp corner, keep ≤5.5)
   postR:4,           // blend radius where the crease/walls meet the goal mouth
   mouthIn:8,         // how far the goal cavity punches in past the goal line
   bigGoalReach:20,   // x-distance in front of the line the big-goal widen fades over
   bounceCut:6,       // normal speed below which wall contact rolls instead of bouncing
   fricNy:0.3,        // contact normal.y above this counts as grounded
   gradEps:0.02,      // central-difference step for the SDF gradient
   seg:{loop:200,profile:10} // mesh resolution: samples around the perimeter / up the profile
   },
   deadzones:[
    {xMin:46, zMin:14.}   // corner pockets
   ]
  },
  circuit:{                                  // flat shape with a solid walled goal end
   name:'Circuit',
   folder:'assets/tables/circuit/',
   collision:'flat',                         // flat-box collision + the endWall bounce
   wallH:15.6,                               // the shell's side wall is this tall in the GLB
   endWall:{
    h:16.2                                   // end-wall height; balls below this bounce back (see TUNING.md)
   },
   room:null,                                // no backdrop; uses the shared ground plane
   defTheme:'neon',                          // metadata only
   defSkin:'silverCircuit',                          // metadata only
   skins:{
    standard:     {name:'Circuit',        glb:'fuzeball_table_circuit_worn.glb', glbFallback:'assets/tables/circuit/fuzeball_table_circuit.glb', pitch:'circuit_standard', rods:'circuitStandard'},
    obsidianVolt: {name:'Obsidian Volt',  glb:'fuzeball_table_circuit_obsidian.glb',      pitch:'obsidian_volt',     rods:'obsidianVolt'},
    silverCircuit:{name:'Silver Circuit', glb:'fuzeball_table_circuit_silver.glb',        pitch:'silver_circuit',    rods:'silverCircuit' },
    synapticRelic:{name:'Synaptic Relic', glb:'fuzeball_table_circuit_synaptic_relic.glb', pitch:'synaptic_relic',   rods:'synapticRelic'},
    solarForge:   {name:'Solar Forge',    glb:'fuzeball_table_circuit_solar_forge.glb',   pitch:'solar_forge',       rods:'solarForge'}
   },
   deadzones:[
    {xMin:46, zMin:14.}   // corner pockets
   ]
  }
 },


 tableAssets:{
  preloadAll:false,   // true = fetch every table skin + every room at boot
  cacheSkins:2,       // max skin GLBs resident, LRU (active always protected)
  cacheRooms:2,       // max room GLBs resident, LRU (active always protected)
  cacheEnvs:10,       // max baked reflection maps held, LRU; rooms x 2 (glb + synthetic), see roomenv-harness
  cacheSkies:2,       // max room skies (6 KTX2 cube faces, ~8MB at 1024²) resident, LRU
  cachePitches:2      // max pitch GLBs resident, LRU. 2 keeps an A/B warm
 },

 /* ---- staged venue swap ------------------ */
 venue:{ on:true, fadeT:0.24, minT:0.45, maxT:9 },

 /* ---- shader warm-up (models.js warmPush) ------------------------------ */
 warm:{
   on:true,          // false = every warm compiles at once where it is asked for (the old behaviour)
   slice:6,          // ms of compiling a slice; with no parallel compile one cold program (~350 ms) runs past it
   gap:8,            // ms between slices, so a frame and the pulsing LOADING get a turn
   slow:40,          // ms; a job this slow is a blocking cold compile (no KHR_parallel_shader_compile), and parks the queue until the cinematic is over
   holdMax:30,       // s the first render and the reveal wait on the queue before going anyway
   link:true,        // waiters also wait for the programs to link (KHR_parallel_shader_compile); false = only for the queue to empty
   poll:16,          // ms between link checks
   prime:true        // one full render before the waiters go: shadow depth and sky programs exist only once something renders
 },

 /* ---- core physics --------------------------------------------------- */
physics:{
   ballR:1.6, rodH:7.50, playerH:-6.90, arm:6.90, grav:450,   // arm, prad and the foot box are fitted to the figurines at their playerModel scales (~0.876)
   prad:0.95,                      // leg capsule radius: the figurines' legs are about 1.3 thick front to back (a tapered foot box ends it at the box's top, footLegT)
   head:{ len:2.0, r:1 },        // head capsule: pivot to len up the body, radius r (tops of the heads 2.3-3.9 above the rod, ~1.1 round); null = no head
   footT:1.0,                      // arm-fraction from pivot to foot centre (1 = at the foot)
   footBox:{x:1.75,y:1.38,z:1.25},   // foot box half-extents: x along leg, y perpendicular, z along rod
   footTaper:{on:true, topToe:0.1, topHeel:0.1, toe:0.6, heel:0.56},   // the box's toe-heel faces lean in toward the sole (trapezium section): insets from footBox.y at the top and at the sole; on:false = the plain box
   footRound:{on:true, sag:0.3},   // the toe face is an arc along the rod, `sag` back at the foot's ±z corners: higher = a ball off the foot's centre leaves at a wider angle; kick contact only (the pin and AI reach read the flat box); on:false = the flat face
   footBoxOff:{x:-1.17,y:0.4},    // foot box centre offset from foot-base, rod-local: the box runs 3.98..7.48 down the leg, its sole 0.02 over the pitch (the drawn soles sit -0.03..0.13)
   footBoxReach:1.0,                // multiplier on BALL_R for foot contact distance (lower = tighter)
   footJitter:0,                // random velocity nudge after a foot hit (stops perfect oscillations)
   subMin:3, subMax:16, subTravel:0.1,  // adaptive substep bounds and target travel per step (PHYS_Q overrides by cfg.physQuality)
   floorRest:0.32,                        // vertical restitution off the floor
   floorRestCut:1.5,                        // below this upward speed the bounce dies to 0
   floorHitSnd:25,                        // |v.y| above this plays a floor tap

   wallHitSnd:16,                         // |v| into a side/end wall above this plays a tap
   railPush:24,                           // max positional correction speed for a foot fighting the side wall (u/s)
   wallEscape:true,
   rimW:3,                                // drawn wall thickness: a ball that clears a wall comes down on its rounded top and rolls off
   ballHitSnd:12,                         // ball-vs-ball closing speed above this plays a knock
   contactHold:0.05,                      // s a surface must be clear before it can fire another impact
   contactEps:0.05,                       // gap below which the roll probe counts a ball as touching
   floorFric:0.35, airFric:0.06,           // per-substep friction coefficients, applied as exp(-k*h)
   wallRest:0.52,                         // side + end wall restitution
   postRad:0.6, postRest:0.62,            // goal post/crossbar collision radius + restitution
   ballRest:0.9,                          // ball-vs-ball restitution
   behindDamp:0.1, behindZ:1.5,           // in-net damping and z-clamp (× goalHalf)
   bigGoalMult:1.4,                      // goal-mouth widen factor while big goal is active
   bigGoalBack:1,                      // fraction of that widen applied to the net's back edge
   redropY:32,                            // y a ball is re-dropped to if physics goes non-finite
   spinTurn:0.34, spinMax:0.3, spinDecay:.74, spinCut:0.02, // Magnus curve: turn rate, clamp, decay, cutoff
},

   /* ---- rod kick + motion ---------------------------------------------- */
kick:{
   raiseA:-1.3, raiseLerp:15, dropLerp:15, // lift-men angle + settle rates
   padAngleLerp:40,                // right-stick angle smoothing (0 = direct 1:1, no easing)
   userSpeed:90,                  // slide speed of the player-driven rod (u/s)
   aiOwnMult:1.,                // slide-speed multiplier for AI rods on the user's team
   boostHitMult:2.50, freezeMult:0.1, // power-up multipliers: boost (hit impulse, strikes only), freeze (speed)
   boostSwingW:8,                 // boost powers a pad-stick swing only while it turns the leg forward faster than this (rad/s); kicks and player shots always
   // the swings themselves, and their restitution, are CONFIG.swings
   rest:0.1,                      // bounce off the foot with no swing on; higher = a livelier touch
   stickA:0.85,                   // leg angle of a fully pushed right stick
   grip:0.3,                     // fraction of the foot's velocity lerped into the ball on contact
   slidePush:0.65,
   sideRest:0.05,                 // bounce off a man's side face (a ball rolling along the rod); a front touch stays at `rest`
   sideDot:0.7,                   // a contact is a side face when its normal is at least this far along the rod (z)
   wallPinch:{on:true,            // a ball against a side wall stops a foot sliding into it (physics.js wallPinch); on a flat-walled table only (the bowl's crease lifts it)
      tol:0.05,         // the ball counts as on the wall within this of it (u)
      k:0.3,            // pop speed along x per u/s of slide the ball took off the foot
      up:0.25,          // share of the pop that hops it off the pitch
      max:18,           // pop speed ceiling (u/s)
      minV:4},          // a slide slower than this only stops (u/s)
   rearDot:0.3,                   // a contact is the back of a man when its normal points at least this far backward (dir-relative x)
   rearCarry:0,                   // share of the rod's slide the back of an unposed man hands a ball: 0 = it is left behind, 1 = dragged along as before
   capRest:0.6,                   // bounce off the leg (the shin above the foot box); the foot keeps `rest`
   capGrip:0.2,                   // fraction of the leg's velocity lerped into the ball on a leg touch (the foot keeps `grip`)
   capDeadPosed:false,            // true = a rod posed to receive or pin (pinPose / pinOn) keeps a dead, gripping leg, as before; false = only the foot box is dead
// SPEED CEILING: what a contact may leave the ball at, as a fraction of its type's maxV (see capSpeed)
// base + strength + what the strike earned; raise `base` if play feels slow; on:false restores the hard clip
  cap:{
      on:true,
      knee:0.82,     // speed under this fraction of the ceiling is passed through UNCHANGED
      base:0.62,     // ceiling at base str
      str:0.16,      // ...raised this far at str 10
      strLow:0.30,   // ...lowered this far at str 0: higher = weak rods shoot softer
      sweet:0.20,    // a clean centre strike earns this much more ceiling
      shot:0.75,     // an armed swing adds this x its power trim (r.shotPow-1): a pass lowers the ceiling, a shot raises it
      boost:0.18,    // POWER HITS. Without this its 2.5x impulse is invisible again
      keep:true,     // true = a re-hit by a boot faster than the ball keeps the heading the strike gave it (speed and lift as before); false = every re-hit re-aims it (an off-centre kick comes off straight)
      held:0.9,      // with keep: a clipped contact whose ball arrived at this share of the speed it leaves at or more is a re-hit, and aims nothing (no aim or wall assist)
      min:0.2,      // a contact can never be capped below this...
      max:1.1       // ...nor above it. OVER 1 ON PURPOSE
   },
   // Bonus power for a clean strike in the centre of the foot, scaled by the acc stat.
   sweetSpot:{
      on:true,
      zFrac:0.65,          // sweet z half-width as a fraction of footBox.z
      xMin:1.8, xMax:3., // dir-relative x band ahead of the rod the ball must strike within
      strBase:0.3,       // hit-impulse bonus at base acc
      strAcc:0.40,        // extra hit-impulse bonus at max acc
      shake:0.9           // screen-shake kick on a sweet strike
   },
   spinGain:0.001, spinClamp:1,    // side-spin from sliding into the ball
   tcSpinGain:0.35,                // Total Control pad: side-spin per unit of right-stick swerve
   sndFrom:18, hardHit:80, shakeDiv:400, // kick sound threshold / hard-hit sparks / shake scale
   splitVel:82, splitMax:3, splitAng:0.45, splitSep:3.2 // split-ball: speed, max balls, spread, z sep
 },

 /* ---- swings: the shape and hit of every swing ------------------------- */
 // ai decides when to swing and shots which input does it; each block below is complete, nothing is laid over another
 // v / slideK / slideDrift / rollK / meet / slideT: what the AI plans the swing with (measured: re-measure when the swing changes); spray and passAssist are shared by every swing
 swings:{
  // kick: the pass, player and AI, off any ball that is not on a pin
  pass:{
   windup:0,          // pull-back time (s); 0 = none
   windupA:0,         // pull-back angle; read only with a wind-up
   strike:0.03,      // sweep end time (s): ~8.3 rad/s, a controlled push
   strikeA:0.75,      // sweep end angle
   hold:0.26,         // the angle is held until (s)
   drop:0.40,         // the leg is back at rest by (s)
   powFrom:0.001,     // power window opens (s)
   powTo:0.07,        // power window closes (s)
   restPower:0.9,    // bounce inside the window: higher = a harder hit
   rest:0,          // bounce outside it
   pow:0.9,          // impulse trim of the first contact, and its speed ceiling: lower = a softer pass
   ctl:0.5,          // control: scales the aim assist, and 1-ctl is the spray
   exert:1,           // stamina charged, in swings (stats.kickFat)
   v:45,              // the AI's assumed flight speed (u/s): how long a receiver holds its pose (catch.recv)
   meet:0.07,         // s from the swing's start to the boot meeting the ball: the AI's run-up sizes its back-off on it (catch.steer.free)
   slideT:0.22        // the AI's run-up keeps its slide this long from the swing's start (s), and budgets the rod's room for it
  },
  // power + kick: the shot, player and AI
  shoot:{
   windup:0,          // pull-back time (s); 0 = none
   windupA:0,         // pull-back angle; read only with a wind-up
   strike:0.03,      // sweep end time (s): ~28.9 rad/s, a snapped strike
   strikeA:1.1,      // sweep end angle
   hold:0.24,         // the angle is held until (s)
   drop:0.31,         // the leg is back at rest by (s)
   powFrom:0,     // power window opens (s)
   powTo:0.08,        // power window closes (s)
   restPower:1.0,    // bounce inside the window: higher = a harder hit
   rest:0,          // bounce outside it
   pow:1.3,           // impulse trim of the first contact, and its speed ceiling; past ~1.35 the AI keeper's foot catches more
   ctl:0.15,          // control: scales the aim assist, and 1-ctl is the spray (swings.spray)
   exert:1.5,         // stamina charged, in swings (stats.kickFat)
   v:105,             // the AI's assumed exit speed (u/s): where it reads the opposing rows for a plain shot and a loose ball's lanes
   open:1.5,          // the AI shoots at once on a lane clearing the blockers by this (kickShotPlan's clr: ATT the goal, others past the row ahead); under it the shot waits (ai.kickWorth)
   // the AI's aim: it slides so the boot's corner sends the ball at a spot in the mouth (accuracy = DIFFS.aim x the acc stat)
   aim:{
    gain:20,          // converts the lateral wanted into a z aim-offset
    max:0.7,          // clamp on that offset (u)
    spread:1.3,       // low-accuracy miss across the mouth: wider = a rookie sprays more
    minAcc:0.25,      // accuracy under which it aims at the middle, not the widest open lane (ai.gapAim)
    sprayMix:0.2      // share of the miss still added onto an open-lane target
   }
  },
  // kick from a pin: THE pin pass, player and AI
  pinPass:{
   windup:0,          // keep 0: a pull-back swings the boot through the pinned ball
   windupA:-0.35,     // pull-back angle; read only with a wind-up
   strike:0.07,       // sweep end time (s), so the pass speed: lower = quicker (0.07 is ~1.4x the speed of 0.1) and less angle off a slide; the aim follows it (steer.at)
   strikeA:0.35,      // sweep end angle
   hold:0.28,         // the angle is held until (s)
   drop:0.35,         // the leg is back at rest by (s)
   powFrom:0.03,      // power window opens (s)
   powTo:0.09,        // power window closes (s)
   restPower:0.6,    // bounce inside the window: higher = a harder hit
   rest:0,            // bounce outside it
   pow:0.9,             // impulse trim of the first contact, and its speed ceiling: lower = a softer pass
   ctl:0.5,             // control: scales the pass assist, and 1-ctl is the spray
   exert:0.5,           // stamina charged, in swings (stats.kickFat)
   v:45,              // the AI's assumed flight speed (u/s): how long a receiver holds its pose (catch.recv)
   slideT:0.22,       // the AI keeps its planned slide this long from the swing's start (s), and a rod holds only the slide its room lasts for
   // slide (u/s) -> heading (rad) the ball leaves on, measured with kaPinSweep at a sweep of `at`; a pin pass scales it by strike / at, the AI's run-up reads it as it is
   steer:{
    table:[[0,0],[10,0.178],[20,0.354],[30,0.513],[43,0.691]],
    at:0.1,           // the sweep time the table was measured at (s)
    vMax:43           // faster than this the heading stops following the slide
   }
  },
  // power + kick from a pin: THE pin shot, player and AI (the AI's tic-tac strike too)
  pinShot:{
   windup:0,          // pull-back time (s); 0 = straight from the pose
   windupA:0,         // pull-back angle; read only with a wind-up
   strike:0.04,       // sweep end time (s): shorter = a faster release
   strikeA:0.52,      // sweep end angle: lower = the ball kept down
   hold:0.25,         // the angle is held until (s)
   drop:0.3,          // the leg is back at rest by (s)
   powFrom:0,      // power window opens (s)
   powTo:0.06,        // power window closes (s)
   restPower:0.6,     // bounce inside the window: higher = a harder hit
   rest:0.01,         // bounce outside it
   pow:1.1,          // impulse trim of the first contact, and its speed ceiling: higher = a harder shot
   ctl:0.15,          // control: scales the aim assist, and 1-ctl is the spray (swings.spray: +-0.064 rad at 0.6); 1 = no spray
   exert:1,           // stamina charged, in swings (stats.kickFat)
   cap:0.20,          // speed ceiling added to EVERY contact of the swing (the boot keeps meeting the ball after the first touch); higher = faster but the ball starts to hop; 0 = off
   v:160,             // the AI's assumed exit speed (u/s) of a classic ball: where it reads the opposing rows for a pinned ball's lanes
   open:1.5,          // the AI shoots a held ball once its way forward clears the blockers by this; a carry, tap or fetch only goes where it would (the tic-tac strike asks catch.tictac.strike.prep more)
   slideK:0.0091,     // a pinned ball shot off a sliding rod (the push): slope gained per u/s of slide (z per unit of x)
   slideDrift:-0.02,  // ...and the line it leaves on starts this many s of slide off the ball (fitted through the DEF and keeper crossings)
   rollK:0.0069,      // a ball rolling along the row struck with the slide the man has (the AI's tic-tac strike): slope per u/s of slide, aim assist off (tt-soak ttStrikeScene)
   meet:0.025,        // s from the swing's start to the boot meeting the ball: the tic-tac strike fires this early
   slideT:0.22        // the AI's tic-tac strike keeps its slide this long from the swing's start (s)
  },
  // power + kick from a forward pin: THE snake, player and AI (over the top of the rod and through the ball)
  snake:{
   spin:0.15,         // the whole turn to strikeA (s): quicker = a faster shot, but past ~20 rad/s at the ball the foot overtakes it and scoops it
   ease:1.2,          // 1 = an even turn; higher leaves the ball slower and arrives faster
   strikeA:1.1,       // rod-local follow-through past the full turn
   follow:0.06,       // held there this long after the turn (s)
   back:0.12,         // then eased back to upright over this long (s)
   powFrom:0,         // power window opens (s)
   powTo:0.36,        // power window closes (s): keep it past the turn
   restPower:0.5,     // bounce inside the window: higher = a harder hit
   rest:0.01,         // bounce outside it
   pow:1.05,          // impulse trim of the first contact, and its speed ceiling: higher = a harder snake
   ctl:0.15,           // control: scales the aim assist, and 1-ctl is the spray (+-0.064 rad at 0.6); 1 = no spray
   exert:2.7,         // stamina charged, in swings (stats.kickFat)
   carry:1.0,         // share of the slide the ball keeps when let go: 1 = it stays with the man, lower = it trails him (slideK was measured at 1)
   loft:0.8,          // the most a snake's contact launches the ball above the pitch (rad), turned down without losing speed: a ball held deep (4.5+ ahead) is met late in the foot's arc and left at up to 24 degrees, over the bar; null = the raw contact
   cap:0.40,          // speed ceiling added to every contact of the swing
   v:200,             // the AI's assumed exit speed (u/s); the turn is counted separately
   open:1.95,         // the AI snakes once the lane clears by this (catch.snake.lateClear past holdT)
   slideK:0.0038,     // slope gained per u/s of slide (aisnake-soak asSlide)
   slideDrift:0.12    // s of lateral travel before the strike
  },
  spray:0.16,         // rad of random heading error a swing leaves with at zero control (scaled by 1 - ctl)
  // where the AI's plain kick (pass or shot) reaches a loose ball, rod-relative (dir-relative x, + = ahead)
  reach:{
   inFrontMin:1.5, inFrontMax:7.3,  // ahead-window a forward swing can reach
   overFoot:2.2,      // |dx| under which the ball is at the feet and strikeable
   overFootOffset:1.4,  // shift the overFoot zone this far forward of the rod
   alignSlow:1.5, alignFast:1.25,   // z-alignment tolerance for a swing (slow / fast ball)
   wallReach:2.6, wallSlack:0.7,    // wall-hug rescue: capsule z-reach / slack at the slide limit
   waitTta:3.0,       // a smart rod waits for a ball reaching the feet within this (s) instead of poking at full stretch
   waitMinVX:3        // ...coming at least this fast in x
  },
  // the pass assist: a pass (either swing) bends toward its receiver; the player's and the AI's
  passAssist:{
   bend:0.16,         // the most it bends (rad); the acc stat's aim assist counts if higher
   cone:1.1,          // ...only if the ball is leaving within this angle of him
   minVX:5,           // ...and moving forward at least this fast (u/s)
   aim:false,          // false = a player's pass leaves unaimed (shots.js shotPassTarget)
   bendCost:4,        // a player's pass prefers a straighter lane over a clearer one this hard
   pick:1.4           // a player's pass picks only receivers within pick x bend of where the ball leaves (shots.js shotPassPick)
  }
 },

 /* ---- player shot VERBS (js/shots.js) ------ */
 shots:{
  on:true,

  mod:{
   dead:0.08,        // trigger travel under this reads as untouched (analog triggers rest noisy)
   powAt:0.5,        // pad RT depth that counts as power held: a kick is the shot past it, the pass short of it; on a pin too
   fwdAt:-0.55,      // axis at or below this is deep finesse: kick is the forward pin (shots.pin.fwd)
   keep:true,        // a pad's LT squeezed that deep counts as full until it is let back past hold.from (a relaxing hand keeps its pass, forward pin and receive); false = the raw depth every frame
   chord:0.06,       // a pad kick pressed while LT is still travelling down waits up to this long (s) for it to get that deep: LT and A pressed together are the forward pin. The same wait for RT on its way to powAt: RT and A together are the shot; 0 = off

// Total Control: the axis scales how fast the rod tracks the right stick; LT heavy, RT snappy
    softTrack:0.28, hardTrack:2.6,
   directLerp:120                  // stand-in tracking rate when KICK.padAngleLerp is 0 (fully direct)
  },

  hold:{
   on:true,
   from:0.15,        // trigger depth (past mod.dead, rescaled 0..1) at which the grip starts
   rest:0,           // restitution at full squeeze (0 = the boot kills the ball's relative speed)
   side:0.5,         // share of kick.sideRest a side face keeps at full squeeze, eased in as finesse goes down (0 = a held man's side stops a ball dead, 1 = no softer than free)
   grip:0.55,       // how far the ball is lerped toward the boot's velocity, which carries it
   carry:1,          // slide-speed multiplier while finesse is held, ball or not (1 = full speed; 0.45 = the old dribble shuffle)
   lead:0.02         // while the slide is slowed (pinned, a grip under carry 1) the slide target runs at most this many seconds ahead of the rod: the man stops when the hand does
   },

  // finesse held with the leg down squares the foot onto a ball beside a man (shots.js shotSquare): its side meets the ball's centre, for a tap
  square:{
   on:true,
   back:-6.9, front:7.4,   // a ball this deep behind / ahead of the rod (dir-relative x): the foot's face reaches it
   zMax:16,         // ...within this of a man's z, beside him (in his lane the leg is held where it is)
   lerp:35,        // ease rate onto the angle
   dead:0.05       // the target only moves for a change bigger than this (rad)
   },

  // THE PIN (shots.js shotPinInput, physics.js pinUpdate): finesse + raise tilts the men; a slow ball under a man's foot is caught and carried
  // a kick from the pin is the pin shot (swings.pinShot); a pad can also pin off the right stick inside `band`
  pin:{
   on:true,
   latch:false,       // false = the pose lasts while raise (back) or kick (forward) is held, then the leg relaxes to the square (a pinned ball keeps it); true = until finesse is let go
   angle:-1.08,       // the back pin, player and AI (its front catch too): where a ball rolling under the rod rests, 5.0 behind at -1.08 (keep `back` past it); more upright = shallower, past about -1.046 shallow enough for a tic-tac
   lerp:20,          // ease rate into the pose
   lower:22,         // a player's leg coming down toward upright onto a ball, either pin (a rolling ball is aimed 1/lower s ahead, the leg's own lag)
   capA:0.12,        // rod within this of the pose's target (rad) = posed, so a ball can be caught
   band:[-1.3,-0.2], // rod-local angles a right stick can pin from without the pose
   back:-5.53,       // catch window behind the rod (dir-relative x)
   front:-1.18,       // …and in front of it
   fwdFront:5.7,     // …a rod posed as a forward pin (r.pinFwd: the leg over a ball lying ahead) catches as far out as this, and so do the fetch, tap and snake: past it the man is laid out flat
   fwdBack:2.6,      // …and from this near the rod (dir-relative x); a ball from behind stops against the forward foot at 4.85 (recv.angle): keep it inside fwdBack..fwdFront
   touch:0.1,        // the ball is under the foot when the foot box is within this of it (contact tolerance, not reach: the solver leaves a resting ball exactly touching)
   down:0.75,        // …and touches it from above: the contact normal at least this far down (1 = on top, 0.75 = within 41 degrees); a shin, or the foot's side, is not a pin
   wallDown:0.55,    // at the rail the outside edge of the foot can press down and into the wall (the wall holds it in z); an end man at his stop reaches a wall ball at ~0.57-0.6
   yTol:0.6,         // …on the floor (centre no higher than BALL_R + this)
   capV:60,          // relative speed under which a touching ball is caught (the finesse grip slows it first)
   carry:0.9,        // rod slide-speed multiplier while pinned (hold.carry is the loose grip's)
   zSlip:0.6,        // pinned ball pressed this far into a side wall slips out
   breakV:20,        // velocity change from outside (another ball) that knocks a pinned ball loose
   releaseA:0.35,    // rod turned this far off the pin angle (a stick flick) lets the ball go
   carryOut:0.93,    // fraction of the carried slide velocity the ball keeps when let go
   // a player's kick on a back-pinned ball: the pin pass (swings.pinPass) or the pin shot (swings.pinShot; shots.js shotKickEdge)
   press:{
    on:true,        // false = every kick from the back pin is the pin shot; true = a kick passes and power + kick shoots (the snake under the forward leg)
    roles:['GK','DEF','MID'],   // rods that pass; the rest (the ATT, nothing ahead to pass to) shoot on any kick
    recv:true       // a clicked pass is received too while finesse is held (the stroke's receive, assist.recv.strokeT); false = only kick held after it poses the man ahead
    },
   // the forward pin (finesse + kick): the men tilt forward and a slow ball touched from above is caught; while it holds one, power + kick is the snake (swings.snake)
   fwd:{
    on:true,        // false = finesse + kick is the pass (swings.pass)
    snake:true,     // power + kick on a ball held under the forward leg is the snake (swings.snake); false = no snake
    assist:true,    // beside a slow ball lying ahead (ai.catch.fetch.near..fwdFront) the leg is up and clear, over it it lowers onto the top; false = always `angle`
    angle:0.9,      // rod-local forward tilt with no ball there: the foot comes down on a ball lying 3 ahead (a ball from behind takes ai.catch.recv.angle, assist.recv)
    lerp:14,         // ease rate into the pose, and so the speed of the stroke through a ball lying in the way: about 6 u/s per unit (4 = 23, 8 = 47, 14 = 83); the old soft pass left at ~50
    stroke:1.5,     // a leg going forward through a ball faster than this (rad/s) is a stroke: a swing touch for the pass ledger
    holdNear:3,   // let go with a ball lying holdNear to holdFar ahead the leg goes up and forward off it and drops once it is clear (the toe presses a ball out to ~7 back toward the rod)
    holdFar:7.5,
    holdV:30,       // ...a ball slower than this against the rod (one stopped by the leg and carried along is at rest to it)
    lead:0.2,       // a man counts where the slide has him this many seconds on, so the leg is up before the rod arrives (a neighbouring man comes in as one leaves)
    outA:0.15,      // coming back to rest the leg is guarded like the AI's until it is within this of rest
    raise:true      // finesse let go with kick still held: the leg goes up forward (ai.catch.recv.lift.angle) and stays while kick does, a ball rolls under the men, finesse again re-pins (the back pin's raise held); false = it comes down once the ball is clear
    },
   // the player's pin assist (shots.js shotPinAim): a posed leg goes up beside a slow ball and comes down onto its top once the man is over it
   assist:{
    on:true,        // false = the back pin is the fixed `angle`, the forward pin the fetch's own alignZ / slideV, no stick settle, no slide settle
    near:-1.5,      // back pin: a ball from shots.pin.back to this far behind the rod (nearer, no pose puts the foot on top of it)
    v:30,            // ...slower than this to the table or to the rod
    up:-1.45,       // back pin beside the ball: the leg this far back, over the top of a ball as deep as the window
    align:1.0,      // the man is over the ball within this z (the foot is 1.35 wide each side)
    slideV:12,      // ...and slides slower than this (u/s)
    overTol:0.05,   // the leg counts as over the ball while it is no lower than this past the angle that touches its top
    // the right stick with finesse held (either pad mode): a raised leg moved toward the ball settles on its top, and a pinned ball is kept against a wobbling hand
    stick:{
     on:true,
     win:0.35,      // the stick may sit this far short of the catch angle (rad) and still settle onto it
     keep:0.2       // a pinned ball is kept until the stick goes this far past upright the other way (rad), or finesse is let go
     },
    // back pin and a ball rolling along the row behind the rod at a man (a roll from the next man): the foot is posed onto the top of it at its depth, so it rolls under the sole and is caught (the fixed `angle` fits only a ball 3.3-5 deep)
    roll:{
     on:true,
     maxVX:20,       // |x speed| under this: rolling along the row
     minV:3,        // ...at least this fast (u/s); slower is the slow-ball assist's
     tMax:1.2,      // ...reaching a man's foot within this (s)
     lerp:40,       // the leg comes down onto it at this rate (pin.lower 22 takes ~0.12 s from a raise to the touch: a late press missed)
     capV:60       // a player's posed foot takes such a ball up to this speed against the rod (pin.capV for the rest): a keyboard roll leaves at ~51
     },
    // the man is drawn onto the ball's z once the player stops sliding, while a posed leg is up beside it or over it
    settle:{
     on:true,
     z:5.0,         // a ball this near a man's z (and in the window) draws him onto it; the forward pin's assist looks this far off his z too (never less than the clearance the leg goes up at, 3.75)
     still:0.06,    // ...once the slide input has been still this long (s)
     v:10           // ...at this speed (u/s), under slideV so the leg comes down as he arrives
     },
    // forward pin on a man lined up with a slow ball ahead: raising the leg would sweep it, so the leg is held and the man steps off, then up, back over, down (the AI's fetch)
    hop:{
     on:true,       // false = the leg goes straight forward and strokes the ball away
     v:30,          // step-off speed (u/s); waits for the slide input to be still like the settle
     pad:0.1,       // the leg rises once its sweep stays this clear of the ball
     tap:0.18,      // kick let go sooner than this (s) is a tap: the leg swings through the ball instead (the stroke, the pass); held longer, the man steps off
     stroke:0.3     // ...and the forward pose runs on this long after the tap (s)
     },
    // forward pin and a ball rolling at the man from ahead on his line: the leg stays up so it rolls under the toe, then comes down onto it in the window (at 0.9 the toe stops it 6.85 out, past the pin's reach)
    under:{
     on:true,
     far:14,        // from this far ahead (dir-relative x)
     minV:1.5       // ...rolling toward the rod at least this fast
     },
    // forward pin and a ball coming at the man from behind (a pass up the table): the AI's receiving pose (ai.catch.recv.angle) and the man drawn onto the line it arrives on, so it rolls under him and stops under the foot
    recv:{
     on:true,
     far:45,        // from this far behind the rod (dir-relative x)
     minV:3,        // ...coming forward at least this fast (u/s): a lofted pin shot clips the man's hip behind the rod and rolls on at ~8, still to be lined up
     v:70,          // the man is drawn onto its line at up to this speed (u/s), on every frame the player leaves the slide alone (the finesse grip does not slow a receiving rod)
     lerp:30,       // the leg rises into the pose at this rate (fwd.lerp is the stroke's; 14, the AI's, is ~0.07 s slower to be posed: a plain kick from the DEF is at the MID ~0.25 s after it)
     take:true,     // finesse and kick held with no pose (a rod the seat has just taken over, or kick held before finesse with no swing frozen) is the forward pose; false = only a kick press poses it
     strokeT:1.5,   // a stroke (finesse + a tapped kick) is a pass: finesse alone, kick let go, keeps the receive on this long after it (s), until the ball is pinned or the other team touches it; 0 = kick must be held again
     stick:0.5,     // finesse held and the right stick pushed at least this share of the way to kick.stickA is the receive too, whatever the depth (a full stick lets a pass run under the toe); 0 = the stick only angles the leg
     mates:true     // with finesse and kick held (or a stroke's receive), the team's AI rods ahead stand ready for a ball coming up at them (ai.catch.recv.ready), even straight after a kick that let them go
     }
    },
   // the ring on the pitch under a pinned ball, in the holding seat's colour (fx.js pinMarkUpdate)
   mark:{
    on:true,
    r:2.9,          // outer radius; the ball is 1.9
    inner:0.72,     // inner edge as a fraction of the outer
    y:0.6,          // height above the pitch, clear of the grass blades
    alpha:0.9,
    from:0.6,       // arrives this much bigger and settles in
    inT:0.14, outT:0.22,   // seconds to ease in on the catch and to fade once let go
    hz:1.6, pulse:0.06     // slow breathing: rate and size
    },
   // the "kick = pin shot" plate while a ball is pinned (hud.js hudPinHint); the player's own switch is Options > Display (cfg.pinHint)
   hint:{
    on:true,
    hold:3,         // full strength this long after the catch (s)...
    dim:0.45,       // ...then settles to this opacity. 1 = never dims
    inT:0.12, outT:0.2,
    gap:8           // clear space between the plate and the rod chips under it (px at 1440x900, scales with the HUD)
    }
   },

  // keyboard & mouse: the modifiers are buttons, so each is a full-depth axis (POWER = RT, FINESSE = LT); keys in CONFIG.binds
  kbm:{
   on:true,
   holdRamp:0.12     // seconds for FINESSE's grip to ease in (a button has no squeeze to ease it for you)
  }
 },

 // ---- key & mouse bindings (js/binds.js) ----
 // the player's changes go in cfg.keyBinds (only actions they touched); codes are KeyboardEvent.code, Mouse0..Mouse4, WheelUp / WheelDown
 // the first input of an action is the one the in-match hints show
 binds:{
  def:{
   slideUp:  ['ArrowUp','KeyW'],
   slideDown:['ArrowDown','KeyS'],
   rodPrev:  ['ArrowLeft','KeyA', 'WheelUp'],
   rodNext:  ['ArrowRight','KeyD','WheelDown'],
   kick:     ['Space','Mouse0'],
   raise:    ['ShiftLeft','Mouse2'],
   power:    ['KeyE', 'ShiftRight'],     // hold: kick shoots
   finesse:  ['KeyQ', 'ControlRight'],   // hold: sticky boot, with raise: the pin, with kick: the forward pin; not Right Alt (Alt+Space is the Windows menu, AltGr reads as Ctrl+Alt)
   rod1:['Digit1'], rod2:['Digit2'], rod3:['Digit3'], rod4:['Digit4'],
   guide:    ['KeyB'],
   fuze:     ['KeyX','Mouse1'],       // arm a full Fuze meter (js/fuze.js); pad: L3
   camera:   ['KeyV'],
   retry:    ['KeyR'],           // Skill Trials only
   music:    ['KeyM'],           // the next in-match track (CONFIG.audioMix.music.match); also during the goal replay
   saveClip: ['KeyS']            // goal replay only — every other input skips it
  },
  // Options list order and wording; `grp` is where a clash counts (one input can't do two things in a group)
  list:[
   {act:'slideUp',  lab:'Slide up',          grp:'play'},
   {act:'slideDown',lab:'Slide down',        grp:'play'},
   {act:'rodPrev',  lab:'Previous rod',      grp:'play'},
   {act:'rodNext',  lab:'Next rod',          grp:'play'},
   {act:'kick',     lab:'Pass',              grp:'play'},
   {act:'raise',    lab:'Raise players',     grp:'play'},
   {act:'power',    lab:'Power (shoot)',     grp:'play', shots:1},
   {act:'finesse',  lab:'Finesse (hold)',    grp:'play', shots:1},
   {act:'rod1',     lab:'Goalkeeper',        grp:'play'},
   {act:'rod2',     lab:'Defence',           grp:'play'},
   {act:'rod3',     lab:'Midfield',          grp:'play'},
   {act:'rod4',     lab:'Attack',            grp:'play'},
   {act:'guide',    lab:'Sweet-spot guide',  grp:'play'},
   {act:'fuze',     lab:'Fuze shot',         grp:'play'},
   {act:'camera',   lab:'Camera view',       grp:'play'},
   {act:'retry',    lab:'Retry trial',       grp:'play'},
   {act:'music',    lab:'Next music track',  grp:'play'},
   {act:'saveClip', lab:'Save replay clip',  grp:'replay'}
  ],
  max:4,              // inputs per action
  // never bindable: Esc (pause), F1/F2 (photo mode, room editor), and the dev keys C L F and F3 (frame profiler)
  reserved:['Escape','F1','F2','F3','KeyC','KeyL','KeyF','MetaLeft','MetaRight','ContextMenu','Tab']
 },

 /* ---- AI behaviour --------------------------------------------------- */
ai:{
   gkPad:1,                                    // keeper stays within goalHalf + this
   reactMax:.15,                               // longest reaction latency the ball-history ring covers (s)
   ttaMax:0.8,                                 // only lead the ball's z if it arrives within this (s); foresee off only
   // foresee: where the ball will cross the rod (friction, side walls), brought up to now from the late view, and the man that can get there
   foresee:{
      on:true,            // false = the old lead (z + vz x tta x pred inside ttaMax, the nearest man by aim alone)
      near:0.35,          // a ball due within this (s) is led the full pred share
      wall:true,          // fold the guess off the side walls (wallRest)
      turn:0.15,          // the guess's error is redrawn once the seen heading turns this far (rad)
      byDiff:{
         rookie:{ see:0.35, far:0.9, farK:0.3, err:0.3 },
         pro:   { see:0.7,  far:1.4, farK:0.6, err:0.12 },
         legend:{ see:0.9,  far:1.8, farK:0.8, err:0.05 }
      },
      // see: share of its own lag (reactDelay + react) the rod carries the seen ball on by; higher = less late
      // far / farK: the lead share falls from 1 at near to farK at far (s), farK past it; higher = trusts long reads
      // err: miss of the guess per u of lead (x the aim stat), one draw per heading; higher = worse reads
      pick:{
         T0:0.6,          // time a ball not coming at the rod is given to be reached (s)
         reachK:0.8,      // share of top slide speed counted on to get there
         slideCost:0.12   // per u of slide, so of two men that both get there the nearer goes; higher = less sliding
      }
   },
   underFootFront:6.5, underFootBack:2.9,      // ahead/behind window where a swung rod stays forward
   lowY:2.05,                                  // only swing when the ball is below this height

   clearMargin:0.1,                           // extra z-clearance beyond footBox.z + BALL_R before lowering

   // held-forward evade: stay forward and slide away from a slow ball in the drop-sweep zone
   heldFwd:{
      on:true,          // false = hold forward during the swing only, no persistent evade
      xFront:5.2,       // drop-sweep x-window ahead of the rod
      xBack:3.9,        // drop-sweep x-window behind the rod
      zMargin:0.01,      // extra z-depth of the zone beyond footBox.z + BALL_R
      maxSpeed:50,      // only evade balls slower than this
      abortT:.25        // release the evade after this long (s)
   },
   footRangeBack:7.0,                         // backward x depth of a foot's reach rectangle

   // Foot-trap break: drop a raised rod when a slow ball is pinned at a foot.
   footTrapSlow:38.0,                         // ball speed under this counts as pinned
   footTrapZ:1.9,                            // ball within this z of a foot counts as at the foot

   // sweep: would turning the leg knock a ball toward our own goal? (the AI's guards and the player's back pin)
   sweep:{
      on:true,          // false = turn into the ball regardless
      samples:4,        // arc samples along the turn
      sweepT:0.12,      // seconds the turn takes, used to move the ball along the arc
      pad:0.15,         // extra contact slop beyond BALL_R x footBoxReach
      clampSteps:10,    // steps a guarded turn back is walked in
      pushDot:0.2       // how goalward the impulse must be to count as a knock-back
   },
   // pass: a covered ball given to a mate ahead with a better shot (swings.pass / pinPass; the bend toward him swings.passAssist)
   pass:{
      on:true,
      roles:['GK', 'DEF','MID'],  // roles allowed to pass; the ATT shoots instead
      minAhead:10,         // receiver must be at least this far ahead in x
      maxAhead:34,         // …and at most this far
      minClear:1.8,        // the lane to him must clear the opposing men by this much
      receiveZ:1.4,       // a predicted loose pass must cross within this distance of the receiver
      wClear:1.0,          // scoring weight: can the pass get there
      wOnward:0.9,         // scoring weight: how good his shot would be
      wDist:0.05,          // scoring weight: preference for the nearer option
      bias:0.9,            // margin a pass must beat the current shot by (raise = shoot-first)
      shotBias:1.0,        // multiplier on the shot's clearance in that comparison
      onKick:true,         // a plain kick may be a pass: any pass when its shot is shut, else one that beats the shot by bias (as off the pin)
      every:0.2,           // seconds between pass evaluations per rod
      // gk: the keeper passes to a DEF man straight ahead whatever its iq roll or shot; a plain kick waits for a ready mate in its lane to lift out of it
      gk:{
         on:true,          // false = the keeper passes like any rod (iq roll, covered shot) and kicks through a ready mate
         maxTh:0.3,        // pass only to a man within this of straight ahead (rad)
         maxBall:45,       // …off a ball no quicker than this (u/s): a quicker one is a save, kicked plain
         wTh:10,           // pick the man nearest straight ahead: score lost per rad off it
         clrCap:4,         // …a lane clear of the opposing men by more than this counts as this
         readyT:0.35,      // with no pass on, a mate standing ready ahead is given this long (s) to get a man onto the lane
         clearT:0.4,       // then it is let go, and a plain kick waits at most this long (s) for the mates ahead to get out of its way
         clearA:-1.1,      // …a mate's leg lifted past this (rad) is over the ball
         laneZ:6,          // …a mate's man within this of the ball's z is in the way
         reach:20          // …only the rods this close ahead of the keeper (the DEF)
      }
   },
   // Safe raise: lift over a slow ball loitering behind the rod.
   safeRaise:{
      on:true,
      angle:-0.81,       // lift angle the rod eases to (rod-local; full raiseA is -1.6)
      angleBehind:-1.3,  // boot must be above a ball behind the rod, not parked in it (clears a ball down to the back wall, ~-1.22)
      behindRel:4.0,       // "behind" = ball centre further back than this (dir-relative x)
      lerp:4,             // ease rate toward the angle
      gkLerp:30,          // keeper only: a rolling ball is on the boot in ~0.2 s, so it lifts faster than the plain raise (KICK.raiseLerp 18)
      gkAlways:true,      // keeper only: lifts whatever its iq roll said (the roll gates the outfield rods)
      gkIn:{on:true, rel:0.5, v:8},   // keeper only: no lift for a ball more than rel in front, coming at the goal faster than v (u/s), that would cross the line inside the mouth
      back:-5.8,          // x band behind the rod where a loitering ball triggers it…
      front:2.8,        // …up to this line
      gkFront:5.3,         // GK only: push that front line this much further in front of the keeper
      maxVX:105,            // ball |v.x| must be under this
      maxSpeed:105,        // total ball speed cap
      abortT:6.5          // give up after this long (s, keep under deadball.stallT); never over a ball at the boot (the kick gate swings it from the lift)
   },
   // back guard: the last word on an AI rod's lift and slide (rods.js updateRods): never pushes a ball behind its boot goalward; kicks, the pin and human rods exempt
   backGuard:{
      on:true,
      lift:true,          // hold a back-swing short of a ball it would hit on the way
      slide:true,         // never slide a man further INTO a ball that is behind his boot
      lane:true,          // …nor into the z lane of a ball a half-lifted boot still has to swing back through
      arcStep:0.03,       // rad between samples on the lift arc; keep under the width of the band a far ball is reached over
      maxSamples:64,      // cap on the above (a full lift from rest is ~55)
      easeTo:0.97,        // the lift is an exponential ease that never arrives: walk this fraction of the arc
      sweepT:0.15,        // s of the ball's z travel added to the cheap "is any man near its lane" reject
      holdT:0.12,         // s a held lift keeps r.lhT up, so ai.js drops the raise latch and evade can clear the lane
      maxY:5.0,           // a ball with its centre higher than this is out of any boot's reach
      maxSpeed:80,        // a faster ball is not loitering; the swept prediction is speculative there
      pad:0.05,           // slack on the contact distance. Keep under clearMargin (0.1): evade clears by that
      backDot:0.3,        // contact normal's forward component below this = the ball is behind/beside the boot
      deepD:0.3,          // a ball this close is inside the box, where the normal is undefined, so it counts regardless
      behindRel:-0.6      // slide guard: ball centre this far behind the rod, i.e. behind the box's rear face
   },
   // wall pop: a still ball against a side wall beside an end man's foot, where no pin or swing reaches it (ai.js wallPopStep): step off, let it drop, set the foot, slide back into it so the wall pinch (kick.wallPinch) pops it out along the wall
   wallPop:{
      on:true,
      maxV:1.5,           // a ball slower than this along the pitch (u/s)
      bailV:6,            // knocked faster than this before going back in ends it (u/s)
      tol:0.4,            // its centre within this of the wall line (u)
      relMin:-2.0,        // the strip beside the man (dir-relative x): the pin holds it past either end
      relMax:3.35,
      split:1.0,          // a ball behind this pops backward (the back pin takes it), past it forward...
      fwdMax:2.0,         // ...up to this: further ahead pops back too (from 2.3 a forward pop ran on past every rod's reach)
      lead:0.8,           // the foot's centre this far past the ball, on the side away from the pop (u)
      maxA:0.75,          // the most the leg tilts to set that (rad; past ~0.8 the foot rides over the ball)
      gap:1.0,            // the foot's face this far off the ball while it drops (u)
      dropT:0.15,         // down and still this long before going back in (s)
      inV:12,             // fastest slide back in (u/s): the pop leaves at kick.wallPinch.k x the slide
      land:[-3.5,4.5],      // where a back / forward pop should come to rest (dir-relative x): inside the wall pin's reach (~-1.9 back, 3.3..5.6 ahead)
      roll:1.85,          // u a popped ball rolls per u/s it leaves at (measured on the classic pitch)
      inT:0.6,            // going back in this long with no pop ends it (s)
      abortT:2.5,         // the whole move (s)
      cd:1.0              // re-entry lockout after a move that did not pop it (s)
   },
   // retrieve: a slow ball behind a man's heel or under the row: side (slide clear), lift, over (onto its z), pin (or the drop); every step forward of the ball
   retrieve:{
      on:true,
      maxSpeed:18,        // enter only for a ball slower than this (u/s)
      bailSpeed:36,       // a live action lets go once the ball is quicker than this
      maxApproach:4,      // ...and not closing on the rod faster than this (a rolling ball arrives by itself)
      bailApproach:9,     // a live action lets go once the ball rolls at the rod this fast
      enterRel:-0.55,     // ball at least this far behind the rod (dir-relative x); keep past backGuard.behindRel (-0.6) or a ball between them is nobody's (the guard freezes the kick's slide)
      exitRel:-0.3,       // a live action hands back once the ball has rolled this far forward
      backMax:6.90,        // not deeper than this: past it the boot can't get over the ball
      crossRel:-2.8,      // a ball this far behind or more is out of reach of a boot sliding past; nearer, `side` crosses its lane (past the slide stop) with the leg up and forward
      reach:1.0,          // some man must be able to slide within this of the ball's z
      alignZ:0.35,        // offset error allowed before lowering the foot
      slideV:3,          // greatest sideways speed allowed when lowering onto the ball
      sideMargin:0.25,    // extra z clearance on top of footBox.z + BALL_R + clearMargin when stepping aside
      liftT:1.0, overT:1.2, pinT:1.4,   // phase timeouts (s); pinT covers the descent
      pinLead:0.10,       // rad the pin pose leads the boot on the way down; keep under shots.pin.capA (0.12) or the catch never arms
      abortT:4.0,         // whole action, keep under deadball.stallT
      pin:true,           // try to pin the ball under the leg (the catch's hold plays it; the keeper's pin shot or pass); false = always the drop (the shot swung from the lift)
      settleT:0.30,       // the keeper holds a pinned ball this long before it plays it (s)
      dropT:0.6,          // the drop waits this long for a shot its swing reaches, then the man steps clear (s)
      ctl:0.5,            // share of unpinnable balls with an open shot still worked as the loose tap / tic-tac (catch.hit.loose); with no open shot it always is; 0 = the open shot always goes
      cd:0.6              // re-entry lockout after an action ends (s)
   },
   // catch: pin a ball running at the rod (the player's pin, shots.pin), carry it to the best way forward, then play it (retrieve hands its outfield pins to this hold)
   catch:{
      on:true,
      roles:['ATT','MID','DEF'],  // never the keeper: it has retrieve and the safe raise
      iqGate:false,       // true = only rods whose iq roll passed commit; off = every rod stops a ball (the difficulty changes the rods' pace)
      ownGoalGuard:6,     // no catch this close to our own goal line
      zTol:0.9,           // a man must be able to stand within this of the ball's z when it arrives
      slideUse:0.98,      // share of the rod's slide speed counted on to get there
      poseT:0.45,         // tilt the leg once the ball is this close (s); the ease takes ~0.15
      abortT:2.2,         // give up on a ball that never arrives (s)
      liftY:3.0,          // a live catch lets go once the ball is higher than this (a pass hops to ~2.2; the pin takes a ball up to BALL_R + pin.yTol)
      restV:3,            // a ball this slow has stopped: short of the pin window in front, short of the heel behind
      // byDiff: per-difficulty overrides (missing = the key's own value): sideV = side.maxV and side.cushionV, sideTMin = side.tMin past side.maxV, sideLerp = the side pose's ease,
      // front / behindMaxClose = front / behind.maxClose, settleT / holdT = catch.settleT / holdT
      byDiff:{
         pro:   {sideV:62, sideTMin:0.15, settleT:0.15, holdT:0.8},
         legend:{sideV:72, sideTMin:0.13, sideLerp:33, frontMaxClose:70, behindMaxClose:75, settleT:0.1, holdT:0.6}
      },
      front:{
         near:1.0,        // ball at least this far upfield of the rod (dir-relative x; the pose is shots.pin.angle)...
         far:24,          // ...and at most this far
         minClose:2,      // closing speed window (u/s)
         maxClose:50,     // faster than this is a shot to block, not a ball to hold
         tMax:1.5         // commit only when it arrives within this (s)
      },
      behind:{
         angle:0,         // boot straight down: the ball stops at the heel, 3 to 3.5 behind the rod; deeper than ~4 and retrieve's pin shot cannot reach it
         stop:3.4,        // where it stops, behind the rod
         near:6.5,
         far:22,
         minClose:6,
         maxClose:45,
         tMax:1.6
      },
      // side: a ball rolling along the row: the men go up, the foot comes down on it as it arrives (footAngle); one too quick for the pin is cushioned, quicker still rolls on through
      side:{
         on:true,
         back:-3.0,       // a ball held deeper than this is a deep one (the tap's deep band); the side catch itself reaches as deep as shots.pin.back
         front:1.55,     // ...and no further forward (the leg only reaches a ball at about -0.5 or deeper)
         aheadMin:2.0,    // a ball this far ahead of the rod or more (up to fwdFront) is taken under a forward leg: a back leg cannot reach it, and nearer than this the foot cannot sit on top of it (shots.pin.down)
         fwdFront:4.5,    // ...as far as the AI will take it under a forward leg (the pin reaches shots.pin.fwdFront)
         maxVX:4,         // |x speed| under this: it is rolling along the row
         minV:7,          // slower than this is retrieve's
         maxV:25,          // default entry ceiling for a roll along the row (u/s)
         pinV:12,          // pose without cushioning up to this closing speed against the rod (u/s)
         through:true,    // pick balls over pinV (to cushion or let through); false = leave them to the men that are down
         near:3.6,        // the man it rolls into is at least this far off in z (any closer and the lift is on top of it)
         far:26,          // ...and no further
         tMin:0.2,        // arrives no sooner than this (the lift takes ~0.15 s)
         tMax:1.6,        // ...and no later (a slow ball far off is still worth waiting for: the man would only kick it away)
         legD:3.35,       // the pose holds the leg this far from the ball: clear of it (the leg hits at 2.9, the boot box reaches 3.3) and inside the pin's reach (3.5), so an early pose never blocks it
         boxGap:0.15,     // ...and the foot box this far past its contact with the ball (sideAngle: the strike tilt and the let-through, the ball rolling under the man; the v0.1.49 box reaches past legD)
         topGap:0.03,     // a pin pose holds the foot this far above the ball (the pin holds within shots.pin.touch): it sits on the ball without shoving it
         dropT:0.3,       // the pose goes on this long before it arrives (the drop takes ~0.15 s)
         passed:2.5,      // done once it has rolled this far past the man
         abortT:2.0,      // give up after this long (s)
         // cushion: the pin judges the ball's speed against the rod's (shots.pin.capV), so a quicker ball (a tap) is met by a rod already running along with it
         cushion:true,
         cushionV:45,     // ...for a ball up to this speed along the row; quicker rolls on through
         cushionT:0.2,    // the rod starts running this long before the ball arrives...
         cushionD:3.0,    // ...but never from further off than this (a quick ball would take the rod through its whole slide before it was caught)
         cushionSlack:2,  // the rod can match a ball up to its own speed plus the pin's reach plus this
         cushionW:10,      // ...at the ball's speed less this, so it still closes on the man at this speed
         cushionRoom:2,   // slide left to run along in that direction
         // play: a tapped ball rolling to a forward leg is played as it comes, not only pinned: while it is clear of every foot the men come down, the receiver to shoot it or the pair to work it as a tic-tac (tictac.roll)
         play:{
            on:true,
            kick:{rookie:0.2, pro:0.45, legend:0.55},   // share of such rolls the receiver goes down for and shoots as it arrives, when a shot is open where it meets him (drawn once a roll)
            tt:{rookie:0.3, pro:0.5, legend:0.5},       // share worked as a tic-tac instead, where a foot squares onto its depth (hitAngle: about 4.4 ahead at most; drawn once a roll)
            every:0.1,     // s between looks while it rolls
            lowT:0.25,     // the leg needs this long to come down from the lift before the ball reaches the receiver's foot (s); nearer, it is pinned as before
            angle:0        // rod-local pose the leg waits at for the shot (0 = the rest the swing starts from)
         }
      },
      // meet: a slow ball along the row no man will roll into: the men go up and the nearest man slides to it slowly enough for the pin
      meet:{
         on:true,
         minV:1.5,        // along the row, at least this (u/s): slower is at rest, which is retrieve's
         maxV:20,         // ...and no more: quicker is received (side)
         clear:4.0,       // no man within this of the ball's z: the lift would clip it
         zTol:2.5,        // the man must be able to stand within this of the ball's z (it is rolling toward him)
         far:30,          // slide it asks for, at most
         closeV:9,         // the speed it closes on the ball at (u/s)
         brake:200,       // the braking the approach plans on (u/s²; the slide manages 600)
         slow:4,          // from this far off it closes at closeV
         use:0.85,        // share of the rod's slide speed it runs at
         dropT:0.45,      // the pose goes on this long before he is there
         passed:2.5,      // done once he has slid this far past it
         abortT:3.5       // give up after this long (s)
      },
      // tap: no carry opens a lane, so a neighbour with an open lane gets the ball: the rod runs with it pinned, lets go at speed (shots.pin.carryOut), the neighbour side-catches it
      tap:{
         on:true,
         roles:['ATT','MID','DEF'],   // the keeper has one man
         relMin:-0.95,    // the ball pinned between these (dir-relative x): shallow enough to clear the leg as it leaves and for the neighbour to take it
         relMax:-0.55,
         fwd:{min:-2.0},   // ...under a forward leg from this far back, out to shots.pin.fwdFront
         // deep: a ball held deeper than the side band, which is how retrieve holds one (-2.8 to -3.5): tapped like any other, and the roll is only judged over (off) at `back`
         deep:{
            on:true,
            min:-3.8,     // the ball pinned between these (dir-relative x)
            max:-2.0,
            back:-4.8     // the roll is over once the ball is deeper than this
         },
         minD:5,          // the man it is sent to is at least this far off in z...
         maxD:27,         // ...and no further (the defence's two men are 24 apart)
         room:4,          // slide left to run that way (the rod moves a few units in the tap, the brake and the cushion)
         make:2.5,        // short of that room (an end man at the stop), the ball is carried out wide until there is room + this, then tapped (0 = it waits)
         drift:2,        // z the receiving man drifts along with it while it cushions the ball: where the lane is judged
         releaseV:0.92,   // let go once the rod slides at this share of its carry speed
         run:6,           // the slide the run asks for; the rod brakes at the release
         maxChain:1,      // taps in a row on one possession
         abortT:0.8,
         failCd:3,        // a tap that never reached release speed: no tap from that rod for this long (s); lower = it may re-pin and retry sooner
         // back: the receiver's lane shuts while the ball rolls to him and the sender's is open: the men go down and he slides into it, the sender takes it back
         back:{
            on:true,
            tMin:0.2,     // decided at least this long before it touches him, at the ball's own speed (the men take ~0.2 s to go down, and a boot still swinging deflects it forward)
            contact:3.3,  // the ball touches a down man this far off his z (his boot box reaches 1.35 + the ball's 1.9)
            clear:3.6,    // ...and once the ball is this far from the man it left (a boot swinging down would hit it)
            every:0.1,    // seconds between looks at the lanes
            runD:4,       // the man slides into the ball from this far off
            runV:42,      // ...at this speed (u/s), which it keeps for the push
            passed:2.5,   // it rolled on through him: done
            abortT:1.6
         }
      },
      // hit: the foot's side knocks a held ball to the neighbour: let go at rest, step off, square the box's face on its depth (hitAngle), slide into it, brake
      hit:{
         on:true,
         roles:['ATT','MID','DEF'],
         share:0.95,        // share of the taps made this way; the rest roll the ball out as before
         bands:[[-3.8,-0.6],[2.0,3.9]],   // ball depth (dir-relative x) the foot's side reaches and the neighbour can take: a back side catch, or a forward one for a ball lying ahead
         fit:0.9,          // the angle must put the ball's centre within this share of the box's face (1 = on its edge)
         jGap:1.0,         // the neighbour stays at least this far clear of the ball, beyond the foot's reach, where the man stands to run at it (the rod carries him toward it)
         pad:0.3,          // z clearance beyond footBox.z + BALL_R + clearMargin when stepping off
         runUp:1.0,        // ...and this much more, to build speed
         runV:34,          // the slide speed it runs at (u/s); the ball leaves at about half
         brakeD:2.0,       // slide the rod needs past the ball to stop
         restV:2.5,        // let go once the slide is under this (u/s): the ball keeps most of it
         restT:1.0,
         bailV:6,          // a ball quicker than this before the run has been moved
         tolA:0.02,        // the leg is turned once within this of the angle (rad)...
         tolW:0.4,         // ...and turning slower than this (rad/s): a foot still moving at the contact hands the ball its forward speed
         tolZ:0.3,         // ...and the man within this of where he runs from
         aimT:0.6,         // the leg and the man are given this long (s)
         runT:0.8,         // the run is given this long to reach the ball
         hitV:4,           // the ball is hit once it moves along the row faster than this...
         contact:0.6,      // ...with the box this near it
         clearOut:0.4,     // ...and away once it is this far beyond the clearance
         outT:0.6,
         abortT:4.0,       // the whole action (s)
         // loose: a ball lying at rest between two men is knocked to the neighbour with the open lane, not kicked
         loose:{
            on:true,
            maxV:4.5,      // lying there (u/s)
            share:0.85,     // share of the chances taken; the decision is made once every `every`; lower = more plain kicks off a still ball
            every:0.3,     // s; keep under ai.kickWorth.wait (rookie 0.4) or the held kick fires before a draw
            cd:0.3,        // after a catch ends, a still ball is looked at again this soon (s), not after the whole catch.cd; keep under kickWorth.wait
            lift:0.9,      // a ball lying against a foot (no pin reaches it): the leg turns this far away from it (rad) before the man steps off
            liftGo:0.7     // ...and the slide starts once it is this far up (rad); the foot clears the ball by ~0.5 there
         }
      },
      // drag: a held (or loose: drag.loose) ball with no shot open is let go, the man steps off it, squares his foot's side on it (the hit's step-off and squaring: hit.restV..aimT),
      // drags it along the row, brakes with the leg going back, slides onto it with the leg up and fires the plain shot (swings.shoot) from the lift
      drag:{
         on:true,
         roles:['ATT','MID','DEF'],
         share:{rookie:0.15, pro:0.35, legend:0.35},   // share of back holds with no shot open that try it, drawn once a hold (a number or by difficulty)
         lane:false,       // true: a held ball goes only toward a side whose lane opens after the drag (prep, gain); false = toward the better lane, open or not
         minHold:0.15,     // a pin is held this long before it may start one (s)
         // loose: a ball not pinned, in tic-tac range (the side of a foot squares on it), with no shot open where it lies, is dragged by the nearest man that can stand off it on the side it goes from (a man on it steps off either way)
         loose:{
            on:true,
            lane:false,    // as drag.lane: false = toward the better lane, open or not
            maxV:4.5,      // lying there (u/s; hit.loose.maxV is the tic-tac's)
            share:{rookie:0.15, pro:0.35, legend:0.35},   // share of the chances taken (a number or by difficulty); the rest go on to the loose tic-tac / hit
            every:0.3      // s between draws; keep under ai.kickWorth.wait (rookie 0.4) or the held kick fires first
         },
         dist:3,           // how far the ball is dragged (u)
         rollT:0.12,       // ...and rolls on at the drag's speed while the leg goes back (s): where the shot's lane is judged
         prep:0.5,         // that lane clears the blockers by this much more than swings.shoot.open
         gain:1.0,         // ...and by this much more than the lane where it is held
         pad:0.1,          // z gap between the side of the foot and the ball where the man stands before the drag (u): small, so it is pushed, not hit
         dragV:15,         // slide speed of the drag (u/s): the ball leaves along the row at about this, and the man has to catch it up before it leaves his reach
         ramp:0.15,        // the slide builds up to dragV over this long (s): higher = a softer first touch
         dragT:0.7,        // the drag is given this long (s)
         lose:2.5,         // ...and ends early once the ball has run this far ahead of the foot (u)
         sep:10,           // while the leg goes back the rod slides on this much slower than the ball (u/s): the gap opens without the man falling far behind
         lift:-1.15,       // rod-local angle the leg turns back to: further back = a faster swing
         upTol:0.15,       // the leg is back once within this of lift (rad)
         backT:0.3,        // ...given this long (s)
         guard:true,       // the back guard holds the lift short of a ball it would hit (false = the leg turns back whatever it meets)
         lead:0.03,        // the man lines up on where the ball will be this long ahead (s)
         alignZ:0.6,       // ...and fires once within this of that spot (u), the aim offset included (swings.shoot.aim)
         open:1.0,         // the shot fires on a lane clearing the blockers by this (kickShotPlan's clr, or ai.lanes.clear, the higher)
         overT:0.5,        // the slide onto the ball is given this long to find the shot (s); then the ball is left to the side catch
         abortT:3.0,       // the whole move (s)
         cd:2.0            // a rod that has played one does not again for this long (s)
      },
      // tictac: a held ball with no shot open is bounced between two neighbouring men squared on its depth, reading the rows each way; a lane open commits a strike
      tictac:{
         on:true,
         roles:['ATT','MID','DEF'],   // the rods that work a ball between two men (the keeper has one); a MID's men are 11.9 apart, so it is worked slower (byRole)
         share:0.65,        // share of the held balls that start one
         first:true,       // a held ball with no shot open is worked as a tic-tac before it is carried, tapped or passed (false = only when none of those has a lane)
         loose:true,       // a ball lying between two men with no shot open also starts one (hit.loose picks the moment; the same share chooses it over a plain hit)
         // roll: a ball rolling along the row is worked from where it is: the man it rolls to squares his foot onto it and slides into it
         roll:{
            on:true,
            under:false,   // true = only a ball no foot can come down on (under the rod); false = any ball along the row the side catch and the meet leave
            first:0.85,    // share of rolling balls played on as they come, before the side catch can pin them; 0 = the side catch first, as before
            every:0.3,     // s between draws of that share while a ball rolls
            minV:3.5,      // rolling at least this fast along the row (u/s; side.maxVX says what is along it); over deadV, or it is a ball that has died
            maxV:40,       // ...and no faster
            tMin:0.12      // at least this long (s) before it reaches the face it rolls to: the foot has to square up first
         },
         lerp:45,          // the leg's ease rate in a tic-tac (the player's pin is shots.pin.lerp): the AI's rod turns quicker, so a strike is committed later and the rows are read nearer the contact
         minHold:0.15,     // a pin is held this long before it may start one (s; catch.settleT is the longer wait)
         cd:0.3,           // a rod that has done one waits this long before the next (s)
         cdTime:1.0,       // ...and this long after one that ran out of time without a gap: the ball is played
         // the ball is worked inside the pin's windows (shots.pin.back..fwdFront), as deep as the foot squares onto it: about -4.4..4.4 at hit.fit 0.9 (hitAngle)
         offMin:-5.6,      // a rally in progress is over once the ball is off these depths
         offMax:6.4,
         room:6,          // free run between the two faces, ball allowed for, at least this (u)
         pace:0.9,         // share of the rod's top slide speed the face meets the ball at; the ball comes off at about this
         byRole:{          // what differs for another rod: a MID's men are 11.9 apart, so the ball crosses in about 0.2 s
            MID:{pace:0.9,room:5}
         },
         margin:0.05,      // the face touches the ball this far beyond footBox.z + BALL_R (u)
         homeV:8,          // waiting, the rod drifts at this speed (u/s) to where the pair is centred on the goal (0 = stays where it is)...
         lungeRoom:2.5,    // ...but never closer than this to the end of its slide, so the man the ball rolls to can slide into it (under a quarter of this left, the rally is handed over)
         lunge:0.06,       // the slide into the ball starts this long (s) before the planned contact, past the ramp
         meet:{t:0.5,v:12},  // a ball that would take longer than t (s) to reach the face is gone to: the face slides toward it so the gap closes at v (u/s); a slow ball dies on a wide row otherwise
         setup:{
            distance:[1.5,4], // sideways shifts to try (u), toward or away from the ball while the foot stays square
            speed:22,        // top speed (u/s), also limited by the ball's speed so the trailing man stays clear
            share:0.65,      // fastest shift as a share of the ball's sideways speed
            clear:0.4,       // room behind the ball before the shift starts (u)
            gain:0.8         // extra lane clearance needed to shift instead of playing from here (u)
         },
         minV:1.5,         // slower than this the ball is at rest between the men
         deadV:3,          // a ball this slow for deadT has died
         deadT:0.5,
         maxVX:60,          // |x speed| over this: it is off the row
         drift:1.0,        // the ball creeps off the depth the foot is squared on; handed to the side catch once it is this far off (u), unless the foot follows it (square)
         // square: between touches the foot is turned to the angle that squares it on the ball's depth now, so a ball that creeps along the face does not end the rally; it is let go when no angle fits
         square:{
            on:true,
            every:0.05,    // s between looks at the depth
            farT:0.28,     // the foot is turned only while the ball is at least this long (s) from both faces: a foot still turning at the contact hands the ball its forward speed
            step:0.12      // ...and by no more than this per look (rad)
         },
         // thru: a ball rolling to a man with another man beyond him is sometimes let through: the leg goes back as for a strike, the ball rolls under him, and the pair is then him and the next man
         thru:{
            on:true,
            roles:['ATT','MID'],   // a rod with a man beyond the one the ball is rolling to, and a free run to him (a DEF has two men, the keeper one)
            share:0.15,      // share of the ball's trips to a man that are let through, drawn as the ball sets off for the touch before
            slow:0.85,       // ...that touch is soft enough for the run below at this share of the quickest ball it allows (a MID's men are 11.9 apart: ~18 u/s, a still face)
            lead:0.3,        // decided this long (s) before the ball reaches his face...
            min:0.18,        // ...and not later than this (the leg needs to be back)
            run:0.3,         // free run from him to the next man's face, at least this long (s) at the ball's speed: the foot has to square up again
            minV:7,         // ...and a ball at least this quick: a slower one dies on its way to the next man
            past:3.9         // the foot squares up again once the ball is this far beyond his centre (his face is 3.3)
         },
         // soft: a still or barely sliding face sends the ball back slower, giving the next man more time to set up a strike or let-through
         soft:{
            on:true,
            share:{ATT:0.15,MID:0.1,DEF:0.15},   // share of touches played soft, drawn once a trip (a let-through sets up its own: a MID's are a third soft already)
            from:3,          // not before this many touches
            v:[14,22],       // the speed it is sent back at (u/s), drawn per touch; the slide that gives it is the foot box's (ttTouchU)
            room:true,       // a face with no slide left to go into the ball stands and bounces it (false = the rally is handed over, tt:room)...
            minOut:8         // ...if that still sends it back this fast (u/s)
         },
         maxTouch:20,      // handed to the side catch after this many touches...
         maxT:10.0,        // ...or this long (s; the dead-ball clock (deadball.stallT) restarts every time the ball roams more than deadball.moveEps)
         // strike: the ball leaves with the slide the man has at contact (tools/tt-soak.js ttStrikeScene: lateral 0.9 x the slide, forward ~130 u/s)
         strike:{
            on:true,
            w:[0,12,22,32],   // slides the man can arrive at, either way (u/s): 0 is the straight shot, the rest cuts
            look:0.04,        // s between looks at the lanes
            warm:3,           // the rows are read for a strike only once the ball has been touched this many times: the rally is established first
            tilt:0.12,         // time (s) for the leg to get back; the shot can be chosen later now that there is no return swing
            late:0.05,        // a strike is committed in the last this much (s) before the leg could no longer get back: the rows are read as late as they can be
            prep:0.5,         // the leg goes back for a strike when its best lane clears the blockers by this much more than swings.pinShot.open (the rows are read moving)
            guard:0.05,        // require clearance even if the defenders get this much longer (s) to close
            go:1.0,            // clearance needed to start the planned slide; a closure hands off to a side catch
            patient:3.0,      // a rally this old (s) starts to settle for less: prep, back and go fall...
            ease:1.5,          // ...by up to this much (z units) as it nears maxT, so a long rally takes the narrower gap; never past ai.lanes.clear
            drop:-0.5,        // ...and once on his way the strike is given up only if it clears by less than this (or ai.lanes.clear, the higher)
            pushMax:0.8,      // a slide with the ball is at most this share of its speed (the ball has to overtake the man)
            settle:0.02,      // the man is at speed this long before the swing (s)
            gap:0.4,          // the ball is this far short of the man's centre at contact (u)
            past:1.0,         // given up once it is this far beyond him
            tgtLead:1.0,      // an opposing rod's target is carried on at the pace it is moving, this share of the way over the time to the strike
            tolA:0.08,        // the leg is back once within this of the pose (rad)
            abortT:1.0        // whole strike (s)
         }
      },
      // fetch: a loose ball lying ahead with no shot is taken from above under a forward leg (clear, up, over, down); whatever the iq roll
      fetch:{
         on:true,
         roles:['ATT','MID','DEF'],
         near:3.2,        // ball at least this far ahead of the rod (out to shots.pin.fwdFront): nearer, the boot at rest already touches it
         maxV:3,          // slower than this (u/s): it is lying there
         bailV:6,         // a live fetch lets go once the ball is quicker than this
         clearPad:0.4,    // z clearance on top of footBox.z + BALL_R + clearMargin while the leg goes up
         upTol:0.12,      // the leg is up once it is within this of recv.lift.angle
         alignZ:0.5,      // the man is over the ball within this z...
         slideV:18,       // ...and sliding slower than this (the pin takes a ball only at a small speed relative to the rod)
         railV:0.5,       // the wall pin's carry infield lets go once the rod slides slower than this (u/s): the held ball leaves with that slide, toward the wall it rolls back onto it
         downT:0.7,       // the leg is given this long to take it
         abortT:4.0,      // the whole action (s)
         // ahead: a forward hold played with a swing: let go, slide off, the leg down at rest, slide back so the boot is behind it
         aheadMin:1.4,    // held further ahead than this (dir-relative x): nearer is under the leg, which retrieve re-pins from behind
         downA:0.15,      // the leg is down once it is this near rest (rad)
         downWait:0.9,    // ...or after this long (s)
         aheadT:4.5,      // the whole action (s)
         cd:2.0           // a rod that has played one does not fetch again for this long (s): the swing is next
      },
      // under: a slow ball under a forward leg the pin missed: the leg goes up and fetch takes it from 'over', or the man steps off it
      under:{
         on:true,
         minA:0.4,        // the leg is forward at least this (rad)
         maxV:6,          // ...over a ball slower than this (u/s)
         abortT:2.0,      // the lift, the step-off and the leg coming down beside it (s)
         retryT:2.0,      // a rod handed to fetch from here this recently steps off instead (its pin from above failed)
         cd:1.0           // not picked again for this long after it ends (s)
      },
      // the carry: scan ball z's the man can reach for the best way forward (ATT: the straight line to goal; the rest: the gap past the row in front)
      settleT:0.2,        // hold still this long after the catch (s)
      holdT:3.0,          // past this a pass needs no edge over the shot, and the hold is worked (late) (s, keep under deadball.stallT)
      // late: a hold past holdT plays a move that works the ball instead of waiting on a lane
      late:{
         moves:true,      // the pull and the tic-tac are played whatever their draws (use / share), the tic-tac past its time-out cooldown
         shot:false,      // true = the old way: a still shot through any lane past ai.lanes.clear (fired into a man that closes it)
         stuckT:1.0       // a hold still unplayed this long past holdT shoots anyway (a forward hold: the snake or a re-seat); null = it waits for the whistle
      },
      // keep: a ball re-pinned by the rod that just lost it is the same possession (the pull's and the walk's tries, the draws, the hold's age carry on); played (a swing) ends it
      keep:{on:true, t:2.0, d:6},   // within t s of the last held step and d u of where it was held; off = every pin a fresh hold (the re-pin loop)
      slideMax:12,       // cumulative z travel from the catch
      samples:5,          // candidate ball z's scanned
      range:14,           // ...spanning at most this far either side of the ball
      centrePull:0.35,    // weight on getting central (a tie-break: the lane decides)
      travelCost:0.05,    // penalty per unit travelled
      flipGain:1.0,       // the z it already heads for is worth this much extra: it turns round only for something clearly better
      turnT:0.8,          // ...and only after it has been going that way this long (s); 0 = as soon as another z is better
      arrive:1.0,         // within this of the target z it holds and looks again
      reEval:0.1,         // seconds between target re-evaluations
      carryFirst:true,    // a carry or a tap to a better z goes before a pass from any pin; false = only from a forward pin
      // open: way forward open, a listed rod passes when its best mate scores above k x the clearance + b (an unlisted one shoots); push:false = it stops before playing
      open:{
         GK:{k:0, b:-9, push:false},
         DEF:{k:0, b:-9, push:false},
         MID:{k:1, b:4}
      },
      fireV:6,            // a still shot needs the rod slower than this (u/s)
      // push: the shot fired while sliding. The ball keeps carryOut of the slide and the boot keeps its speed through the swing, so it leaves at an angle toward the slide
      push:{
         on:true,
         minV:12,         // slide at or above this is a push; between fireV and this nothing is judged, the rod settles
         room:3,          // slide left to carry on through the swing
         lead:0.3,        // how far ahead (s of slide) the strike gate is told the boot is going
         // play: the pull: the ball taken wide (the sell), burst back toward the middle and shot on the move at the near post
         play:{
            on:true,
            roles:['ATT', 'MID'],
            use:{rookie:0.3, pro:{ATT:1, MID:0.6}, legend:{ATT:1, MID:0.8}},   // share of back-pinned holds played this way, drawn once a hold (a number or by role; [red, blue] for duels)
            fake:{rookie:0.5, pro:0.7, legend:0.85},  // ...of those already wide, the share that sell wider first (a narrower ball always goes wide first)
            wide:11,       // the ball must get at least this far from the middle (u): nearer, a push at minV already lands past the near post's band
            sellD:5,       // a fake goes this much wider (u)
            sellT:0.4,     // the sell's time limit (s)
            post:[7,9.6],  // the pull fires when the line it leaves on reaches the goal this far from the middle on the ball's own side (u)
            aim:8.5,       // ...the burst holds the slide that lands it here
            clear:{ATT:-2, MID:0},   // ...unless a man stands this far inside that line (swings.pinShot.open is the still shot's); the ATT beats a keeper leading the ball, a MID's line crosses field rows
            burst:1.0,     // the burst: x the rod's top speed while it holds the ball (a carry is shots.pin.carry)
            acc:1.5,       // ...and x its acceleration
            burstT:0.5,    // the burst's time limit (s)
            tries:2,       // plays a hold may make before the ordinary carry
            fwd:['ATT'],   // roles that also pull a forward hold the snake shoots, fired as the snake on the burst ([] = back pins only; [[red], [blue]] for duels)
            fwdMinV:6      // ...fired at this slide or faster (the snake carries any slide; a push needs push.minV)
         }
      },
      // snake: a shot from a ball held under a forward leg is the snake (swings.snake), the slide carried through; off = the ball is let go and re-pinned from behind for the pin shot (reseat)
      snake:{
         on:true,
         roles:['ATT', 'MID'],   // a DEF snake is a clearance into the row in front
         use:{rookie:0.4, pro:0.8, legend:1},   // share of forward holds that shoot with it (drawn once a hold); the rest re-seat as before
         // the depths it shoots from are the forward pin's, shots.pin.fwdBack..fwdFront: the foot comes round onto the ball from behind
         lateClear:0.6,    // after catch.holdT, take a narrower lane that still clears the projected defenders
         samples:17,      // lateral positions to try when carrying a covered snake
         brake:false,     // true = fired standing only (catch.recv.fwdBrake), like a re-seat; false = the slide carried through
         follow:0.042     // extra lateral coverage per u/s of slide for defenders tracking the ball
      },
      // recv: the rod a pass is aimed at holds a forward pin pose while it is in flight, so the ball is pinned where the front pin holds it
      recv:{
         on:true,           // false = a pass is received as before (the behind-catch, or a block)
         roles:['DEF','MID','ATT'],
         angle:0.95,         // rod-local pose, + forward: a ball from behind rolls under the man and stops under his forward foot, about 4.85 ahead of the rod
         pad:0.9,           // seconds beyond the flight before it gives up
         grace:0.35,        // the pass swing meets the ball ~0.15-0.3 s after it starts: until then there is no flight to read and the last touch is not the pass's
         liftT:0.14,        // a ball this many seconds from arriving is not let through: the lift takes this long, and started later it goes across the ball
         // ready: before the pass. A holder that is looking at passing gets the mates it could pass to ready, and a pin pass waits a moment for its receiver
         ready:{
            on:true,        // false = a rod only gets its pose once the pass is struck
            possession:true, // the team has the ball behind a rod (slow, within pass range) and the rod is ready for it, not left raised; false = only a rod a holder is looking at passing to
            maxBall:95,      // ...at most this fast (u/s; 0 = any): quicker is a clearance or a shot; an armed pass is received at any speed
            awayV:80,        // ...whatever its speed (a pass is pinged fast: the pose is for taking a fast ball), unless it runs away from the rod toward the team's own goal faster than this (u/s)
            trackV:15,       // a ready rod follows a ball coming at it from behind this fast (u/s), not the lane: an unarmed pass, a clearance, the keeper's kick
            feet:true,       // ...also a ball lying in reach of one of the team's rods that the other team touched last (it is the team's to play); false = only a ball the team touched last
            ownBack:-5.0,    // ...reach: this far behind a rod's heel (dir-relative x)...
            ownFront:6.3,    // ...and this far in front of its foot
            reach:75,        // ...and the rod is this far or less ahead of the ball (every rod of the team ahead of it, not only the ones a pass could reach)
            reachT:0.5,      // the time a ready rod is given to get a man onto the lane (s): it is not in a hurry
            cd:0.3,          // a rod that could not get onto the lane waits this long before it is readied again (s)
            release:0.6,     // after a kick that is not a pass, the mates ahead stay down this long (s) while it goes through
            hold:0.5,        // a mate stays ready this long after the holder last looked at him (s)
            arrive:0.2,      // a ready rod with a ball running at it (trackV) stays ready this much longer, every step it does
            wait:0.45,       // the longest a holder waits for its receiver (s), and the time the man is given to get onto the lane
            tol:0.12,        // ready = the pose within this of its angle (rad)...
            zTol:1.0         // ...and the man within this of the lane (the pin takes a ball about 1 off his centre)
         },
         carry:0.85,         // a ball held under a forward leg is carried at this share of the pin's carry speed: it is the AI working the ball along the row, not running it end to end
         settleT:0.3,       // a ball held under a forward leg is held at least this long before anything is done with it (s): it is the AI looking for a lane
         walk:{
            minMove:4,    // minimum carry distance when there is no open lane at the destination
            centreGain:5, // a covered handoff must move the ball at least this far closer to the middle
            laneGain:2,   // ...or gain this much clearance at a playable position
            reach:8,      // look this far sideways when no shot, pass or handoff is available
            tries:3,      // short carries to draw the defender before the hold has to find an outlet
            turnT:0.5     // commit to a carry before reversing or probing again
         },
         fwdMin:0.15,       // held under a leg tilted forward more than this (rad), a swing play is not made from the pin: the ball is let go and retrieve re-pins it from behind
         fwdBrake:true,     // ...and not while the rod slides faster than catch.fireV: the carry arrives and stops first, so the ball is let go at rest, not rolling away
         // lift: the ball under a forward leg is flush against it and behind the boot, so letting go in place and sliding drags it off and knocks it back. The leg turns up and forward instead and the pin lets go by itself
         lift:{
            on:true,        // false = let go where it sits (the old re-seat and tap)
            angle:1.3,      // rod-local angle the leg turns to: forward and up, nothing of it is near a ball behind the rod
            done:1.0,       // lifted once the leg is this far forward (rad)
            restV:6,        // a re-seat waits for the slide to fall under this (u/s), so the ball is let go at rest
            abortT:0.6,     // give up and let go in place after this long (s)
            know:0.5        // after a re-seat retrieve reads the real ball for this long (s): the delayed view still shows it carried
         },
         // take: a ball that is not a pass held under a forward leg too (side catch, meet, from behind), unless a shot is open where it arrives
         take:{
            on:true,
            roles:['ATT','MID','DEF'],
            share:0.8,      // share of the balls that could be taken forward that are
            // behind: a ball coming up from the rod behind (not a pass: that is the receiving pose already) is held in the receiving pose too, where it used to be stopped at the heel for retrieve to re-pin
            behind:{
               on:true,
               stop:0.4     // where it rests, behind the rod (the receiving pose's own place)
            },
            thru:{
               on:false,    // a ball from upfield let through under the raised leg (off: the leg came down at -0.8, under the rod, where no foot reaches)
               minV:5,      // closing speed of a ball let through (u/s): slower is too long coming, quicker than the pin can hold under the leg
               maxV:90,
               maxVZ:38,     // ...and sideways no quicker than this: the pin holds a ball only when its speed against the rod's is under shots.pin.capV
               near:8,      // at least this far upfield (the leg goes up and forward through the space ahead of the rod, and would strike a nearer ball)
               far:14,      // ...and no further: beyond that it is at the feet of the rod in front, which stops or kicks it
               catchRel:-0.8,   // the leg lands when the ball is this far behind the rod (where a ball from behind rests under it)
               dropT:0.14,  // the leg takes this long to come down onto it (s)
               past:2.5,    // done once it has rolled this far beyond that
               abortT:2.0
            }
         },
         // tap: send the ball to a neighbouring man with a lane or a better position
         tap:{
            on:true,
            first:true,    // true = a neighbour with an open lane goes before a carry; false = the carry goes first and the tap is for when it finds nothing
            open:false,     // ...also when the lane is open where the ball is (a shot is then a re-seat)
            // work: a forward hold with no shot, carry or pass rolls the ball to the neighbour's forward foot anyway (tic-tac can't square a foot past ~4.4 ahead, a received ball sits at 4.85)
            work:{
               on:true,
               share:{rookie:0.3, pro:0.6, legend:0.7},   // share of forward holds that roll it before the walk (drawn once a hold); a late hold always does
               wait:0.5,      // held at least this long first (s; recv.settleT is the look for a lane)
               chain:3        // work taps on one possession; higher = longer rallies along the row
            }
         },
         maxY:3.5,          // a ball this high is through over the pin: a pass hops off the boot (y 2.2), and the pin takes a ball under BALL_R + yTol (2.5)
         rest:0.12          // a pass the leg has stopped dead lies against it and the pin takes it on the next step: the pose is held this long for it (s)
      },
      // steer: a pass from a pin slides through the swing and the soft swing turns the slide into heading (the same from a standing rod, a carried ball or a released one)
      steer:{
         on:true,         // false = a pass from a pin is made standing
         standing:0.30,   // a pass from a standing rod leaves on this heading toward its target (rad); also the pass's aim cone when ai.aimCone is on
         ownGoal:14,      // no run-up pass this close to our own goal line
         // free: the run-up pass: back off to the far side of a slow ball ahead, slide at it, fire on the step whose predicted launch lands on the mate
         free:{
            on:true,         // false = a free pass is kicked where the rod stands, whatever lane it was judged on
            relMin:3.0,      // the ball is at least this far ahead of the rod (nearer, the foot's side drags it and the heading is erratic)
            relMax:5.0,      // ...and no further (past it the pass swing does not reach)
            maxBall:20,       // ...and slower than this (u/s); the run takes ~0.5 s
            standing:0.12,   // a pass this close to straight (rad) is kicked as it stands
            fireMax:0.8,        // given up once the man is predicted this far past the ball when the boot arrives (units)
            back:1.5,        // run-up beyond what the speed's own acceleration needs (units)
            land:0.5,        // fire on the step whose predicted launch (kickLaunch + the pass assist) crosses the mate within this (units)
            reach:[[0.9,0.68],[2,0.449],[10,0.145]],   // ball mass -> heading (rad) the swing's off-centre contact can put on it at the slowest run, before the assist (plReach in tools/passlane-soak.js; re-measure when a mass or the pass swing changes)
            thMax:0.57,      // never planned steeper than this (rad): a receiver holds few passes past 0.6
            vMin:8, vStep:3, // slowest slide worth a run, and the step the feasibility search takes down from the top speed
            settle:0.5, settleV:10,   // backed off when within settle units of the start at under settleV u/s
            thTol:0.12,      // the mate is looked at again once a launch is predicted (he slides during the run): he must still be within this of the planned heading (rad), with a clear lane, or it is given up
            abortT:1.5,      // the whole run, s
            cd:0.6           // s before another run after one ends without a pass
         }
      },
      cd:0.9              // re-entry lockout after the action ends (s)
   },
   // Evade: slide the men away from a slow ball stuck behind them so play can restart.
   evade:{
      on:true,
      vz:1,               // ball z-speed above this decides the escape direction (never 0); the held-forward evade's too
      maxSpeed:35,        // only evade balls slower than this
      maxApproach:4,      // ball must not be closing on the rod faster than this
      abortT:3.0,         // give up after this long (s, keep under deadball.stallT)
      cd:0.8,             // re-entry lockout after an evade ends (s)
      behindDead:1.6      // ball must be at least this far behind the rod for evade to fire
   },
   // clear lane: step out of the way for a teammate rod behind us about to clear the ball forward
   clearLane:{
      on:true,
      roles:['DEF'],      // rows that make way (add 'MID' to extend it up the pitch)
      zPad:0,             // widen the handler's z-slide band the ball must be inside
      behind:-6.0,        // ball must be at least this far behind us to enter (dir-rel x)
      nearBall:16,        // …and no further behind than this
      mateBack:6.0,       // the handling mate must be at least this far behind us in x
      mateReach:14.0,     // …and within this x-distance of the ball
      laneMargin:1.0,     // extra z clearance beyond footBox.z + BALL_R when stepping aside
      throughV:12,        // ball closing faster than this counts as struck
      release:-5.8,       // hand back to the normal path once the ball reaches this (dir-rel x)
      passed:1.0,         // …but a struck ball holds the lane open until it is this far past us
      abortT:3.4,         // never sit out of the lane longer than this (s)
      cd:0.35             // re-entry lockout after the action ends (s)
   },

   // dead-ball push: with the whistle this close a rod with the ball at its feet stops deliberating and plays it
   force:{
      on:true,
      left:0.7,           // real seconds left on the dead-ball clock when it kicks in
      reseatLeft:1.6,     // a covered forward pin needs time to release and get the boot behind the ball
      tapLeft:1.6,        // ...and before that it rolls the ball to the next man (catch.recv.tap.work), which restarts the clock; lower = more blind snakes and re-seats
      align:3.5           // a forced swing counts as lined up within this z gap (u); a ball resting on the boot sits just past footBox.z + ballR (3.25)
   },

   // --- goal targeting (the plain shot's own aim: swings.shoot.aim) ---
   aimGoalZ:0.85,                              // aim within ±this fraction of goalHalf
   // gap aiming: accurate rods steer at the widest open lane
   gapAim:{
      gap:true,           // master toggle
      samples:5,         // lanes sampled across the mouth
      blockR:2.6,         // z half-width an opposing man blocks
      minAhead:2          // an opposing rod must be this far ahead of the ball to block
   },
   // what a swing can deliver: only lanes inside that cone of the straight line count as shots or passes
   aimCone:{
      on:false,           // false = every lane across the mouth and every mate ahead counts, wherever the swing sends it
      shot:null           // slack added to the assist's cap for a shot (rad); null = shots are not limited
   },
   // Defensive positioning: GK and DEF sit on the ball→own-goal line.
   defend:{
      on:true,
      engage:15.5,         // only line-block while the ball is at least this far in front
      lineBias:1,       // 1 = sit exactly on the line; 0 = track ball z
      dumbBias:0.45       // fraction of that a low-iq rod commits
   },
   // goal cover: the keeper's and DEF's shadows (the goal line each body hides) fitted for the smallest, evenest gaps
   cover:{
      on:true,            // false = both sit on the ball→goal line (defend above)
      mouth:0.98,          // fraction of goalHalf that counts as open mouth (the ball's width keeps it off the posts)
      tMin:0.35,          // a man nearer the ball than this fraction of the way to goal is shaded as if this far out (close up, the ball can be sidestepped)
      nomAhead:25,        // ball behind the defence: assume the shot comes from this far in front of the DEF (a turnover, then a shot from their ATT or MID rod)
      nomZ:0.8,           // …at this fraction of the ball's z
      defAhead:8,         // the DEF covers a ball at least this far in front of it (u; an ATT's hold sits 11-16 ahead); nearer, it plays the ball and the keeper covers alone
      blend:4,            // the shot point moves from that assumed one to the real ball over this many units short of defAhead (a ball the DEF covers is always the real shot point)
      shotV:[15,35],      // …and a ball heading for the goal at this speed range (u/s) is a real shot whatever its x: the assumed point fades out
      mix:1,              // 0 = the old ball-to-goal line, 1 = the full split; in between stands that share of the way off the line
      playReach:5,        // the keeper, while the DEF plays the ball, stays this near the old line (u): it only steps off a DEF it would stack behind
      gkWide:6,           // a ball this far beyond the keeper's slide (u) is out of its reach: the keeper covers the goal instead of chasing it, the DEF takes the ball
      gkFollow:0.15,      // a shot going in (shotV): share of the way from the cover answer to where the keeper reads it will cross; 0 = the cover answer
      gkPost:2,           // …faded out as that read goes this far (u) past the post
      reachMax:40,        // furthest a rod may stand from the ball-to-goal line when nothing is coming (u)
      speedMul:0.7,       // share of the difficulty's slide speed a rod can count on (it has to get going)
      slack:0.12,         // time a rod wants in hand before the ball arrives (s)
      vFloor:15,          // ball speed assumed when it is slower than this (u/s): a loose ball can be anywhere in a second
      overlap:0.6,        // cost per unit of mouth two shadows cover twice: tied gaps resolve to side by side, not stacked
      travel:0.7,         // cost per unit of slide: ties keep their side, so the pair doesn't flip
      dumbBias:{rookie:0.7,pro:0.9,legend:1},   // fraction of its slot a low-iq rod commits, by difficulty (the rest tracks the ball's z)
      // the keeper's and DEF's eyes on the ball's z: a ball the attacker carries sideways is shadowed, not seen through the reaction smoothing
      track:{
         on:true,          // false = the cover reads the ball through the reaction smoothing like every other rod
         inc:false,        // a ball already coming at the rod is read this way too (false = only a ball that is not: held, carried, rolling along the row)
         react:0.35,       // share of the difficulty's react smoothing the covering rods see the ball's z through
         lead:0.5,           // share of the lag that leaves (reaction delay + that smoothing) they stand ahead of a moving ball, x the difficulty's pred
         flight:0.5,         // …plus where a shot fired now would cross their rod (0 = where the ball is: the cover's shadows already take every angle from it)
         shotV:110,        // speed that flight is timed at (u/s)
         carry:0.65        // share of the ball's sideways speed a shot keeps
      },
      // the short line: ball to the nearest point of the mouth (straight ahead from between the posts, the near post from wide); the keeper or the DEF always stands on it, the other takes the next lane
      short:{
         on:true,          // false = the fits cover the mouth evenly and may leave the short line open
         tol:1.0,          // a man this near the line (u) holds it: room left for the jostle
         read:1,           // cost per u past tol in the holder read, against a goal chance of 1 (higher = harder rule)
         commit:true,      // a rod fitted against a held ball stands on its fit whatever its iq roll (false = a low-iq rod commits only dumbBias of it); [red, blue] for a duel
         cover:40,         // the same in the cover fit, against its squared open gaps (u²); 0 = off; a busy or human mate never holds it for the rod being fitted
         swap:12,          // cost of handing the line to the other rod of the pair (u²): the holder keeps it unless the swap gains this much
         side:40,          // cost of the line holder's mate crossing to its other side (u²): stops the keeper wig-wagging behind a DEF on the line as the ball crosses the middle
         back:2            // the keeper steps onto the line whenever the DEF's man really stands further than this off it (u; a shot within blockR 2.6 still hits him)
      },
      slide:1.6,          // the keeper's and DEF's slide speed and acceleration while covering, x the difficulty's (a player carries the ball at 64 u/s)
      grid:2,             // search step (u), halved down to refine
      refine:0.25,
      every:0.04          // re-solve cadence (s)
   },
   // rod view: the other team's rods seen as they were rt ago (x k), carried on toward where they were heading
   rodView:{
      on:true,           // shipped off (the late reader lost every duel); [red, blue] for a duel (the team that reads)
      k:0.1,                // share of rt the view lags
      lead:0.2              // share of that lag a seen slide is carried on for, never past the target it was heading for then
   },
   // strike reaction: after an opponent's hit the AI sees the ball where it was heading before it, for the difficulty's rt (x the reaction stat)
   jolt:{
      on:false,            // false = the ball is seen through the plain reaction delay only; [red, blue] for a duel
      v:35                // a rod contact that changes the ball's speed by more than this in one step is a strike (u/s)
   },
   // Reading the holder: the keeper and DEF stand against the shots a held ball can become, not against the ball (a shot beats any reaction)
   read:{
      on:false,            // false = the cover fits against the ball where it is; [red, blue] for a duel
      hold:{
         roles:['ATT','MID'],   // opposing rows whose held ball is read
         vx:12,           // a ball slower than this along the table (u/s)…
         rel:[-1.5,4],    // …this far ahead of an opposing rod (u, its direction) is held
         minT:0.12,       // held this long before it is read (s): a deflection is not a hold
         grace:0.1        // a hold lost from view for less than this stays read (s)
      },
      defAhead:8,         // the DEF is fitted against a hold at least this far in front of it (u; an ATT's hold sits 11-16 ahead, under defend.engage); nearer, it plays the ball
      moves:[-6,-3,0,3,6],          // where the holder may strike from, from the ball's z (u): pulls and pushes
      moveP:[0.14,0.16,0.4,0.16,0.14],   // prior weight of each
      moveTol:1.1,        // a strike within this of the hold's z counts as straight in the memory (u)
      targets:7,          // aim points across the mouth
      tzP:[1.3,1,0.8,0.6,0.8,1,1.3],     // prior weight of each: shooters go for the posts
      aim:0.8,            // the aim points span this share of goalHalf
      onGoal:1.15,        // a shot whose line misses the mouth by more than this share of goalHalf is not learned
      shotV:20,           // a ball leaving a hold toward our goal faster than this is a shot (u/s)
      soft:0.6,           // a line this close to a man's block edge is half blocked (u)
      minAhead:2,         // a row must be this far past the ball to stand in a shot
      travel:0.012,       // cost per unit of slide, against a goal chance of 1
      grid:1.5, refine:0.25,        // search step (u), halved down to refine
      every:0.04,         // re-solve cadence (s)
      // what the team learns of the opponent's shots over a match: aim bins, strike side, hold time
      mem:{
         bins:5,          // aim bins across the mouth
         prior:1.5,       // pseudo-shots per bin before anything is seen
         decay:0.97,      // each shot scales the old counts by this
         use:{rookie:0.2,pro:0.7,legend:1}   // how far each difficulty leans on what it learned
      },
      // the jostle: against a held ball the keeper and DEF never stand still; each slides to a fresh spot near its fit, drawn among spots that cover nearly as well
      jostle:{
         on:true,            // false = they stand on the fit; [red, blue] for a duel
         roles:['ATT', 'MID'],      // holds by these opposing rows are jostled against
         amp:{rookie:0.8,pro:1.2,legend:1.50},     // furthest a spot may be from the fit (u)
         every:{rookie:[0.25,2.5],pro:[0.15,2.35],legend:[0.12,2.3]},   // seconds between fresh spots
         step:0.5,           // a fresh spot is at least this far from the last (u)
         n:7,                // spots tried across the fit ± amp
         slack:0.01          // goal chance a spot gives away over the best spot tried for its weight to fall to 1/e (higher = wider, less careful moves)
      },
      // the tell: a swing starting, or the ball sliding fast; seen after the difficulty's rt
      tell:{
         w:6,             // holder rod turning faster than this (rad/s)
         vz:20            // ball sliding faster than this (u/s)
      },
      // bait: leave the opponent's favourite lane open, then close it as they shoot (lost AI duels)
      bait:{
         p:{rookie:0,pro:0,legend:0},        // chance per hold
         leave:0,      // weight left on the bait lane while baiting
         take:4,          // weight on it once the defence jumps
         at:[0.6,0.95],   // jump at this share of the opponent's usual hold time…
         t0:0.9,          // …taken as this before any shot is seen (s)
         hold:0.6         // the jump holds this long, then the defence settles (s)
      }
   },

   swingFromA:0.85,    // no AI pass or shot from a leg further forward than this over a ball under it (the drop would sweep it back: catch.under takes it); higher = swings from deeper poses

   // Strike gate: replay the swing curve and refuse an aimed shot the boot can't reach.
   strikeGate:{
      on:true,
      samples:9,                // arc samples across the contact window
      lead:0.05, lag:0.02,      // widen the sampled window this far either side of the power window (s); the pin shot has no wind-up, so its boot is on the ball before the window opens
      pad:0.2,                  // slack on footBoxReach, to cover the gap between arc samples
      faceDot:0.25,             // how forward the contact normal must be (kills side-of-boot clips)
      zFrac:0.5,                // ball must be within this fraction of the boot's z half-reach
      maxBallSpeed:90,          // above this the ball is too fast to place with a soft aimed swing
      slideLead:true,           // predict the men's continuing slide across the swing
      groundY:0.05,             // ball counts as rolling within this of the floor
      useReal:true,             // run the geometry on the true ball, not the rod's delayed view
      faceOnContact:true        // re-test at contact; refuse pass aim-assist on a graze or leg hit
   },

   // lane look (shipped off): shot lanes (laneObs, fwdClr) read each opposing row where it is heading (target, top speed, flight + wind-up), widened by part of its reach; off = offset + vz x flight
   laneLook:{
      on:true,       // [red, blue] for a duel
      mode:'aim',     // 'all' = every shot lane; 'aim' = only which lane a plain kick aims at (whether it shoots is judged as before)
      windup:0.05,    // s from the swing's start to the boot meeting the ball, added to the flight
      lat:0.05,       // s the row needs to see the shot before it reacts
      reach:0.25      // share of its top speed over the rest of the time the lane is widened by (0 = where it is heading only)
   },
   // lane gate: no plain kick, late pin shot or tic-tac strike leaves into an opposing man (passes and snakes keep their own margins; ai.force is exempt)
   lanes:{
      on:true,
      roles:['GK','DEF','MID','ATT'],  // the keeper still clears (it has no catch)
      clear:0.8                     // least clearance (z past gapAim.blockR, the rows read at swings.shoot.v) a kick may leave through
   },

   // kick worth: a plain kick (not a pass) waits while keeping the ball is worth more, the man down on it; off = every kick the lane gate allows fires at once
   kickWorth:{
      on:true,
      roles:['GK','DEF','MID','ATT'],  // a lane past swings.shoot.open always shoots
      ctrlV:30,           // a ball this fast (u/s, real ball) can't be kept: kick it; lower = more first-time kicks
      threat:20,          // a ball heading for our own goal faster than this (u/s) is kicked
      oppX:3.5,           // an opposing rod this near the ball in x contests it: kick
      wait:{rookie:0.4,pro:0.8,legend:1.2}, // longest a rod holds its kick on one ball (s), then it plays it; higher = more patient
      dumb:0.5,           // a rod whose iq roll failed waits this share of it
      gap:0.15            // a hold broken for longer than this (s) starts the wait over
   },

   // wall play: an end man can't reach a wall ball, so a forward strike off one bends into the rod's aim
   wallPlay:{
      on:true,
      gap:2.5,            // ball-to-wall gap under which a strike counts (pinned = 0; an end man's reach leaves 2.1)
      minAng:0.28,        // infield heading floor off the wall (rad, ~16°)
      maxAng:0.52,        // …and ceiling when aiming at the rod's target (rad, ~30°)
      minW:4,             // the boot must be swinging forward at least this fast (rad/s)
      minVX:10            // …and the ball leaving forward at least this fast (u/s); a swing only, player and AI alike (collideRod)
   },
   slowSpeed:35,                              // ball speed under this counts as a dead ball
   cdSlow:[0.5,1.5], cdFast:[0.3,0.75],       // kick cooldown random range, slow / fast ball (× DIFFS.cd)
   errEvery:[50.7,100.],                        // how often a fresh wandering aim-error target is rolled (s)

   // --- active rods + anti-jitter ---------------------------------------
   hands:4,                                   // rods per team the AI moves at once (not a cap on human seats)
   pairCommit:0.3,                            // min seconds a rod stays active before it can be swapped
   manHyst:3.2,                               // z-units a different man must beat the current one by to steal aim
   retargetDead:0.01,                          // z the desired slide must differ by before re-aiming
   errLerp:7.0,                               // rate the wandering aim error drifts to its new target (per s)
   slideAccel:600,                            // AI rod slide acceleration cap (u/s²), × the difficulty's acc
   // --- slide: how an AI rod moves onto its target ---
   slide:{
      brake:true,         // brake in time to stop on the target and follow a moving one; false = the old full-speed run that overshoots and comes back (~2 u at pro speed); [red, blue] for an A/B
      roles:['GK','DEF','MID','ATT'], // rods that brake
      diffs:['pro','legend'],         // ...on these difficulties (a rookie still runs past and comes back)
      strike:{roles:['ATT'],rel:[-2,8]}, // ...except these with the ball (as the AI sees it, dir-relative x) this near: the old run, whose overshoot carries slide through the strike
      ffLerp:20,          // rate the target's own motion is read at (per s); lower = smoother, laggier following (never fed past the target's speed now)
      cmdTol:2            // a target within a step that moved with the rod (to this, u/s) is a slide speed asked for (target = offset + v·dt): driven as given
   },
   // --- hand: an AI rod moves as a hand aims a move (rods.js handSlide / handAng, ai.js handArc); on:false = slide.brake and the eased poses ---
   hand:{
      on:true,
      diffs:['rookie','pro','legend'],   // difficulties that move this way
      slide:{
         on:false,           // aimed slide moves: speed rises, peaks halfway, lands at rest (no run past and back); off: on, its stop-start tracking of a moving ball left men beside it (decide-soak, pro: goals 1.83 vs 1.58, dead balls 1.67 vs 1.17, ATT slide near the ball 7.7 vs 13.7 u/s)
         a:{rookie:0.09, pro:0.065, legend:0.05},    // a move's base time (s, Fitts' law); lower = snappier
         b:{rookie:0.05, pro:0.04, legend:0.035},    // ...plus this per doubling of distance over w
         w:0.5,              // the target width the move time is read against (u)
         accK:1.4,           // peak acceleration a move may plan, × ai.slideAccel (stats and stamina on top)
         accCap:2,           // the step's change of slide speed is held under this × the planned peak (a replan from a fast slide)
         err:{rookie:0.12, pro:0.05, legend:0.025},  // landing miss (sd) per u of move; higher = less accurate
         errMax:2.5,         // largest landing miss (u)
         commit:{rookie:0.6, pro:0.4, legend:0.3},   // the wanted spot must move this far (u) off the one aimed at before the hand re-aims...
         confirm:0.5,        // ...and its smoothed copy (fixLerp) this share of that; higher = a jittery spot re-aims less, a real move a little later
         fix:{rookie:0.3, pro:0.18, legend:0.1},     // landed further than this (u) off the wanted spot: a correcting move...
         fixT:{rookie:0.18, pro:0.1, legend:0.06},   // ...after this long (s)
         fixLerp:6,          // rate the wanted spot is smoothed at for that test (per s); lower = jitter in it is a miss less often
         follow:6,           // a wanted spot moving faster than this (u/s) is followed: the move lands moving with it, no miss drawn
         followLerp:10       // rate the wanted spot's motion is read at (per s)
      },
      leg:{
         on:true,            // AI raises, drops, lifts and pin poses turn on the same curve instead of an ease
         k:2.4,              // a 1 rad turn takes k / the pose's ease rate (s); higher = slower
         dRef:1,             // ...scaled by sqrt(turn / dRef)...
         minK:0.5, maxK:1.3, // ...within these shares
         replan:0.01,        // a pose target moving more than this (rad) re-aims the turn from where the leg is
         skip:['tictac']     // catch phases still eased the old way (the tic-tac's timing was measured on it)
      },
      arc:{
         on:true,            // fetch / retrieve / ahead: the slide and the leg overlap instead of taking turns
         lane:0.15,          // while the leg is not yet up, the man slides toward the ball but stops this far (u) outside its lane
         dropZ:0.8,          // the leg starts down while the man is still this far (u) off the ball...
         lead:{rookie:0.03, pro:0.07, legend:0.1},   // ...once his slide lands within this long (s); higher = more overlap
         slideV:2            // a retrieve's lowering may start at this × retrieve.slideV
      }
   },
   // --- calm: a rod the play is far from stands its ground instead of chasing the ball's z (plain alignment, goal cover, ready for a team ball) ---
   calm:{
      on:true,            // false = every rod tracks the ball's z at full speed wherever the ball is
      ahead:[44,62],      // ball this far ahead of the rod (u, dir-relative): tracked fully at the first, fully calm from the second
      guard:[70,90],      // ...for the keeper and DEF while the other team has it: a MID holding it can shoot (null = ahead)
      own:[16,28],        // ...ahead and the rod's own team touched it last (nothing to block)
      behind:[14,26],     // ...behind it (the play has gone past the rod)
      t:[0.5,1.0],        // ...unless it is coming at the rod and gets there within the first (s); fully calm only past the second
      tau:0.5,            // a calm rod's wanted slide is smoothed over this long (s): a rally's back and forth averages out
      dead:2.5,           // ...and it sets off only once that is this far (u) from its target, then follows it until caught up
      settle:0.3,         // ...caught up = the smoothed slide within this (u) of the wanted one
      v:0.55,             // ...at this share of its slide speed and acceleration
      ready:true,         // a rod standing ready for a team ball (not a lane the holder looks at) is calm too; false = it keeps a man on the ball's z
      brake:true          // ...braking in time to stop on its target; false = it overshoots and comes back like a rod in play (~1.3 u at pro speed; in play the overshoot carries the slide through a strike)
   }
 },

  /* ---- 3D player models ----------------------------------------------- */
 playerModel:{
  default:'cyborg',
  // a figurine GLB is one sub-mesh per material (5), each its own shadow draw; `casterFrac` (CONFIG.render.shadow.quality) decides how many cast
  // figurine registry: add an entry and a .glb and it shows in Customize; teamParts = team-coloured materials, hairParts = hair swatch, mug = portrait, renderTop = head y in the tape render (see portrait below)
  // rodY = the model height (GLB units up from its origin, as Blender shows it) the rod passes through; scale then grows about the rod. Tune both with the Figurine Sizer (F4 in the menus, js/figedit.js)
  models:[
   // ROBOTS
   {id:'cyborg',name:'Cyborg',blurb:'Chrome-plated all-rounder',
      src:'assets/fuzeball_cyborg.glb',scale:0.92, rodY:8.63,
      mug:'assets/renders/render_cyborg_mugshot_arena_cutout.png',
      renderTop:64,
      teamParts:['kit_cyborg', 'kit_cyborg_visor'],
      hairParts:['kit_cyborg_hair'],
      explosionSrc:'assets/animations/cyborg_explosion.glb'
   },
   {id:'deltaborg',name:'Deltaborg',blurb:'Ruthless and fast',
      src:'assets/fuzeball_deltaborg.glb',scale:0.895, rodY:8.63,
      mug:'assets/renders/render_deltaborg_mugshot_arena_cutout.png',
      renderTop:41,
      teamParts:['kit_deltaborg'],hairParts:[],
      explosionSrc:'assets/animations/deltaborg_explosion.glb'
   },
   {id:'irnman',name:'Irnman',blurb:'Strong and relentless',
      src:'assets/fuzeball_irnman.glb',scale:0.89, rodY:8.63,
      mug:'assets/renders/render_irnman_mugshot_arena_cutout.png',
      renderTop:51,
      teamParts:['kit_irnman','kit_irnman_centre'],hairParts:[],
      explosionSrc:'assets/animations/irnman_explosion.glb'
   },
   {id:'mechaMan',name:'Mecha Man',blurb:'Logical and methodical',
      src:'assets/fuzeball_mechaman.glb',scale:0.9, rodY:8.63,
      mug:'assets/renders/render_mechaman_mugshot_arena_cutout.png',   
      renderTop:90,
      teamParts:['kit_mechaman_new'],hairParts:[],
      explosionSrc:'assets/animations/mechaman_explosion.glb'
   },
   
   // THINGS
   {id:'rocko',name:'Rocko',blurb:'Solid and unpredictable',
      src:'assets/fuzeball_rocko.glb',scale:0.895, rodY:8.63,
      mug:'assets/renders/render_rocko_mugshot_arena_cutout.png',   
      renderTop:33,
      teamParts:['kit_rocko' ],hairParts:['kit_rocko_hair'],
      explosionSrc:'assets/animations/rocko_explosion.glb'
   },

   // MEN
/*   {id:'manrichie',name:'Richie',blurb:'Ambitious and skilled',
      src:'assets/fuzeball_manRichie.glb',scale:0.865, rodY:8.63,
      mug:'assets/renders/render_richie_mugshot_arena_cutout.png',   
      renderTop:38,
      teamParts:['kit_richie'],hairParts:['kit_richie_hair'],
      explosionSrc:'assets/animations/richie_explosion.glb'
   }, */
   {id:'manDeano',name:'Deano',blurb:'Calm and clinical',
      src:'assets/fuzeball_manDeano.glb',scale:0.905, rodY:8.63,
      mug:'assets/renders/render_deano_mugshot_arena_cutout.png',
      renderTop:89,
      teamParts:['kit_deano'],hairParts:[],
      explosionSrc:'assets/animations/deano_explosion.glb'
   },
   {id:'manLeo',name:'Leo',blurb:'Calm and clinical',
      src:'assets/fuzeball_manLeo.glb',scale:0.905, rodY:8.63,
      mug:'assets/renders/render_leo_mugshot_arena_cutout.png',
      renderTop:109,
      teamParts:['kit_leo'],hairParts:['kit_leo_hair'],
      explosionSrc:'assets/animations/leo_explosion.glb'
   },
   {id:'manTank',name:'Tank',blurb:'Tough and relentless',
      src:'assets/fuzeball_manTank.glb',scale:0.89, rodY:8.63,
      mug:'assets/renders/render_tank_mugshot_arena_cutout.png',
      renderTop:140,
      teamParts:['kit_tank'],hairParts:['kit_tank_hair'],
      explosionSrc:'assets/animations/tank_explosion.glb'
   },

   // WOMEN
   {id:'womanMaria',name:'Maria',blurb:'Determined and strong',
      src:'assets/fuzeball_womanMaria.glb',scale:0.9, rodY:8.63,
      mug:'assets/renders/render_maria_mugshot_arena_cutout.png',   
      renderTop:70,
      teamParts:['kit_maria'],hairParts:['kit_maria_hair'],
      explosionSrc:'assets/animations/maria_explosion.glb'
   },
   {id:'womanSasha',name:'Sasha',blurb:'Cunning and quick',
      src:'assets/fuzeball_womanSasha.glb',scale:0.87, rodY:8.63,
      mug:'assets/renders/render_sasha_mugshot_arena_cutout.png',
      renderTop:136,
      teamParts:['kit_sasha'],hairParts:[],
      explosionSrc:'assets/animations/sasha_explosion.glb'
   },
   {id:'womanKimi',name:'Kimi',blurb:'Fierce and funny',
      src:'assets/fuzeball_womanKimi.glb',scale:0.89, rodY:8.63,
      mug:'assets/renders/render_kimi_mugshot_arena_cutout.png',   
      renderTop:85,
      teamParts:['kit_kimi'],hairParts:[ 'kit_kimi_hair' ],
      explosionSrc:'assets/animations/kimi_explosion.glb'   
      },
   {id:'womanSandy',name:'Sandy',blurb:'Cunning and quick',
      src:'assets/fuzeball_womanSandy.glb',scale:0.905, rodY:8.63,
      mug:'assets/renders/render_sandy_mugshot_arena_cutout.png',
      renderTop:90,
      teamParts:['kit_sandy'],hairParts:['kit_sandy_hair'],
      explosionSrc:'assets/animations/sandy_explosion.glb'
   },
/*   {id:'womanTalia',name:'Talia',blurb:'Witty and wise',
      src:'assets/fuzeball_womanTalia.glb',scale:0.9, rodY:8.63,
      mug:'assets/renders/render_talia_mugshot_arena_cutout.png',   
      renderTop:89,
      teamParts:['kit_talia', 'kit_talia_centre'],hairParts:[ 'kit_talia_hair' ],
      explosionSrc:'assets/animations/talia_explosion.glb'   
      }, */
   {id:'womanTanya',name:'Tanya',blurb:'Strong and fast',
      src:'assets/fuzeball_womanTanya.glb',scale:0.894, rodY:8.63,
      mug:'assets/renders/render_tanya_mugshot_arena_cutout.png',   
      renderTop:52,
      teamParts:['kit_tanya', 'kit_tanya_centre'],hairParts:[ 'kit_tanya_hair' ],
      explosionSrc:'assets/animations/tanya_explosion.glb'   
      },      
    
   {id:'womanFaye',name:'Faye',blurb:'Bold and fearless',
      src:'assets/fuzeball_womanFaye.glb',scale:0.88, rodY:8.63,
      mug:'assets/renders/render_faye_mugshot_arena_cutout.png',
      renderTop:125,
      teamParts:['kit_faye'],hairParts:['kit_faye_hair'],
      explosionSrc:'assets/animations/faye_explosion.glb'
   },

   // ALIENS
   {id:'womanZaneesh',name:'Zaneesh',blurb:'Logical and brilliant',
      src:'assets/fuzeball_womanZaneesh.glb',scale:0.895, rodY:8.63,
      mug:'assets/renders/render_zaneesh_mugshot_arena_cutout.png',   
      renderTop:131,
      teamParts:['kit_zaneesh'],hairParts:[],
      explosionSrc:'assets/animations/zaneesh_explosion.glb'
   }, 
   {id:'alienTamirok',name:'Tamirok',blurb:'Intense and thoughtful',
      src:'assets/fuzeball_alienTamirok.glb',scale:0.895, rodY:8.63,
      mug:'assets/renders/render_tamirok_mugshot_arena_cutout.png',   
      renderTop:83,
      teamParts:['kit_tamirok', 'kit_tamirok_centre'],hairParts:[],
      explosionSrc:'assets/animations/tamirok_explosion.glb'
      },
   {id:'alienGrimlot',name:'Grimlot',blurb:'Wild and unpredictable',
      src:'assets/fuzeball_alienGrimlot.glb',scale:0.88, rodY:8.63,
      mug:'assets/renders/render_grimlot_mugshot_arena_cutout.png',   
      renderTop:82,
      teamParts:['kit_Grimlot'],hairParts:[],
      explosionSrc:'assets/animations/grimlot_explosion.glb'
      },
   {id:'alienKatum',name:'Katum',blurb:'Fierce and aggressive',
      src:'assets/fuzeball_alienKatum.glb',scale:0.89, rodY:8.63,
      mug:'assets/renders/render_katum_mugshot_arena_cutout.png',   
      renderTop:10,
      teamParts:['kit_Katum'],hairParts:[],
      explosionSrc:'assets/animations/katum_explosion.glb'
      },
   {id:'alienKodus',name:'Kodus',blurb:'Cunning and clever',
      src:'assets/fuzeball_alienKodus.glb',scale:0.89, rodY:8.63,
      mug:'assets/renders/render_kodus_mugshot_arena_cutout.png',   
      renderTop:84,
      teamParts:['kit_Kodus', 'kit_kodus_centre'],hairParts:[],
      explosionSrc:'assets/animations/kodus_explosion.glb'
      },
    {id:'alienZargon',name:'Zargon',blurb:'Mysterious and powerful',
       src:'assets/fuzeball_alienZargon.glb',scale:0.89, rodY:8.63,
       mug:'assets/renders/render_zargon_mugshot_arena_cutout.png',   
       renderTop:51,
       teamParts:['kit_Zargon', 'kit_zargon_centre'],hairParts:[],
       explosionSrc:'assets/animations/zargon_explosion.glb'
       },
   {id:'alienZorloth',name:'Zorloth',blurb:'Mysterious and powerful',
      src:'assets/fuzeball_alienZorloth.glb',scale:0.85, rodY:8.63,
      mug:'assets/renders/render_zorloth_mugshot_arena_cutout.png',   
      renderTop:51,
      teamParts:['kit_Zorloth'],hairParts:['kit_zorloth_hair'],
      explosionSrc:'assets/animations/zorloth_explosion.glb'
      },   
    {id:'alienDrako',name:'Drako',blurb:'Fierce and mysterious',
       src:'assets/fuzeball_alienDrako.glb',scale:0.89, rodY:8.63,
       mug:'assets/renders/render_drako_mugshot_arena_cutout.png',
       renderTop:131,
       teamParts:['kit_drako'],hairParts:[],
       explosionSrc:'assets/animations/drako_explosion.glb'
       },
    {id:'alienAda',name:'Ada',blurb:'Sharp and fearless',
       src:'assets/fuzeball_alienAda.glb',scale:0.885, rodY:8.63,
       mug:'assets/renders/render_ada_mugshot_arena_cutout.png',
       renderTop:79,
       teamParts:['kit_ada'],hairParts:[],
       explosionSrc:'assets/animations/ada_explosion.glb'
       },
     {id:'alienKang',name:'Kang',blurb:'Fierce and formidable',
       src:'assets/fuzeball_alienKang.glb',scale:0.89, rodY:8.63,
       mug:'assets/renders/render_kang_mugshot.png',
       renderTop:129,
       teamParts:['kit_kang'],hairParts:[],
       explosionSrc:'assets/animations/kang_explosion.glb'
       },
    {id: 'animalAzlar', name: 'Azlar', blurb: 'Fierce and loyal',
      src: 'assets/fuzeball_animalAzlar.glb', scale:0.87, rodY:8.63,
      mug: 'assets/renders/render_azlar_mugshot_arena_cutout.png',
      renderTop:7,
      teamParts: ['kit_Azlar', 'kit_azlar_claws'], hairParts: ['kit_azlar_hair'],
      explosionSrc: 'assets/animations/azlar_explosion.glb'
   }
  ],
  // One-tap surface presets. authored:true = keep the values exported with the model.
  finishes:{
   default: {authored:true},
   matte:   {metalness:0.0,roughness:.95,glow:0},
   satin:   {metalness:.15,roughness:.45,glow:0},
   plastic: {metalness:.0,roughness:.18,glow:0},
   metallic:{metalness:.95,roughness:.18,glow:.0},
   chrome:  {metalness:1.0,roughness:.06,glow:.0},
   //neon:    {metalness:.25,roughness:.35,glow:0.10}
  },
  // quick-pick kit swatches (Kick Off, Customize, New League): club-kit colours, not screen primaries
  // a new save's kits (and Customize reset all): crimson v royal
  kitDefault:['#d0142c','#1e5bd8'],
  swatches:['#d0142c','#f0661a','#f2c200','#138a3e','#00a19a','#1e5bd8','#17264f','#6a2c91','#ece6d6','#3a3d44'],
  // Customize and New League figure pickers: groups in this order; a model in none of them shows in a last OTHER group
  squads:[
   { name:'Robots',    ids:['cyborg','deltaborg','irnman','mechaMan'] },
   { name:'Earth',     ids:['manrichie','manDeano','manLeo','manTank','womanMaria','womanSasha','womanKimi','womanSandy','womanTalia','womanTanya','womanFaye'] },
   { name:'Aliens',    ids:['womanZaneesh','alienTamirok','alienGrimlot','alienKatum','alienKodus','alienZargon','alienZorloth','alienDrako','alienAda','alienKang'] },
   { name:'Wildcards', ids:['rocko','animalAzlar'] }
  ],
  // Customize's turntable (and the New League preview): figure 3.4 units tall on a plinth whose top is y=0
  studio:{
   fov:30,          // narrow lens: less distortion on a tall figure
   frameH:5,        // world units of height the stage shows at zoom 1 (figure + plinth + air); lower = bigger figure
   frameW:4.2,      // ...and of width, for a stage narrower than it is tall (keeps the plinth in frame)
   look:1.38,       // height the camera aims at; zooming in rises toward lookNear (the head)
   lookNear:2.5,
   pitch:.16,       // camera elevation, radians; drag moves it within pitchMin..pitchMax
   pitchMin:-.05, pitchMax:.6,
   zoomMin:.42, zoomMax:1.3,   // wheel range, as a share of the zoom-1 framing
   turn:.5,         // how far each team's figure turns from facing the camera toward the screen's middle, radians
   spin:.36,        // turntable speed, radians a second
   env:.85          // strength of the softbox reflections (chrome and metal read from these)
  },
  // Customize warns when the two kits are closer than this (redmean RGB distance, 0..765)
  clash:140,
  // Kick Off kit panels: the pre-match tape render cropped from the head down; each figurine's `renderTop` is where its head starts in the 1024 px render (node tools/render-bounds.js)
  portrait:{
   show:0.5,      // share of the render's height the frame shows: 0.5 is down to the waist, lower is closer in
   fit:0.8,       // at least this share of the render's width stays in frame: a tall frame zooms out to it rather than cut the arms off
   head:0.045,    // headroom above the figure, as a share of the render's height
   cx:0.49,       // where the figure's centre line sits across the render (0 = left edge); mirrored for the right-hand team
   top:60         // renderTop for a figurine that has none yet
  },
  // Natural hair colours for random tinting.
  hairSwatches:[  '#1a1a1a','#2d1b0e','#3d2b1f','#5c4033','#8b6b47','#583b00','#985d29',
                  '#242222','#1b0f06','#271d15','#382922','#634d32','#242320','#8b5526', 
                  '#f6f1ba','#c49a6c','#aa7d53','#6b3f1a','#4a2c1a','#b8860b','#daa520','#cd853f'],
  kitYaw:0.55,   // Kick Off figurines face each other, turned this far toward the camera
  cacheMax:6
 },

/* ---- rod layout ----------------------------------------------------- */
 rods:{
  spacing:{ two:24, three:18.5, other:11.9 }, // per-man spacing by man-count
  margin:8.0,       // total z margin subtracted when deriving slide range
  gkSlide:11,     // keeper slide cap, keeping it inside its goal area
  wallClear:2.5,  // stick-out kept past the outer side wall at full inward slide
  fallbackShaftRadius:.385, // matches the shaft of the shipped rod models and fits the bearings
  handleLen:5,    // handle grip length (sits just outside the wall)
  collarLen:2.4,  // far-end collar/stopper width
  capOut:3,       // how far the bar tip pokes past the collar
  grain:{ on:true, contrast:0.7, wood:0.2, mean:0.08 },   // a textured team part = team colour × the map's brightness (on:false = colour × map, which a white kit can't show); contrast 0 = flat colour; wood = share of the map's own hue kept; mean = fallback average brightness for a map that can't be read
   // rod layout, 1-2-5-3 per side; x along the long axis, team 0 = red (attacks +x); slideCap overrides the max slide
   defs:[
    {x:-52.5,team:0,men:1,role:'GK',slideCap:11},
    {x:-37.5,team:0,men:2,role:'DEF'},
    {x:-22.5,team:1,men:3,role:'ATT'},
    {x:-7.5, team:0,men:5,role:'MID'},
    {x: 7.5, team:1,men:5,role:'MID'},
    {x: 22.5,team:0,men:3,role:'ATT'},
    {x: 37.5,team:1,men:2,role:'DEF'},
    {x: 52.5,team:1,men:1,role:'GK',slideCap:11}]
 },

 /* ---- difficulty ----------------------------------------------------- */
 diffs:{
   //   react = smoothing time constant (s), reactDelay = age of the ball sample (s, under CONFIG.ai.reactMax)
   //   pred = fraction of the estimated lateral lead before IQ and stamina scaling
   //   speed = slide speed (u/s), err = aim wander, cd = kick cooldown multiplier, aim = accuracy, iq = smart-choice chance
   //   rt = reaction to an opponent's strike (s, CONFIG.ai.jolt): a club player ~0.25, a fast pro ~0.2, the fastest humans ~0.16
   //   acc = slide acceleration × ai.slideAccel (rods.js rodAcc); a stop from top speed takes speed² / (2 × 600 × acc) u
  rookie:{speed:60,acc:0.95,react:.18,err:0.25,range:5.8,pred:.55,cd:0.85,aim:.6,iq:.48,reactDelay:.042,rt:.21},
  pro:   {speed:75,acc:1.6,react:.12,err:0.12,range:6.3,pred:.85,cd:.55,aim:.8,iq:.75,reactDelay:.025,rt:.14},
  legend:{speed:85,acc:2.5,react:.075,err:.05, range:6.6,pred:0.98,cd:.20,aim:.98,iq:.98,reactDelay:.015,rt:.10}
 },

 // ---- rod stats (league builds) ----
 // six 0-10 stats per rod; base (5) is neutral, every multiplier is 1 there
 stats:{
  base:5, max:10,
  spd:.07,            // rod slide speed ±7%/pt
  agil:.09,           // AI slide acceleration ±9%/pt of spd
  str:.08,            // ball hit impulse ±8%/pt
  ctl:.12,            // contact grip ±12%/pt (high = sticky touch, low = ball pings off)
  accErr:.14,         // AI wandering aim error −14%/pt above base
  accAim:.08,         // added to DIFFS.aim per pt above base
  assistBase:.045,    // aim-assist heading bend at base accuracy (rad)
  assistMax:.10,      // …and at max accuracy (rad)
  assistCone:.6,      // only bend shots already within this angle of goal centre (rad)
  assistMinVX:40,     // only bend shots moving goalward faster than this (u/s)
  rea:.10,            // AI reaction lag −10%/pt above base
  cd:.08,             // kick cooldown −8%/pt above base
  iq:.15,             // multiplier on the difficulty's iq roll, ±15%/pt
  predIq:.06,         // ball anticipation: scales the pred lead ±6%/pt of iq
  predFloor:.7,       // …floor on that scale, so low-iq rods still lead the ball
  // Kick Off: every AI rod plays its team's difficulty build, teammates of a human too; a human-held rod stays at base
  diffBuild:{
   on:true,
   rookie:2, pro:5, legend:8   // every stat at this level, or {spd,str,acc,ctl,rea,sta,iq} per stat (missing = base)
  },
  // Stamina channel A — the clock: a uniform ramp over the match.
   fatStart:30, fatEnd:180,   // seconds where fatigue starts / reaches full
   fatMax:.25,        // slow-down at a fully tired rod; sta scales the rate of tiring (stTire), not this depth
   tireFloor:0.75,    // slowest a rod may tire, as a fraction of a sta-0 rod's rate (0 = max stamina never tires)
                      // stamina channel B: each swing costs exertion, which bleeds off again
  kickFat:{
   on:true,
   weight:.55,      // share of the ramp driven by swinging (the clock keeps the rest)
   per:1,           // exertion banked per swing
   full:12,         // swings at which this channel is fully spent (fewer = each shot tires more)
   recover:.03,     // exertion bled off per second (1.8 swings a minute); a rod swinging slower than this never tires from it
   cap:1.25,        // ceiling as a multiple of `full`
   stickW:8,        // a pad stick turning the leg forward faster than this (rad/s) is a swing too (it never calls kickRod); 0 = stick swings are free
   userDrain:true  // whether human-held rods accrue it too
  }
 },

/* ---- league mode ------------------------------------------------------ */
  league:{
    divSize:10,           // teams per division (even; 10 → 9 rounds)
    goals:5,              // goals to win (live and simulated), and the per-team cap when timed
    // timed leagues sim each fixture with a random total goal count in this range, split by strength and capped at `goals` per team
    simMinGoals:1,        // fewest total goals a simmed timed match can produce
    simMaxGoals:9,        // …and the most
    baseDiff:'rookie',    // brain difficulty for league teams; a division's `diff` overrides it
    upWin:3, upLoss:1, upCleanSheet:1, // upgrade parts awarded per result
    playerStart:10,       // parts the player starts a fresh league with
    cost:[1,2,2,3,5],    // cost of raising a stat from level 5+i
    tape:true, tapeT:3,   // pre-match splash on/off + duration (s); click to skip
    tapeReadyCap:2.5,     // max wait for the figurine portraits to decode first (0 = don't wait)
    graceT:10,             // seconds after match start where quitting does not forfeit
    simK:.5,              // how steeply a stat edge shifts per-goal probability (logistic)
    // silverware, one per tier; `trophy.id` is the art key (assets/renders/render_trophy_<id>_cycles.webp, _thumb.webp, tools/trophy-alpha.mjs)
    divisions:[            // tier order: 0 bottom .. 2 top
      {name:'Sunday League', base:2, diff:'rookie',   aiBudget:[2,7], room:'open',  skin:'sundayLeague',  table:'classic',  pitch:'deck', trophy:{id:'sunday',  name:'Sunday League Trophy',   col:'#b9c6da'}},
      {name:'Pro League',    base:4, diff:'pro',      aiBudget:[4,8], room:'moon',   skin:'proLeague',  table:'classic',  pitch:'moon', trophy:{id:'pro',     name:'Pro League Cup',        col:'#d9a55e'}},
      {name:'Premier League',base:5, diff:'legend',   aiBudget:[5,10], room:'arcade',  skin:'premierLeague',  table:'classic',  pitch:'premier_championship', trophy:{id:'premier', name:'Premier Division Trophy', col:'#ffcf4d'}}
    ],
    promoteN:2, relegateN:2,  // top/bottom N swap between divisions each season
    upPromote1:5, upPromote2:3, // upgrade parts for a 1st / 2nd place promotion
    upChampTop:5,             // parts for winning the top division
    promoteBoost1:2, promoteBoost2:1, // stat-floor boost per still-at-base stat, 1st / 2nd place
    relegateLose:1,           // stat points removed from every stat per role block on relegation
    relegateFloor:1,          // a stat can't drop below this via relegation
    slots:6,                  // number of save slots
    // zone-rating weights for the statistical sim; offMix/defMix = ATT-vs-MID and GK-vs-DEF shares
    rate:{
       offMix:.6, defMix:.55,
       att:{str:.3,acc:.3,ctl:.2,spd:.1,rea:.05,sta:.05,iq:.12},
       mid:{spd:.25,ctl:.25,str:.15,acc:.15,rea:.1,sta:.1,iq:.12},
       gk: {rea:.35,spd:.25,ctl:.15,sta:.1,acc:.1,str:.05,iq:.06},
       def:{rea:.25,str:.25,spd:.2,ctl:.15,sta:.15,iq:.1}
    },
    // AI upgrade-spend weights per role — gives AI teams position-flavoured builds.
    spend:{
       GK: {rea:3,spd:2,ctl:1.2,sta:1,str:.4,acc:.3,iq:.8},
       DEF:{rea:2,spd:2,str:1.5,sta:1.2,ctl:1,acc:.5,iq:1},
       MID:{sta:2,spd:2,ctl:2,rea:1.5,str:1,acc:1,iq:1.5},
       ATT:{acc:3,str:2.5,ctl:1.5,spd:1,rea:1,sta:.5,iq:1.5}
    },
    names:[
       'ROD RAGE','TABLE TITANS','SPIN DOKTORS','GOAL DIGGERZ','BAR DOWN FC','DEAD BALL SC',
       'THE CRANKS','TILT CITY','KICKBACK UTD','FOOS FIGHTERS','HANDLE HOUSE','GRIP & RIP',
       'BACKSPIN BOYS','THE TABLERS','NUTMEG NOMADS','CHOP SHOP','RIMSHOT ROVERS',
       'PIVOT PIRATES','THE SWERVE','CLEAN SHEETS FC','TOE-POKE TOWN','LOB CITY',
       'WALL PASS WANDERERS','SPINNERS UTD','THE DEADLOCKS','CROSSBAR CREW',
       'SCREWBALL CITY','THE HANDLERS','BENCHWARMERS FC','WRATH OF ROD','TACTICAL FOULS', 
       'NET BUSTERS', 'LAST MINUTE FC', 'THE NUTMEGERS', 'HANDLEBAR HEROES', 'THE ROD SQUAD', 
       'SPIN MASTERSS', 'THE MISFITS', 'RELEGATION ROVERS', 'SLIDE TACKLERS', 'THE FOOSBAWLERS', 'TABLETOP TROOPERS'
    ],
    cols:[
       '#ff8c3a','#ffcf4d','#7dff8a','#2af5ff','#3d8bff','#74abff',
       '#a06bff','#ff2bd6','#c45ba9','#f2ede2','#cfa241','#ff5c2b',
       '#6d5551','#888888','#250d06','#00bfa5','#ff6e40','#8d6e63',
       '#d500f9','#76ff03','#1de9b6','#ff1744','#448aff','#ffab00',
       '#e040fb','#00e5ff','#b2ff59','#ff3d00','#40c4ff','#eeff41'
    ],
    colClash:80,     // RGB distance below which an AI colour is reassigned off the player's
    // matchday objectives (js/lgobj.js): optional goals drawn per league fixture and cup tie, paid in upgrade parts on top of the result; none while spectating or after a forfeit
    objectives:{
       on:true,
       per:2,            // objectives drawn per fixture
       cupTier:2,        // which division's n a cup tie reads (2 = the top tier)
       // id → label (`#` = n), parts paid (a win pays upWin 3, a stat step costs 1-5), n per division tier [bottom, mid, top], grp (never two from one group), mom (needs CONFIG.moments.on)
       list:{
          snake:    {label:'Score with the snake',     parts:1, grp:'kind', mom:true},
          pinShot:  {label:'Score with a pin shot',    parts:1, grp:'kind', mom:true},
          curler:   {label:'Bend one in',              parts:1, grp:'kind', mom:true},
          longRange:{label:'Score from distance',      parts:1, grp:'kind', mom:true},
          screamer: {label:'Score a screamer',         parts:1, grp:'kind', mom:true},
          midGoal:  {label:'Score from midfield',      parts:1, grp:'role'},
          defGoal:  {label:'Score with the defence',   parts:1, grp:'role'},
          passes:   {label:'Complete # passes',        parts:1, grp:'stat', n:[4,6,8]},
          onTarget: {label:'Put # shots on target',    parts:1, grp:'stat', n:[6,8,10]},
          saves:    {label:'Make # keeper saves',      parts:1, grp:'stat', n:[2,3,4], mom:true},
          first:    {label:'Score first',              parts:1, grp:'flow'},
          comeback: {label:'Win from behind',          parts:1, grp:'flow'},
          winBy:    {label:'Win by # or more',         parts:1, grp:'flow', n:[3,3,2]}
       }
    },
/* ---- champions cup (post-season KO for the top-division champion) ----- */
   cup:{
      name:'Champions Cup',
      trophy:{id:'champions', name:'The Champions Cup', col:'#ffd98a'},
      diff:'legend',
      seeded:true,     // false = random draw
      table:'arena', skin:'standard', room:'arcade', pitch:'champions_green', // venue; pitch is the fallback
      pitches:['champions_green','champions_purple'], // drawn per tie
      goals:5, special:true, power:true,
      poolSize:12, drawSize:7,                      // elite teams generated / drawn per cup (+ player)
      base:8, budget:[3,5],                       // elite build base + weighted spend
      enterParts:3, tieParts:4, winParts:6,         // parts for entering / winning a tie / lifting it
      rounds:['QUARTER-FINAL','SEMI-FINAL','FINAL'],   // must be log2(drawSize+1) long
      names:[
         'NIGHTWATCH','GALACTICOS','VOID RAIDERS','IRON LEGION','CYBER WOLVES','NOVA KINGS',
         'APEX PREDATORS','PHANTOM XI','TITAN FORGE','SOLAR FURY','EMBERLORDS','CRIMSON COBALT'
    ],
      cols:[
         '#9b5cff','#ff3df0','#3dffd5','#ffd23d','#ff6a3d','#5dff7a',
         '#3d8bff','#ff4d8c','#c0ff3d','#ff8c3d','#7a5cff','#3dfff0'
    ]
   }
  },

 /* ---- player control ------------------------------------------------- */
 control:{ mouseSens:1.35, autoDelay:1.2, nameMaxLength:20,
  mouseSpan:23,   // mouse slide: table units per screen-height of movement, the same on every rod (before the sens multipliers)
  slideLead:0.02, // keys, d-pad, stick: a full press is the rod's own top speed (rods.js rodSlideMax) and the target runs at most this many s of it (or one frame) ahead of the rod, so the man stops when the hand does
  // auto-switch hand-over (ai.js autoHoldRod): a rod in `roles` is withheld while the AI deals with the shot
  handover:{
   on:true,
   roles:['GK'],   // rods held back mid-save. ['GK','DEF'] gives the defence the same courtesy
   closing:25,     // ball must run at our own goal faster than this (u/s) to be worth withholding for
   reach:6,        // z distance beyond the keeper's slide range at which it can't get there (out wide is yours at once)
   behind:2.5,     // how far behind the keeper the ball still counts as at its boot (a frame at 140 u/s is 2.3 units)
   maxHold:1.4,    // hard cap: however the save goes, the rod is yours after this (s)
   settle:0.09,    // slide input ignored for this long after a hand-over, so an in-flight swipe can't fling the new rod (s)
   // any switch, manual or auto: the right stick's angle carries onto the new rod (a stick held forward through a pass stays a held kick on the rod that receives it)
   stick:true,     // false = the new rod ignores the stick until it re-centres or flicks through centre
   stickW:8,       // ...turned onto it at most this fast (rad/s), a backward turn held short of a ball it would sweep: the switch itself is never a swing (under kick.boostSwingW: no power hit)
   stickMove:0.15  // ...until the leg gets there or the stick moves this far from where it was at the switch (a flick is the player's own, never capped)
  },
  // auto-switch zones (seats.js zonePick; painted in the C overlay, AI DEBUG > Rod Zones): which rod a ball's spot belongs to
  zones:{
   on:true,        // false = the nearest rod in x, as before
   hyst:1.0,       // the rod you hold keeps the ball until it is this far into another rod's zone (units)
   closing:70,     // a ball running at our goal faster than this (u/s) reads the defending map, whoever touched it
   // one string a row, drawn from red's end: column 0 is red's goal line (x -60), row 0 is z -34; blue reads it turned round
   // G keeper, D defence, M midfield, A attack, . nearest rod
   def:[           // the other team has the ball (touched it last or holds it), or it is running at our goal
    'GGGDDDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGDDDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGDDDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGGDDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGGGDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGGGDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGGGDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGGGDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGGDDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGDDDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGDDDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA',
    'GGGDDDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAA'
   ],
   att:[           // our team has it
    'DDDDDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'DDDDDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'DDDDDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'GGGDDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'GGGDDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'GGGGDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'GGGGDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'GGGGGDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'GGGGGDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'GGGGGGDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'GGGGGDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'GGGGGDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'GGGGDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'GGGGDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'GGGDDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'GGGDDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'DDDDDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'DDDDDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA',
    'DDDDDDDDDDDDDDDDDMMMMMMMMMMMMAAAAAAAAAAAAAAAAAAA'
   ]
  }
 },

 /* ---- seats (local co-op roster, js/seats.js + js/roster.js) ---------- */
 seats:{
  max:8,          // humans who can join one match, total
  perTeam:4,      // …and on one side (capped by the rod count, not CONFIG.ai.hands)
  maxPads:8,      // gamepad indices the lobby hands out ('pad0'…'pad{maxPads-1}')
  // HSL offset per seat on a side, so two players on one team are told apart.
  tint:[
   {h: 0,     s: 0,    l: 0    },  // P1 — the plain kit colour
   {h: 0.055, s:-0.10, l: 0.20 },  // P2 — lighter, hue nudged
   {h:-0.050, s:-0.05, l:-0.22 },  // P3 — deeper
   {h: 0.115, s:-0.30, l: 0.06 },  // P4 — hue shifted furthest, desaturated
  ],
 },

 /* ---- Fuze meter (js/fuze.js) ---------------------------------------- */
 // per team, filled by skilled play; full, its arm turns the next strike into a power hit (boost's) that shatters men sooner, the team's boots glowing as boost's do until it fires or fizzles
 fuze:{
  on:true,                  // false = no meter in any match
  max:100,                  // a full meter
  fill:{ pass:10, tictac:6, pin:4, onTarget:8, save:15, wood:5, conceded:20 },   // points per play
  passT:1.5,                // s from a swing to a teammate rod's touch that still counts as a pass
  fwdPass:true,             // only a pass to a rod ahead of the sender counts (no GK-DEF farming)
  pinV:6,                   // a pin counts only off a ball arriving at least this fast (u/s): no re-pin of a still ball
  pinGap:1.5,               // s: one rod's pins closer than this count once
  ttGap:1.2,                // s between two men's side touches on one rod that still make a tic-tac
  ttMax:3,                  // tic-tac bounces credited per rally on one rod
  shotGap:0.6,              // s: one rod's on-target contacts closer than this count once (a swing touches over many substeps)
  behind:{ by:2, mult:1.25 }, // fills for a team this many goals down are multiplied by this
  armT:6,                   // s an armed Fuze waits for a strike before it fizzles
  keepT:0.3,                // s the spending rod keeps the power after its first contact (the rest of that swing)
  fizzleKeep:0.5,           // share of the meter left after a fizzle
  blastAt:0.8,              // share of maxV a Fuze strike must arrive at to shatter a man (powerups.blast.at for the rest)
  ai:{
   use:{ rookie:0.3, pro:0.7, legend:1 },   // chance an AI team with a full meter fuzes a shot it fires; [red, blue] for duels
   styles:['shoot','pinShot','snake'],      // the swings it fuzes
   roles:['ATT','MID']                      // the rows it fuzes from
  },
  label:'FUZE',             // the notice on a spend
  hud:{ h:5, gap:4, ready:'#F0B24A', pulse:2.2, lab:11 },  // bar height and gap under the board (HUD units), ready / armed colour, pulse (Hz), label size
  led:{ on:true, rows:2, lift:1, track:0.22, dim:0.35 }   // the table's LED boards (show.board): each team's meter on its own board's bottom rows, the text lifted this many dots; the empty track's and the ready blink's low brightness
 },

 /* ---- power-ups ------------------------------------------------------ */
 powerups:{
  firstDelay:[9,14], respawn:[11,17], // seconds until first spawn / after a pickup
  boost:10, freeze:8, big:10,          // effect durations (s)
  // a boosted strike's ball arriving at the top of its speed straight into a man shatters him and flies on through (physics.js manBlast)
  blast:{ on:true, at:0.95, straight:0.8, own:false, out:8, keep:0.85, label:'BLASTED' },   // share of the ball's maxV it must arrive at, how square on (speed into him / speed), own team's men too, seconds he is gone, speed it keeps, the notice
  floatY:4, floatAmp:0.8, pickR:6,    // hover height, bob amplitude, pickup radius pad
  spin:2.4,                           // idle yaw spin (rad/s); a model's own `spin` overrides it
  area:{x:32,z:22},                   // spawn box (± these)

  // pickup look: a type in `models` floats as that GLB, anything else uses the gem
  gem:{r:2.1, emissive:0.9, roughness:0.3},                    // fallback octahedron: radius, glow, roughness
  ring:{on:true, inner:2.6, outer:3.4, y:-2.8, opacity:0.55},  // ground halo (a model may opt out with ring:false)
  models:{
   on:true,                           // false = every pickup uses the procedural gem

   boost :{src:'assets/fuzeball_powerup_boost.glb', fit:2.4, scale:1, yaw:0, tilt:0, y:0, glow:0.5, shadow:true},
   freeze:{src:'assets/fuzeball_powerup_frost.glb', fit:2.4, scale:1, yaw:0, tilt:0, y:0, glow:0.5, shadow:true},
   big   :{src:'assets/fuzeball_powerup_big_goal.glb', fit:2.4, scale:1, yaw:0, tilt:0, y:0, glow:0, shadow:true}
  }
 },

 /* ---- dead-ball recovery -------------------------------------------- */
deadball:{
    // dead = position stays inside a moveEps box for the given time (travel, not speed)
    moveEps:2,          // horizontal box the ball must roam wider than to count as in play
    stallT:4.6,         // every ball boxed in this long → whistle + re-drop them all (s)
    wedgeT:2.2,         // multi-ball: one ball boxed in this long → re-drop just it (s)
    zoneMult:3,         // timer speed-up inside a table deadzone (1 = none)
    roofMult:3,         // …and for a ball settled on top of the goal (1 = none)
    // while a man can still swing at the ball the dead-ball clock runs slower, up to a `graceMax` budget per stall
    live:{
     on:true,
     mult:0.4,        // clock speed while the ball is strikeable (1 = no discount, 0 = frozen)
     graceMax:2.5,    // most extra REAL seconds one stall can earn
     // strikeable window around each man; mirrors swings.reach.inFrontMax and the back edge of its overFoot zone
     ahead:6.3,       // units IN FRONT of the rod the ball still counts as strikeable
     back:1.5,        // …and behind it
     zPad:0.6         // slack on the z line-up, beyond footBox.z + BALL_R
    },
    // Dead lanes between the rows. Per-lane `mult` overrides the shared one.
    rodGaps:{
     on:true,
     mult:2,          // timer speed-up inside a lane
     lanes:[
      {x0:-46, x1:-44},   // red GK -52.5 ↔ red DEF -37.5 · same team
      {x0:-31, x1:-29},   // red DEF -37.5 ↔ blue ATT -22.5 · facing each other
      {x0:-17, x1:-13},   // blue ATT -22.5 ↔ red MID -7.5 · facing away
      {x0:-1,  x1:1},     // red MID -7.5 ↔ blue MID 7.5 · facing each other
      {x0:13,  x1:17},    // blue MID 7.5 ↔ red ATT 22.5 · facing away
      {x0:29,  x1:31},    // red ATT 22.5 ↔ blue DEF 37.5 · facing each other
      {x0:44,  x1:46}     // blue DEF 37.5 ↔ blue GK 52.5 · same team
     ]
    },
    // where a dead or out-of-play ball comes back in: face-off zones whose `from` ranges must tile the table
    redrop:{y:30,z:16,vel:30,  // drop height, z spread, launch speed
     sameThird:true,           // re-drop in the third the ball died in (false = random zone)
     zones:[
      {x:-30,spread:5,from:[-999,-20]},  // def vs att · red's own third
      {x:0,  spread:5,from:[-20,20]},    // mid vs mid · middle third
      {x:30, spread:5,from:[20,999]}     // att vs def · blue's own third
     ]}
   },

 /* ---- camera --------------------------------------------------------- */
 camera:{
  // each mode: [x,y,z, lookX,lookY,lookZ]
  modes:[
   [0,68,47,0,25,21],   // Close Side
   [0.2,56,61,0.1,21,25], // Close Side 2
   [-70,75,0,-37,36,0], // RED MID CAM
   [0,92,86,0,0,2],     // Cam 1
   [0,100,2,0,0,0],     // Top-down
   [-85,38,0,0,-4,0],   // Behind Goal 1
   [85,38,0,0,-4,0],    // Behind Goal 2
   [66,44,41,31,17,14],  // Goal 2 Corner
   [-66,44,41,31,-17,-14],  // Goal 1 Corner
   [-50,52,0,0,16,0], // RED MID CAM
   [-16,56,0,24,0,0],  // Your rod: x and lookX are from the rod you hold, toward its attack (rodModes)
   [0,70,62,0,10,4],   // Cinematic (cine.mode): directed by js/cine.js; this row is only where the menu ease starts from
   ],
  rodModes:[9],   // modes placed on the primary seat's rod instead of the table; skipped while no seat holds a rod
  // NUMPAD: Numpad<n> picks modes[numpad[n]] (0 = your rod); a numpad key bound to a play action keeps that action instead
  numpad:[9,0,1,2,3,4,5,6,7,8],
  // Modes anchored to one end: these mirror when every human is on the blue team.
  sideModes:[1,2,4,5,6,7,8],
  // ...of those, the ones with no mirror partner, dropped from the cycle when no single team owns the camera
  soloOnly:[1,8],
  // MENU SHOTS: the camera eases to the current screen's shot (keyed by screen id, js/screens.js); unlisted = home
  // same [x,y,z, lookX,lookY,lookZ] as the modes; home looks left of centre so the table clears the menu
  menuShots:{
   home:   [-12,58,80, -30,4,6],    // three-quarter from the near side, table to the right
   menu:   [0,70,62, 0,10,4],       // Kick Off: square on, both ends in frame
   options:[0,54,74, 0,2,8],        // square on and low: the table centred behind the centred settings
   training:[30,92,34, 8,0,0],      // high over the attacking third
   tutorial:[0,70,62, 0,10,4],      // square on like Kick Off: the whole table, before you learn it
   trials: [30,92,34, 8,0,0],
   daily:  [30,92,34, 8,0,0],
   lgSlots:[62,70,64, 6,4,0],       // the league: high broadcast angle from the blue corner
   lgSetup:[62,70,64, 6,4,0],
   league: [62,70,64, 6,4,0],
   championsCup:[62,70,64, 6,4,0]
  },
  menuLerp:1.4,   // ease rate toward a menu shot (a move, not a cut; a match uses lerp)
  // CINEMATIC (js/cine.js): a directed camera for watching the AI; in the V / pad-Y cycle only while nobody plays
  cine:{
   mode:11,           // its row in modes
   spectate:true,     // an AI showdown opens on it (a camera picked while watching is kept for the next showdown)
   minT:5.5, maxT:12, // a shot is held at least this long, and is cut on the first calm beat after a random hold up to maxT (s)
   lateT:5,           // past its hold this long, a shot is cut on any beat but a ball due at a goal
   badT:0.8,          // an end shot whose play has left that end this long is cut (after minT/2)
   lostT:0.35, lostMin:1,   // a ball outside the frame this long is found with a cut, once the shot has run lostMin (s)
   calmV:30,          // ball speed under which play reads calm (a held ball is calm)
   hotT:0.9,          // a ball due at a goal mouth within this long blocks every cut
   hotLead:0.85,      // ...and pulls the subject out to this x the half-length on that end (the camera pans for where the shot is going)
   attackX:20, attackHys:8,   // the subject past this |x| makes it an attack beat (end shots); it drops back under attackX - attackHys
   dz:[6,8],          // subject dead zone x, z: the ball moves this far before the frame follows (a tic-tac doesn't rock it)
   lead:0.18,         // the subject leads the ball by its velocity x this (s)
   subW:[2.4,1.6],    // subject spring rate x, z (higher = tighter follow, quicker pans)
   catchUp:{d:[10,35], k:1.5},   // a ball this far off the subject (from d[0] to d[1]) raises its spring rate up to x(1 + k)
   posW:2.2, lookW:3.0, fovW:0.8,   // camera position / aim / zoom spring rates
   room:6, roomW:0.7, // lead room: the aim sits this far ahead of the side that last held the ball, eased at roomW
   blendD:40, blendA:30, blendW:1.1,   // a next shot within blendD of the camera and blendA deg of its aim glides there at blendW instead of cutting
   tension:0.86,      // zoom while the attack holds the ball near the goal it attacks (a slow push in)
   breath:1,          // hand-held drift amplitude (0 = locked off)
   celeDelay:0.35,    // a goal: the shot that saw it holds this long (s), then cuts to the celebration
   // shot weights by beat: count = a kickoff, mid = open play, attack = the play near a goal
   pick:{
    count: {establish:1, wide:0.5, high:0.3},
    mid:   {wide:1, rail:1, drift:0.7, high:0.35},
    attack:{rail:0.7, shoulder:1, goal:0.8, corner:0.8, wide:0.3}
   },
   // x/z multipliers of the subject unless named absolute; T = how long a shot's own move takes (s); fov = zoom x the base fov
   shots:{
    wide:     {x:0.55, y:62, z:76, lx:0.8, drift:4, fov:0.8},                    // broadcast: high on the near side, panning with the play
    rail:     {x:0.9, y:30, z:58, bob:1.5, sway:3, lz:0.35, fov:0.95},          // low sideline dolly beside the ball
    high:     {x:0.45, y0:84, y1:76, z:26, lx:0.6, T:12, fov:0.85},             // tactical: high over the play, sinking slowly (ceilings start at ~94)
    drift:    {r:74, y:46, a:0.5, w:0.035, cx:0.65, fov:0.85},                  // slow arc round the play toward square-on (a = start angle, w = rad/s)
    shoulder: {back:52, push:8, y:32, side:12, ahead:14, lz:0.5, maxX:95, T:10, fov:1},      // behind the attack, facing the goal it threatens, creeping in (closer or lower drops a ball left behind the play off the bottom)
    goal:     {x:84, y:36, bob:2, sway:6, lx:0.8, lz:0.6, fov:0.85},           // behind the threatened goal, looking back at the play
    corner:   {x0:58, x1:50, y0:54, y1:44, z0:50, z1:44, lx:0.8, lead:4, T:10, fov:0.9},    // crane over the threatened corner, descending
    establish:{r:90, y0:70, y1:56, a0:0.8, a1:0.4, lx:0.4, T:5, fov:0.9},      // kickoff: a wide arc settling toward square-on
    cele:     {x0:38, x1:46, y0:32, y1:24, z0:46, z1:36, lx:58, ly:4, T:3, fov:0.85},   // after a goal: pushing in on the beaten goal mouth
    win:      {r:92, y:58, a:0.5, w:0.08, fov:0.9}                             // full time: a slow swing over the table
   }
  },
  follow:0.0014, lookFollow:0.01, lerp:3,   // ball-follow weights + position lerp
   shakeDecay:0.6, shakeX:0.004, shakeY:0.002, // screen-shake decay + amplitudes
   freeRoamSpeed:80, freeRoamSprint:2.0, freeRoamSens:0.22 // free-roam: base speed, sprint mult, mouse sens
  },

 /* ---- serve ---------------------------------------------------------- */
  serve:{ dropY:30, spread:5, zSpread:15, vel:8, spin:10.5, // ball drop height, x spread, z spread, nudge speed, random spin (a restart after the ball left play)
   kick:{
    on:true,    // false = every restart drops in at the centre like before
    rel:3.5,    // how far in front of the 5-rod the ball is set (3.3 touches the foot)
    dropY:5,    // height it is set down from; 0 lays it straight on the pitch
   }
  },

 /* ---- cannonball ------------------------------------------------------ */
   cannonball:{
    timer:10,           // seconds before the cannonball explodes
    warn:3,             // seconds before detonation that the red pulsing warning starts
    warnColor:0xff0000, // outline/glow color used during the warning pulse
    warnShellScale:1.22,// outline shell radius, as a multiple of BALL_R
    warnFlashDecay:4,   // base decay rate of the beep-synced flash (higher = snappier, shorter flash)
    warnLightMax:5.8,   // peak point-light intensity reached right at detonation
    removeDuration:20,  // seconds the nearest player is removed after the explosion
   fractureFadeOut:.5,// seconds fracture debris fades out before disposal (players and ball)
   // --- ball self-fracture ---
   explosionSrc:'assets/animations/cannonball_explosion.glb', // baked ball fracture GLB, one clip per shard
   fractureLife:1.9,   // seconds the ball debris lives (keep ≥ the baked clip length)
   fractureScale:1,    // scale for the ball-fracture instance
   // --- respawn swirl: particles rising to the rod before a removed player reforms ---
   respawnSwirlSrc:'assets/animations/swirl_particles.glb', // baked particle GLB, shared by every figurine
    respawnLead:5,          // seconds before the player reforms that the swirl starts (0 = use the clip length)
    respawnSwirlTail:2.6,   // seconds the swirl keeps playing after the player reforms
    respawnSwirlFit:true,   // true = stretch the clip to play once across the whole window; false = loop
   respawnSwirlScale:1,    // scale for the swirl instance
   respawnSwirlY:0,        // world-Y the swirl is seated at (0 = floor)
     respawnSwirlFadeOut:1.6, // seconds the swirl spends dimming at the end of its life
     respawnSwirlLight:8.7,  // peak intensity of the team-tinted light riding the swirl (0 = none)
     respawnSwirlTint:true,   // recolour the swirl meshes to the team kit colour
     respawnSwirlEmissive:1,  // team-colour multiplier written into emissive when tinting
     respawnSwirlTintParts:null, // null = tint everything, or an array of material names to limit it
     respawnFade:2.6          // seconds the returning figurine fades in from transparent
  },

/* ---- audio mix (js/audio.js) ----------------------------------------- */
  audioMix:{
   master:0.55,
   limiter:{on:true,threshold:-7,knee:8,ratio:10,attack:0.004,release:0.15},
   voices:{wall:{gap:0.055,max:4},kick:{gap:0.02,max:6},post:{gap:0.05,max:3},react:{gap:0.25,max:2},power:{gap:0.12,max:2},
           ui:{gap:0.045,max:3},sting:{gap:0.3,max:2},bump:{gap:0.04,max:3}},
   jitter:{pitch:0.16},
   hover:{on:true, fields:false},   // ui_move when the mouse lands on a menu button; fields = text boxes, sliders and ticks count too
   roll:{
    on:false,
    speedMin:4,        // tangential speed where the roll fades in
    speedRef:80,       // …and where it hits full level
    curve:0.6,         // gain = norm^curve (<1 = loud early)
    attack:0.030, release:0.16,   // gain smoothing time constants (s)
    rateBase:0.55, rateScale:0.85, // noise grain playback rate: base + norm×scale
    def:{floor:{vol:0.0,freq:450,freqScale:2.0,q:0.7},
         wall: {vol:0.12,freq:620,freqScale:11.0,q:1.5}}
   },

   // ---- loops: recorded sounds that follow a speed (Au.lpFeed / lpTick) ----
   // a part plays its ids as looping takes crossfaded on equal power by speed, silent at rest; each id is rendered at its `at` (0..1 of vMin..vRef: tools/soundlab/spec.js); ids with no file are skipped, a part with none is silent
   //   vMin / vRef = speed where it fades in / reaches full level, curve = level is norm^curve (<1 = loud early), bend = a take plays at (speed / its own speed)^bend, attack / release = smoothing (s), ai = level on an AI-held rod
   //   bend 0 = never re-pitched, 1 = tape speed: rolls and slides are the lab's fixed plate, cabinet and rod modes, so they only crossfade (any bend moved them off the lab); the spin is mostly whoosh that scales with the turn
   // roll / scrape: the ball on the pitch / along a wall (u/s, rollProbe); slide: a rod's slide (u/s); spin: a rod's turn (rad/s); a ball type's audio.roll.rate scales the ball's rate; a new id or `at` needs a render (node tools/soundlab-render.mjs)
   loops:{
    on:true,
    roll:  {ids:['ball_roll_crawl','ball_roll_slow','ball_roll_fast','ball_roll_rush'], at:[0.065,0.18,0.42,0.9], vMin:3, vRef:110, curve:0.7, bend:0, attack:0.03, release:0.16},   // 10, 22, 48, 99 u/s
    scrape:{ids:['ball_scrape','ball_scrape_fast'],             at:[0.22,0.69],     vMin:4,  vRef:100, curve:0.8, bend:0,    attack:0.02,  release:0.12},             // 25, 70 u/s
    slide: {ids:['rod_slide_slow','rod_slide_mid','rod_slide_fast'], at:[0.1,0.33,0.8], vMin:8, vRef:80, curve:0.8, bend:0, attack:0.012, release:0.08, ai:0.35},   // 15, 32, 66 u/s; the AI slides ~half the time: its rods are a quiet bed
    spin:  {ids:['rod_spin'],                                   at:[0.4286],        vMin:18, vRef:60,  curve:1,   bend:0.6,  attack:0.01,  release:0.12, ai:0.5},      // 36 rad/s
    vzCap:300,                       // a slide faster than this is a hard set (a reset, a trial going home), not a sound (u/s)
    glide:0.01,                      // s a loop's gain, rate and pan take to reach the frame's value (at least a third of the frame); 0 = a step a frame, which clicks
    bump:{min:12, aiMin:25, near:0.05, ai:0.4} // rod_bump: the arrival speed it needs (u/s, the fastest of the last four steps; aiMin on an AI rod: they reach an end ~2.5 times a second), how near the end counts (u), level on an AI-held rod
   },

   // ---- recorded sounds ----
   // files under assets/audio/ named <id>_01.ogg, <id>_02.ogg...; run node tools/build_audio_manifest.js; an id with no files plays its synthesized version
   // variants: <id>_<ballType>, <id>_<pitchId> / <id>_<tableId> (sounds.<id>.by), <id>_hard (above hardFrom); a recorded ir_<roomId>.wav replaces a room's reverb
   samples:{on:true, folder:'assets/audio/', manifest:'manifest.json'},

   // ---- music ----
   // a track is an audio file under samples.folder + its TuneTrack .loop.json (the intro plays once, then loop_start..loop_end); no sidecar = the whole file loops
   // music/ is not a sound id folder: the manifest builder leaves it alone
   music:{
    on:true,
    menu:'music/Fuzeball_-_Galactic_Anthem_v2.ogg',
    match:[
     {f:'music/match_drive.ogg',   name:'Drive'},
     //{f:'music/match_strings.ogg', name:'Strings'},
     {f:'music/match_pulse.ogg',   name:'Pulse'},
     {f:'music/match_void.ogg',    name:'Void'},
     {f:'music/match_drift.ogg',   name:'Drift'},
     {f:'music/match_groove.ogg',  name:'Groove'}
    ],
    vol:0.7,                        // under the Options > Audio > Music slider; the file is mastered to -17 LUFS
    matchVol:0.5,                   // the match track's level, times the slider
    duck:0.35,                      // x matchVol in pause and the goal replay
    duckT:0.3,                      // s to get to a new level
     fadeOut:1.2                     // s to fade out when the music changes; back in the menus it starts again from its intro
    },

    // ---- room ambience ----
    // a looping background bed per room, fetched lazily from assets/audio/ambience/ on a bus of its own
    // keys are CONFIG.rooms ids; a room with no entry (or a missing file) simply has no bed
    // vol = base level before the Options > Audio > Ambience slider; fade = crossfade when the venue changes
    ambience:{
     on:true,
     vol:0.45,
     fade:0.8,
     rooms:{
      open:  'ambience/background_void_1.wav',
      arcade:'ambience/background_arcade_1.wav',
      moon:  'ambience/background_moonbase__1.wav',
      saucer:'ambience/background_spacebar__1.wav',
      pub:   'ambience/background_spacebar__1.wav'
     }
    },

    // stereo placement from the ball's on-screen position; width 1 = hard left/right, keep it well under 1
    pan:{on:true, width:0.7},

   // ---- room reverb ----
   // sends into the room, scaled by each room's fx/crowd; 1 = the Sound Lab's default send, so a recorded ir_<roomId> (exported at the lab's level) sounds as wet as the room in the lab
   // a room with no ir_<roomId> gets an impulse generated from its numbers, normalized (about 9 dB drier than a lab room at the same send)
   //   decay = RT60 (s), damp = starting brightness (Hz), darken = how fast it loses top end, early = first reflections, pre = gap before the tail, crowdHp/Lp = crowd band-limit
   // kept here, not in CONFIG.rooms: the room editor's export drops unknown keys
   reverb:{on:true, fx:1, crowd:1.4,
    def:{decay:0.8, damp:5000, darken:2.0, early:0.5, pre:0.008, fx:1, crowd:1, crowdHp:60, crowdLp:16000},
    rooms:{
     open:  {decay:0.28, damp:2600, darken:4.0, early:0.15, pre:0.004, fx:0.6, crowdHp:380, crowdLp:3200},  // a deck in vacuum
     saucer:{decay:1.35, damp:7500, darken:1.4, early:0.5,  pre:0.010},   // metal hull: bright, ringing
     pub:   {decay:0.65, damp:3800, darken:3.0, early:0.7,  pre:0.006},   // small, soft furnishings, warm
     arcade:{decay:0.9,  damp:5500, darken:2.0, early:0.55, pre:0.008},
     moon:  {decay:1.5,  damp:6000, darken:1.2, early:0.8,  pre:0.012}    // a hard dome
    }},

   // ---- the crowd ----
   // three looping layers (crowd_bed_calm / _busy / _wild) crossfaded by excitement = base + last big moment (Au.exc, decays at excDecay/s) + tension (ball in an attacking third)
   // with no recorded beds, a synthesized crowd of `voices` people, a `secs` loop at `sr`, opening from synthLp[0] to [1] Hz as it gets louder
   crowd:{
    base:0.12, tension:0.25, tensionFrom:0.55, excDecay:0.3,
    volLo:0.10, volHi:0.32,        // bed level at excitement 0 and 1 (about -35 and -26 dB RMS with the stand-in)
    voices:36, secs:8, sr:24000, synthLp:[2200,6000]
   },

   // ---- per-sound playback ----
   //   bus = fx|crowd|ui, vol = level, pitch/volJ = random spread per play, send = reverb send (x the room's), gate = shared voice cap with its synth
   //   pRef = impact speed at full level (falls toward pFloor on a pCurve), pPitch = pitch rise soft to hard, exc = crowd lift, syn:false = recorded only
   //   by = the venue part it follows: 'pitch' | 'table' plays <id>_<pitchId> / <id>_<tableId> there when that file exists (tools/soundlab-server.js exports them)
   //   balls:false = never the <id>_<ballType> takes or the ball's synth settings: every ball sounds the same
   //   lab:true = a Sound Lab take, exported at one shared gain (tools/soundlab/spec.js MIX_GAIN) so the files keep the lab's balance: it plays at its lab level x lab.gain at the speed it was rendered at
   //   (a hit at pAt x pRef, pAtHard for its _hard set; a loop at its `at` on the speed line), vol a trim on that (1 = the lab's balance); pAt / pAtHard / `at` changes need a render (node tools/soundlab-render.mjs)
   // what each sound is lives in the Fuzeball Sound List artifact
   lab:{gain:5.5},                 // every lab:true take: the table's level against the crowd, music and menus
   sounds:{
    // the table
    ball_kick:   {bus:'fx', vol:1, lab:true, pitch:0.05, volJ:0.1, send:1,   gate:'kick', pRef:90, pFloor:0.15, pCurve:0.8, pPitch:0.08, hardFrom:0.7, pAt:0.45, pAtHard:0.9, balls:false},
    ball_wall:   {bus:'fx', vol:1, lab:true, pitch:0.06, volJ:0.1, send:1,   gate:'wall', pRef:80, pFloor:0.08, pCurve:1, pAt:0.6, by:'table'},
    ball_floor:  {bus:'fx', vol:1, lab:true, pitch:0.06, volJ:0.1, send:1,   gate:'wall', pRef:60, pFloor:0.08, pCurve:1, pAt:0.6, by:'pitch'},
    ball_hit:    {bus:'fx', vol:0.5, pitch:0.06, volJ:0.1, send:1,   gate:'wall', pRef:80, pFloor:0.1,  pCurve:1},    // ball on ball
    ball_post:   {bus:'fx', vol:1, lab:true, pitch:0.02, volJ:0.1, send:1.4, gate:'post', pRef:90, pFloor:0.25, pCurve:0.8, pAt:0.7, by:'table'},
    ball_goal:   {on:false, bus:'fx', vol:1, lab:false, pitch:0.04, volJ:0.08, send:1, syn:true, by:'table'},   // into the goal and down the return (on:false = silent: the takes clip at the end)
    ball_drop:   {bus:'fx', vol:1, lab:true, pitch:0.04, volJ:0.08, send:1, syn:false, by:'pitch'},   // the serve: fed in, rattling onto the pitch
    rod_bump:    {bus:'fx', vol:0.065, lab:true, pitch:0.06, volJ:0.1, send:0.8, gate:'bump', pRef:80, pFloor:0.12, pCurve:1, pAt:1, syn:false, by:'table'},   // a rod hitting the end of its travel; trimmed 23.6 dB: the lab's raw slam is that far over a kick (its live limiter squashes it)
    // loops (audioMix.loops); the rolls are trimmed 20 dB as one, so their lab slope across speeds stays
    ball_roll_crawl:  {bus:'fx', vol:0.1, lab:true, send:1, syn:false, by:'pitch'},   // the ball barely rolling on the pitch
    ball_roll_slow:   {bus:'fx', vol:0.1, lab:true, send:1, syn:false, by:'pitch'},   // ...rolling slowly: a low rumble
    ball_roll_fast:   {bus:'fx', vol:0.1, lab:true, send:1, syn:false, by:'pitch'},   // ...rolling fast: brighter and denser
    ball_roll_rush:   {bus:'fx', vol:0.1, lab:true, send:1, syn:false, by:'pitch'},   // ...a shot along the floor
    ball_scrape:      {bus:'fx', vol:0.7, lab:true, send:1, syn:false, by:'table'},   // rolling along a wall, slowly
    ball_scrape_fast: {bus:'fx', vol:0.7, lab:true, send:1, syn:false, by:'table'},   // ...fast
    rod_slide_slow:   {bus:'fx', vol:1.3, lab:true, send:1, syn:false, by:'table'},   // a rod sliding gently in its bearings
    rod_slide_mid:    {bus:'fx', vol:1.3, lab:true, send:1, syn:false, by:'table'},   // ...an AI rod's working pace
    rod_slide_fast:   {bus:'fx', vol:1.3, lab:true, send:1, syn:false, by:'table'},   // ...jerked hard
    rod_spin:         {bus:'fx', vol:1, lab:true, send:1, syn:false, by:'table'},   // a rod turning fast: the men cutting the air
    // match
    whistle:     {bus:'fx', vol:0.8, pitch:0.02, send:0.8},
    whistle_end: {bus:'fx', vol:0.8, send:0.8, syn:false},   // full time as one take; without it, three singles
    count_tick:  {bus:'fx', vol:0.7},
    count_go:    {bus:'fx', vol:0.8},
    clock_tick:  {bus:'fx', vol:0.6},
    power_pickup:{bus:'fx', vol:0.8, pitch:0.03, send:0.5},
    ice_form:    {bus:'fx', vol:1, pitch:0.04, send:0.6, syn:false},   // frost lands: the blocks form round the men
    ice_break:   {bus:'fx', vol:1, pitch:0.05, send:0.9, syn:false},   // frost runs out: they shatter
    power_hit:   {bus:'fx', vol:0.9, pitch:0.04, volJ:0.08, send:0.8, gate:'power', pRef:120, pFloor:0.5, pCurve:1, syn:false},   // a boosted strike leaves the boot
    fuze_ready:  {bus:'fx', vol:0.8, send:0.4, syn:false},   // a team's Fuze meter fills (js/fuze.js)
    fuze_arm:    {bus:'fx', vol:0.85, send:0.5, syn:false},  // a full Fuze is armed
    fuze_fizzle: {bus:'fx', vol:0.7, send:0.5, syn:false},   // an armed Fuze runs out unspent
    boost_on:    {bus:'fx', vol:0.7, pitch:0.03, send:0.6, syn:false},   // a boost lands: the wave runs the rods
    boost_off:   {bus:'fx', vol:0.6, pitch:0.04, send:0.6, syn:false},   // it runs out: the boots pop
    man_blast:   {bus:'fx', vol:1, pitch:0.05, send:0.9, syn:false},   // a boosted power shot goes through a man and he shatters
    fire_ignite: {bus:'fx', vol:0.9, pitch:0.04, send:0.7, syn:false},   // the fireball catches fire
    cannon_warn: {bus:'fx', vol:0.7, send:0.5},
    cannon_boom: {bus:'fx', vol:1.0, pitch:0.04, send:1.2},
    // stingers: the Federation's brass and gold
    sting_goal:  {bus:'fx', vol:0.55, gate:'sting'},   // plays over the match music and the roar
    sting_win:   {bus:'fx', vol:0.8, gate:'sting'},
    sting_lose:  {bus:'fx', vol:0.75, gate:'sting'},   // full time with every human on the beaten side
    sting_trophy:{bus:'fx', vol:0.8, gate:'sting'},
    sting_medal: {bus:'fx', vol:0.8, gate:'sting'},
    sting_anthem:{bus:'fx', vol:0.8, gate:'sting'},   // the walkout (js/show.js)
    // the crowd
    crowd_bed_calm:{bus:'crowd'},
    crowd_bed_busy:{bus:'crowd'},   // no stand-in of its own: the synthesized bed crossfades calm into wild
    crowd_bed_wild:{bus:'crowd'},
    crowd_ooh:     {bus:'crowd', vol:0.55, pitch:0.04, volJ:0.1,  send:1,   gate:'react', exc:0.30},
    crowd_gasp:    {bus:'crowd', vol:0.45, pitch:0.04, volJ:0.1,  send:1,   gate:'react', exc:0.20},
    crowd_groan:   {bus:'crowd', vol:0.55, pitch:0.04, volJ:0.1,  send:1,   gate:'react', exc:0.12},
    crowd_cheer:   {bus:'crowd', vol:0.6,  pitch:0.03, volJ:0.1,  send:1,   gate:'react', exc:0.6},
    crowd_roar:    {bus:'crowd', vol:0.65, pitch:0.03, volJ:0.08, send:1,   gate:'react', exc:1},
    crowd_applause:{bus:'crowd', vol:0.8,  pitch:0.03, volJ:0.1,  send:1.2},   // claps are spiky: a low RMS for their peak
    crowd_jeer:    {bus:'crowd', vol:0.5,  pitch:0.04, volJ:0.1,  send:1,   gate:'react', exc:0.1, syn:false},
    // menus
    ui_move:  {bus:'ui', vol:0.7, pitch:0},
    ui_value: {bus:'ui', vol:0.7, pitch:0},
    ui_tab:   {bus:'ui', vol:0.8},
    ui_click: {bus:'ui', vol:0.8},
    ui_back:  {bus:'ui', vol:0.8},
    ui_open:  {bus:'ui', vol:0.8},
    ui_error: {bus:'ui', vol:0.8},
    ui_start: {bus:'ui', vol:0.9},
    ui_rod:   {bus:'ui', vol:0.6, pitch:0},
    ui_wipe:  {bus:'ui', vol:0.6, syn:false}
   }
  },

/* ---- ball types ----------------------------------------------------- */
  // per ball: name (HUD copy), colour, mass, max speed, trail; an `audio` block overrides the synthesised contact sounds
  ballTypes:{
   classic:{
      name:'CLASSIC',col:0xf9f7f2,em:0x000000,
      mass:2.,maxV:250,w:100,trail:'#ffffff',
      audio:{
         kick:{noiseDur:.06,noiseFreq:380,noiseFreqScale:12,noiseVol:.1,noiseVolScale:.003,noiseVolMax:.4,
               beepFreq:95,beepDur:.09,beepType:'sine',beepVol:.08,beepVolScale:.003,beepVolMax:.25,beepSlide:-45},
         // wall/floor tap: noiseVol = quietest tap, noiseVolScale = growth with impact speed, body* = low thump under hard hits
         wall:{noiseDur:.045,noiseFreq:2200,noiseFreqScale:4,noiseVol:.012,noiseVolScale:.0035,noiseVolMax:.30,q:.9,
               bodyFrom:55,bodyFreq:150,bodyDur:.055,bodyVolScale:.0016,bodyVolMax:.16,bodySlide:-55},
         // Sustained-contact roll: warm floor, thin bright scrape.
         roll:{floor:{vol:.26,freq:250,freqScale:5.0,q:.7},
               wall: {vol:.20,freq:620,freqScale:11,q:1.5}},
         post:{noiseDur:.03,noiseFreq:3200,noiseVolScale:.5,freqs:[523,832,1290,1900],droop:.94,
               attack:.003,decay:.28,vol:.14,volScale:.004,volMax:.5}
      }
   },
   fire:   
      {name:'FIREBALL',col:0xffad62,em:0xff6600,
      mass:0.9,maxV:400,w:14,trail:'#ff8c3a',light:0xff9c00,markMul:1.5,   // scorches harder than a rubber scuff
      // it starts cold and catches fire from being played (js/balls.js fireCharge / chargeUpdate): no charge block = always alight
      charge:{
         per:0.06, perV:0.0006,   // charge a touch adds (full = 1): flat + per u/s the touch changed its speed (a tic-tac touch ~0.075, a strike ~0.18)
         gap:0.12,                // s before the same man's touch counts again (one a touch, not one a substep)
         idle:4, cool:0.1,        // untouched this long, the charge drains this much a second
         burn:10,                 // s it burns once lit, then goes out and charges again (0 = until it leaves play)
         surge:1.25,              // the touch that lights it multiplies its speed by this (never past maxV)
         cap:0.1,                 // per-contact speed ceiling added while it burns (kick.cap: a lit ball is struck harder)
         label:'ON FIRE'          // the notice when it lights
      },
      audio:{
         kick:{noiseDur:1.2,noiseFreq:8000,noiseFreqScale:14,noiseVol:.07,noiseVolScale:.05,noiseVolMax:.22,
               beepFreq:1500,beepDur:.6,beepType:'sine',beepVol:.0,beepVolScale:.002,beepVolMax:.0,beepSlide:-80,attack:.08,decay:1.1,},
         wall:{noiseDur:.05,noiseFreq:2800,noiseFreqScale:6,noiseVol:.014,noiseVolScale:.0025,noiseVolMax:.16,q:.7,
               bodyFrom:70,bodyFreq:120,bodyDur:.07,bodyVolScale:.0012,bodyVolMax:.10,bodySlide:-40},
         roll:{floor:{vol:.30,freq:420,freqScale:7,q:.5},          // airy hiss
               wall: {vol:.24,freq:1100,freqScale:16,q:.9}},
         post:{noiseDur:.04,noiseFreq:4000,noiseVolScale:.6,freqs:[587,932,1397,2100],droop:.93,
               attack:.003,decay:.8,vol:.15,volScale:.005,volMax:.35}
      }
   },
   cannon: {
      name:'CANNONBALL',col:0x000000,em:0x000000,
      mass:20,maxV:150,w:50,trail:'#000000',
      audio:{
         kick:{noiseDur:.15,noiseFreq:640,noiseFreqScale:4,noiseVol:.003,noiseVolScale:.004,noiseVolMax:.2,
               beepFreq:70,beepDur:.2,beepType:'sine',beepVol:.08,beepVolScale:.005,beepVolMax:.25,beepSlide:-30},
         wall:{noiseDur:.075,noiseFreq:900,noiseFreqScale:2.5,noiseVol:.02,noiseVolScale:.004,noiseVolMax:.38,q:1.1,
               bodyFrom:30,bodyFreq:85,bodyDur:.12,bodyVolScale:.0028,bodyVolMax:.30,bodySlide:-30},
         roll:{rate:.62,                                           // the recorded roll loops play this much slower
               floor:{vol:.42,freq:130,freqScale:2.2,q:1.0},       // low grinding rumble
               wall: {vol:.34,freq:300,freqScale:5,q:1.8}},
         post:{noiseDur:.04,noiseFreq:2200,noiseVolScale:.4,freqs:[328,523,784,1100],droop:.95,
               attack:.004,decay:.32,vol:.2,volScale:.006,volMax:.6}
      }
   },
   split:  {
      name:'SPLIT BALL',col:0xd2adff,em:0x9356dd,
      mass:2,maxV:250,w:10,splits:true,trail:'#c39bff',
      audio:{
         kick:{noiseDur:.06,noiseFreq:380,noiseFreqScale:12,noiseVol:.1,noiseVolScale:.003,noiseVolMax:.4,
            beepFreq:95,beepDur:.09,beepType:'sine',beepVol:.08,beepVolScale:.003,beepVolMax:.25,beepSlide:-15},
         // wall/floor tap: noiseVol = quietest tap, noiseVolScale = growth with impact speed, body* = low thump under hard hits
         wall:{noiseDur:.045,noiseFreq:2200,noiseFreqScale:4,noiseVol:.012,noiseVolScale:.0035,noiseVolMax:.30,q:.9,
               bodyFrom:55,bodyFreq:150,bodyDur:.055,bodyVolScale:.0016,bodyVolMax:.16,bodySlide:-55},
         // Sustained-contact roll: warm floor, thin bright scrape.
         roll:{floor:{vol:.26,freq:250,freqScale:5.0,q:.7},
               wall: {vol:.20,freq:620,freqScale:11,q:1.5}},
         post:{noiseDur:.03,noiseFreq:3200,noiseVolScale:.5,freqs:[523,832,1290,1900],droop:.94,
               attack:.003,decay:.28,vol:.14,volScale:.004,volMax:.5}
      }
   },
   knuckle: {
      // Flutter ball: side-spin re-rolled on a short timer so the flight weaves.
      name:'KNUCKLEBALL',col:0xa1f1ff,em:0x3883aa,
      mass:2,maxV:250,w:0,trail:'#8fffda',light:0x7ce9ff,
      knuckle:{every:[0.3,0.8], kick:1.5, max:2.2}, // re-roll spin every [lo,hi]s by ±kick, clamped to ±max
      audio:{
       kick:{noiseDur:.05,noiseFreq:1200,noiseFreqScale:6,noiseVol:.05,noiseVolScale:.0025,noiseVolMax:.3,
             beepFreq:100,beepDur:.1,beepType:'sine',beepVol:.07,beepVolScale:.03,beepVolMax:.24,beepSlide:60},
       wall:{noiseDur:.045,noiseFreq:2600,noiseFreqScale:5,noiseVol:.011,noiseVolScale:.0032,noiseVolMax:.26,q:1.0,
             bodyFrom:58,bodyFreq:165,bodyDur:.05,bodyVolScale:.0014,bodyVolMax:.14,bodySlide:-60},
       roll:{floor:{vol:.24,freq:290,freqScale:6,q:.8},
             wall: {vol:.19,freq:780,freqScale:13,q:1.7}},
       post:{noiseDur:.03,noiseFreq:3400,noiseVolScale:.5,freqs:[622,988,1480,2200],droop:.93,
             attack:.003,decay:.26,vol:.13,volScale:.004,volMax:.48}
      }
   },
   golden: {
      name:'GOLDEN BALL · ×2',col:0xffe67c,em:0xb89a00,
      mass:2,maxV:300,w:5,value:2,trail:'#ffd75e',metal:.85,
      audio:{
         kick:{noiseDur:.15,noiseFreq:640,noiseFreqScale:4,noiseVol:.003,noiseVolScale:.004,noiseVolMax:.2,
            beepFreq:70,beepDur:.2,beepType:'sine',beepVol:.08,beepVolScale:.005,beepVolMax:.25,beepSlide:-30},
      wall:{noiseDur:.075,noiseFreq:900,noiseFreqScale:2.5,noiseVol:.02,noiseVolScale:.004,noiseVolMax:.38,q:1.1,
            bodyFrom:30,bodyFreq:85,bodyDur:.12,bodyVolScale:.0028,bodyVolMax:.30,bodySlide:-30},
      roll:{floor:{vol:.42,freq:130,freqScale:2.2,q:1.0},       // low grinding rumble
            wall: {vol:.34,freq:300,freqScale:5,q:1.8}},
      post:{noiseDur:.04,noiseFreq:2200,noiseVolScale:.4,freqs:[328,523,784,1100],droop:.95,
            attack:.004,decay:.32,vol:.2,volScale:.006,volMax:.6}
      }
   },
  },

  ballReflect:{on:true,res:32,
   every:1,          // frames between steps
   faces:2,          // cube faces drawn a step (6 = the whole cube at once); fewer = cheaper and steadier, a full turn takes 6/faces steps
   near:1,far:300,intensity:1},

  /* ---- debug / toggles -------------------------------------------------- */
  debug:{
   useBallModel:true,  // true = use the ball GLB, false = a generated sphere
   fractureFx:true,     // false = skip the explosion GLBs and vanish instantly
   roomEditor:true,
        // true = F2 opens the room editor (js/roomedit.js)
   figEditor:true,      // true = F4 in the menus opens the Figurine Sizer (js/figedit.js)
   // the assist ledger (js/assists.js): F9 counts every player-side assist as it acts and tags it over the rod
   assistLog:{
    on:true,            // false = F9 does nothing (the player build)
    gap:0.3,            // an assist quiet this long (s) counts again the next time it acts
    tagT:1.1,           // a tag stays over the rod this long after the assist last acted (s)
    font:13,            // tag text size (px at 1x)
    lift:7,             // tags sit this far above the rod (table units)
    keep:20,            // matches kept for COPY
    saveEvery:10,       // s between saves while it is on
    panel:'pause'       // 'pause' = the table shows in pause, on the win board and with C up; 'always' = in play too
   },
  },

 /* ---- power-up types ------------------------------------------------- */
 // `col` is the pickup mesh/particle colour and the tint of its HUD tab mark (HUD_FX in hud.js)
 puTypes:[
   {key:'boost',label:'POWER HITS',col:0xfff04d},
   {key:'freeze',label:'RIVALS FROZEN',col:0x7ae4ff},
   {key:'big',label:'BIG GOAL',col:0x7dff8a}
 ],

 /* ---- renderer / light transfer -------------- */
 render:{
   toneMapping:'neutral',         // 'none' | 'linear' | 'reinhard' | 'cineon' | 'aces' | 'agx' | 'neutral' (world.js TONEMAP)
   exposure:1.0,                  // neutral at 1.3 ≈ reinhard at 1.08 in brightness
   roomLight:{ gain:1.15, reach:3, decay:2, minDist:20, max:0 },
   roomLightPool:{ pad:{point:1,spot:1,dir:0}, max:12, shadow:{point:1,spot:2,dir:0} },
   
   shadow:{ bias:-0.0002, normalBias:0.1, left:-76, right:76, top:80, bottom:-80, far:260,
            type:'pcf', mapSize:2048, autoUpdate:false, roomMapSize:2048, casterFrac:0.5,
            // room light shadows (world.js rlpShadowFit): a spot's shadow camera is narrowed (focus) to this box round the table, its normal bias sized to the texel there
            room:{ padX:8, padZ:4, top:18, margin:1.06, maxHalf:1.4, nb:0.6, bias:-0.0002, int:1 },
            quality:{
              // roomRadius = PCF blur of room-light shadows in texels (higher = softer edge, hides stair steps)
              low :{ mapSize:2048, type:'pcf', radius:1, bias:-0.0002, normalBias:0.1, casterFrac:0, roomRadius:2 },
              high:{ mapSize:2048, type:'pcf', radius:2.5, bias:-0.0001, normalBias:0.07, casterFrac:0, roomRadius:3.5 }
            } },
   idle:{ on:true, hz:4, settle:0.4, phases:['menu'], camEps:0.01, camRotEps:1e-4 }
 },

 /* ---- layout editor presets (js/layout.js) -------- */
 // the layout editor's preset picker: Default (the screen's CSS), these built-ins, then the player's own (cfg.layoutPresets)
 // author one: arrange a screen, run layExport('<key>') in the console, paste the line into that key's list (keys: menu, menuRules, league, leagueClub, championsCup)
 layoutEditor:{
   presetsMax:8,             // own presets kept per screen
   presets:{}
 },


 /* ---- props (assets/props/) -------- */
 props:{
   on:true,
   folder:'assets/props/',
   manifest:'manifest.json',
   seed:1,
   maxInstances:2048,
   defaults:{ fit:0, scale:1, yaw:0, ground:true },
   lib:{}     // e.g. stool:{src:'pub_stool.glb', fit:11}
 },
 /* ---- rooms / locations ---------- */
 // No comments INSIDE a room entry: the room editor's export (F2) replaces the whole block, and tools/roomlights-harness.js checks for it. Notes on a room go here.
 //   hemi / dir / lights are three's physical units (no legacy pi; spot/point fall off as d^-decay windowed to dist): converted from r128 by a fit over each light's lit range, so decays are below 2
 //   sky: six cube faces <src>_px ... _nz (models.js ensureSky); rot (degrees about y) / int turn and dim it (world.js skyView); the shipped skies have both baked in
 //   open (Void): tools/build_void_asteroid.py then ktx2-encode.mjs, nebula tools/build_nebula_sky.py then sky-encode.mjs; no GLB lights; the sun is ~48° up (at 23° every shadow left its feet), spot shadows at half strength
 //   moon: tools/build_moon_base.py (shapes from the owner's hand-edited tools/build/moon/moon_base.blend; surface sets + light bake from tools/roomlib.py) then ktx2-encode (raw GLB in tools/build/moon/), sky tools/build_moon_sky.py; dir.pos must point along the sky's SUN_DIR (sky-harness); `shots.home` sits low so Earth clears the rim
 //   arcade (Starport Arcade): tools/build_arcade_room.py then ktx2-encode. The room GLB includes the stools from bakedProps. Rebuild after moving them. The overhead spot casts table shadows. Sky: tools/build_arcade_sky.py then sky-encode.
 //   saucer: tools/build_saucer_room.py then ktx2-encode (raw GLB in tools/build/saucer/), sky tools/build_saucer_sky.py then sky-encode. Rebuild after moving stools: they cast baked contact and spill shadows. One live table shadow spot and one cool fill; cached reflection cards follow the bay, bar and jukebox.
  rooms:{
   open:{
      name:'Void', folder:'assets/rooms/void/', glb:'fuzeball_room_void.glb', backdrop:false, reflect:false,
      bg:0x05060f, fog:[210,440],
      sky:{src:'assets/rooms/void/sky/nebula',int:1.03,rot:111},
      hemi:{sky:0xe8eeff,ground:0x5d5347,int:0.96,on:true},
      dir:{color:0xffead0,int:1.04,pos:[-140,185,-90],on:true,shadow:false,shadowInt:0.85},
      env:{shell:0x2e495d,panels:[[0x88c5d4,-250,30,-110,260,120],[0xdda762,250,30,110,260,120],[0x4b88a3,0,150,-250,340,90],[0xeff6ff,0,155,0,150,150]]},
      lights:[
        {type:'spot', pos:[76,37,-47.51], look:[12,0,5], color:0xb7dafa, int:64, dist:168, decay:0.85, angle:0.68, penumbra:0.68, shadow:true, shadowInt:1},
        {type:'spot', pos:[-75,37,-47.51], look:[-12,0,5], color:0xffd9b0, int:57, dist:168, decay:0.85, angle:0.68, penumbra:0.68, shadow:true, shadowInt:1}
      ],
      props:[],
      led:{idle:'rainbow'}
   },
   saucer:{
      name:'Saucer-Bar', folder:'assets/rooms/saucer/', glb:'fuzeball_room_saucer.glb', reflect:false,
      light:{gain:0,reach:0},
      bg:0x04070b, fog:[800,1600],
      sky:{src:'assets/rooms/saucer/sky/saucer'},
      hemi:{sky:0xc7d7dc,ground:0x7f6a58,int:0.56,on:true},
      dir:{color:0xf9e6bd,int:0.55,pos:[29,100,-81],on:true,shadow:false,shadowInt:1},
      env:{shell:0x3b4b55,panels:[[0xffe9d2,30,25,-230,46,92],[0xffe0c1,89,25,-214,46,92],[0xffebd6,141,25,-184,46,92],[0xf6d4b9,184,25,-141,46,92],[0x86cec8,-139,35,-37,55,8],[0x86cec8,-104,35,-101,55,8],[0x86cec8,-50,35,-135,55,8],[0xe7ae6d,-165,-7,0,35,54],[0xf1ece2,0,128,0,108,108]]},
      lights:[
        {type:'spot', pos:[0,88,-39], look:[0,1,0], color:0xffd8a9, int:740, dist:159, decay:1.15, angle:0.62, penumbra:0.55, shadow:true, shadowInt:1},
        {type:'spot', pos:[-53,62,8], look:[-25,0,0], color:0xc4d9e8, int:205, dist:132, decay:1.1, angle:0.64, penumbra:0.86, shadow:false, shadowInt:0}
      ],
      props:[
        {prop:'fuzeballSaucerStool', at:[
          [-124.2,-52,-30.97,1.33,1],
          [-149.63,-52,-10.46,1.5,1],
          [-83.2,-52,-89.23,0.75,1],
          [-52.47,-52,117.85,0.42,1],
          [-22.05,-52,-125.07,0.17,1],
          [147.72,-52,-26.05,-1.4,1],
          [11.5,-52,-131.5,-0.09,0.8],
          [67.99,-52,-113.15,-0.54,0.8],
          [95.78,-52,-110.19,-0.72,0.8],
          [134.39,-52,-57.05,-1.17,0.8]], castShadow:false}
      ],
      led:{idle:'rainbow'}
   },
   arcade:{
      name:'Starport Arcade', folder:'assets/rooms/arcade/', glb:'fuzeball_room_arcade.glb', reflect:false,
      light:{gain:0,reach:0.2},
      bg:0x100d12, fog:[260,690],
      sky:{src:'assets/rooms/arcade/sky/starport',rot:0},
      hemi:{sky:0xd4cac1,ground:0x89695a,int:0.78,on:false},
      dir:{color:0xf1c4a6,int:1.05,pos:[-81,153,0],on:true,shadow:true,shadowInt:1},
      env:{shell:0x473d4b,panels:[[0xffd79b,-250,16,-40,184,56],[0x7ce9f0,-46,28,-236,128,54],[0xf49ac4,114,22,-227,105,40],[0xffeed6,-26,130,89,156,44],[0xb3c0c7,237,37,85,104,60]]},
      lights:[
        {type:'spot', pos:[-101,92,74], look:[-28,-1,-3], color:0xffe3bb, int:260, dist:221, decay:0.75, angle:0.49, penumbra:0.53, shadow:false, shadowInt:0.9},
        {type:'spot', pos:[-145,20,-47], look:[-205,-28,-50], color:0xffb762, int:104, dist:152, decay:0.7, angle:0.98, penumbra:0.65},
        {type:'spot', pos:[237,39,-59], look:[8,6,1], color:0x86c9ff, int:375, dist:300, decay:0.74, angle:0.55, penumbra:0.82},
        {type:'spot', pos:[116,42,-173], look:[130,-42,-105], color:0x93c4ee, int:190, dist:155, decay:0.65, angle:0.73, penumbra:0.87},
        {type:'spot', pos:[101,92,74], look:[28,-1,-3], color:0xffe3bb, int:202, dist:230, decay:0.8, angle:0.49, penumbra:0.53, shadow:true, shadowInt:0.96}
      ],
      bakedProps:[
        {prop:'fuzeballArcadeStool', at:[
          [-176,-44,-107,0,1],
          [-170,-44,-52,0,1],
          [-174,-44,6,0,1],
          [-176,-44,-159,0.32,1],
          [-122,-44,-165,0.14,1],
          [-49,-44,-161,-0.35,1],
          [113,-44,-162,0.42,1],
          [222,-44,-69,1.51,1],
          [224,-44,44,1.98,1]], jitter:{x:4,z:6}, seed:6}
      ],
      props:[],
      led:{idle:'rainbow'}
   },
   moon:{
      name:'Moon Base', folder:'assets/rooms/moon/', glb:'fuzeball_room_moon.glb', reflect:true,
      bg:0x000000, fog:[900,1000],
      sky:{src:'assets/rooms/moon/sky/moon'},
      shots:{home:[-9,29,147,-14,26,-30]},
      hemi:{sky:0xeff2f5,ground:0xc8ccd0,int:1.02,on:true},
      dir:{color:0xfffaf2,int:3.45,pos:[-91.9,82.7,40.2],on:true,shadow:true},
      env:{shell:0x1c1c22,panels:[[0xfffaf2,-250,140,110,120,120],[0xa09e9a,0,-200,0,500,500],[0xb0d4ff,60,60,-250,60,60]]},
      lights:[
        {type:'spot', pos:[-54,46,-22], look:[-53,0,0], color:0xf9fbfb, int:28.3, dist:104, decay:0.65, angle:0.85, penumbra:0.78, shadow:false},
        {type:'spot', pos:[0,55,8], look:[0,0,0], color:0xf9fbfb, int:32.8, dist:108, decay:0.75, angle:0.9, penumbra:0.8, shadow:false},
        {type:'spot', pos:[54,46,-22], look:[53,0,0], color:0xf9fbfb, int:28.3, dist:104, decay:0.65, angle:0.85, penumbra:0.78}
      ],
      props:[],
      led:{idle:'rainbow'}
   },
  },
  // British Pub: out of the game while it is reworked; move this entry back into rooms to restore it (a saved cfg.room 'pub' falls back to the theme's room)
  /*
   pub:{
      name:'British Pub', folder:'assets/rooms/pub/', glb:'fuzeball_room_pub.glb', reflect:true,
      light:{gain:5.45,reach:3.2},
      lightsOff:['room_light_fire'],
      bg:0x120c07, fog:[190,410],
      hemi:{sky:0xffeed1,ground:0x4f3822,int:0,on:true},
      dir:{color:0xffe9c9,int:4.12,pos:[40,90,30],on:false,shadow:false},
      env:{shell:0x5a4932,panels:[[0xffd595,-240,40,-100,260,140],[0xffb976,240,40,100,260,140],[0xfff4e1,0,150,0,160,160]]},
      lights:[
        {type:'spot', pos:[-55,26,0], look:[-40,0,0], color:0xffffff, int:10, dist:101, decay:0.15, angle:0.6, penumbra:0.32, shadow:true},
        {type:'point', pos:[0,36,0], look:[0,0,0], color:0xffffff, int:14.1, dist:83, decay:0.3, angle:0.68, penumbra:0.12, shadow:true},
        {type:'spot', pos:[56,26,0], look:[40,0,0], color:0xffffff, int:10, dist:102, decay:0.15, angle:0.6, penumbra:0.32, shadow:true},
        {type:'spot', pos:[-0.26,97.08,1.86], look:[-0.26,95.61,1.86], color:0xffedcb, int:8.16, dist:225, decay:0.55, angle:0.698, penumbra:0.35}
      ],
      props:[],
      led:{idle:'rainbow',color:0xffdb9b}
   },
  */
  /* ---- atmosphere (js/haze.js): kept out of `rooms` because the room editor's export drops unknown keys ---- */
  // haze: [density at base, height falloff, base y, cap] (exponential height fog, mixed before the room's linear fog); start: clear air this far from the camera; range: none past it (a dome's radius)
  // glow: the haze brightens toward dir (a window, a sun): pow = how tight, str = how bright; lamps: [x,y,z, str, colour, soft radius] light hanging in the air (High)
  // shafts: light through a window or out of a lamp: c centre of the source, u / v its half sides (u split into n panes, each fill wide), d the travel, spread = end size / start size,
  //   round = an elliptic beam (a lamp), pow = fade along it (higher = shorter); all of a room's shafts are one draw
  // motes: dust that shows only in the shafts, near the lamps and in the table light; box [x0,y0,z0, x1,y1,z1], n = share of motes.n; colours are display hex like bg
  atmos:{
   on:true,
   lampsLow:false,           // lamps on the Low tier as well
   shaftNear:40,             // a shaft fades out within this distance of the camera
   motes:{ n:900, size:0.55, minPx:1.1, maxPx:3.2, speed:1.6, wobble:1.4, amb:0.02, table:0.35, shaft:1.6, far:520 },
   table:[0,36,0, 70,40],    // the table light the motes catch: centre, half-x, half-z
   rooms:{
    open:   { haze:[0.006,0.03,-60,0.5], start:70, range:900, color:0x1a1f38, glow:{dir:[-0.8,0.35,-0.5],pow:5,str:0.6,color:0x6a4a3a},
              lamps:[[78,40,-48,0.35,0xffe2b0,10],[-78,40,-48,0.35,0xffe2b0,10]],
              shafts:[{c:[78,40,-48],u:[3.5,0,0],v:[0,0,3.5],d:[-66,-40,53],spread:6,round:true,str:1.4,color:0xffe2b0,pow:1.4},
                      {c:[-78,40,-48],u:[3.5,0,0],v:[0,0,3.5],d:[66,-40,53],spread:6,round:true,str:1.4,color:0xffe2b0,pow:1.4}],
              motes:{box:[-150,-44,-110,150,70,110],color:0xfff0dc,n:0.6} },
    saucer: { haze:[0.005,0.018,-52,0.23], start:95, range:310, color:0x19262a, glow:{dir:[0.49,0.3,-0.82],pow:5,str:0.24,color:0x9a6a3c},
              lamps:[[-103,-22,-100,0.28,0xffb84a,22],[-170,-11,0,0.45,0xff9d45,32]],
              shafts:[{c:[26.4,19,-199],u:[20.8,0,2.7],v:[0,41,0],d:[-96,-59,160],str:0.18,color:0xffc28e,pow:2},
                       {c:[77.5,19,-185],u:[19.4,0,8],v:[0,41,0],d:[-148,-59,108],str:0.29,color:0xffc28e,pow:2},
                      {c:[122,19,-159],u:[16.7,0,12.8],v:[0,41,0],d:[-96,-59,160],str:0.22,color:0xffc28e,pow:2},
                      {c:[159,19,-122],u:[12.8,0,16.7],v:[0,41,0],d:[-96,-59,160],str:0.15,color:0xffc28e,pow:2}],
              motes:{box:[-200,-52,-200,200,100,200],color:0xffe2b8,n:0.65} },
    pub:    { haze:[0,0.02,-40,0], range:500, color:0x120c07, lamps:[], shafts:[], motes:null },
    arcade: { haze:[0.003,0.024,-44,0.19], start:120, range:700, color:0x201721, glow:{dir:[0,-0.25,-0.97],pow:5,str:0.19,color:0x48a3b9},
              lamps:[[-54,8,-178,0.15,0x25bdd0,35],[105,8,-180,0.12,0xeb467e,34],[-202,1,-50,0.15,0xff9a5a,32]],
              shafts:[{c:[-33,18,-196],u:[70,0,0],v:[0,36,0],d:[-36,-65,70],n:3,fill:0.76,str:0.30,color:0x63c8df,pow:2},
                      {c:[245,22,-54],u:[0,0,40],v:[0,25,0],d:[-102,-42,26],n:3,fill:0.74,str:0.39,color:0x9bd4fa,pow:2}],
              motes:{box:[-250,-44,-200,250,90,200],color:0xffe6c8,n:0.62} },
    moon:   { haze:[0.0012,0.045,-42,0.065], start:65, range:170, color:0x1c2230,
              lamps:[], shafts:[],
              motes:{box:[-160,-42,-160,160,25,160],color:0xe8f0ff,n:0.18} }
   }
  },
  // Legacy theme-key → room-id map, for old saves.
  themeToRoom:{classic:'open',royal:'saucer',verdant:'open',neon:'arcade',cyatron:'arcade'},

  /* ---- pitches ------- */
  pitches:{
   pub_classic:      {folder:'assets/pitches/', glb:'pitch_pub_classic.glb',      tex:'pitches/pubClassic.jpeg',      name:'Pub Classic', lines:{mode:'off'}},
   cork:             {folder:'assets/pitches/', glb:'pitch_cork.glb',             tex:'pitches/cork.jpeg',            name:'Cork', lines:{mode:'off'}},
   royal:            {folder:'assets/pitches/', glb:'pitch_royal.glb',            tex:'pitches/royal.jpeg',           name:'Royal Grass', grass:true},
   premier_championship:{folder:'assets/pitches/', glb:'pitch_premier_championship.glb', tex:'pitches/premier_championship.jpeg', name:'Premier Championship', grass:{height:.30,density:3.5}},
   strike:           {folder:'assets/pitches/', glb:'pitch_strike.glb', tex:'pitches/strike.jpeg', name:'Strike'},
   cyatron:          {folder:'assets/pitches/', glb:'pitch_cyatron.glb',          tex:'pitches/cyatron.jpeg',         name:'Cyatron Grid', lines:{mode:'glow'}},
   neon:             {folder:'assets/pitches/', glb:'pitch_neon.glb',             tex:'pitches/neon_nights.jpg',      name:'Neon Nights', lines:{mode:'glow'}},
   verdantia:        {folder:'assets/pitches/', glb:'pitch_verdant.glb',          tex:'pitches/verdantia.jpeg',       name:'Verdantia'},
   champions_green:  {folder:'assets/pitches/', glb:'pitch_champions_green.glb',  tex:'pitches/champions_green.png',  name:'Champions Green', grass:true},
   champions_purple: {folder:'assets/pitches/', glb:'pitch_champions_purple.glb', tex:'pitches/champions_purple.png', name:'Champions Purple', grass:true},
   federation_finals:{folder:'assets/pitches/', glb:'pitch_federation_finals.glb', tex:'pitches/federation_finals.jpeg', name:'Federation Finals'},
   helios_runners: {folder:'assets/pitches/', glb:'pitch_helios_runners.glb', tex:'pitches/helios_runners.jpeg', name:'Helios Runners'},
   moon:             {folder:'assets/pitches/', glb:'pitch_moon.glb',             tex:'pitches/moon.jpeg',            name:'Moon Dust'},   // tools/build_moon_pitch.mjs
   deck:             {folder:'assets/pitches/', glb:'pitch_deck.glb',             tex:'pitches/deck.jpeg',            name:'Deck Plate'},  // tools/build_deck_pitch.mjs
   alien_tech:       {folder:'assets/pitches/', glb:'pitch_alien_tech.glb',       tex:'pitches/alien_tech.jpeg',      name:'Alien Tech', lines:{mode:'glow'}},
   obsidian_volt:    {folder:'assets/pitches/', glb:'pitch_obsidian_volt.glb',    tex:'pitches/obsidian_volt.jpeg',   name:'Obsidian Volt', lines:{mode:'glow'}},
   synaptic_relic:   {folder:'assets/pitches/', glb:'pitch_synaptic_relic.glb', tex:'pitches/synaptic_relic.jpeg', name:'Synaptic Relic'},
   solar_forge:      {folder:'assets/pitches/', glb:'pitch_solar_forge.glb', tex:'pitches/solar_forge.jpeg', name:'Solar Forge', ior:1.29, lines:{mode:'off'}},   // the lava owns the glow; no mask
   circuit_standard: {folder:'assets/pitches/', glb:'pitch_circuit_standard.glb', tex:'pitches/circuit_standard.jpeg', name:'Circuit', ior:1.33},
   silver_circuit:   {folder:'assets/pitches/', glb:'pitch_silver_circuit.glb',   tex:'pitches/silver_circuit.jpeg',  name:'Silver Circuit', ior:1.2222222},
   },

  // ---- blade grass (js/grass.js) ----
  // a pitch opts in with `grass:true` or `grass:{...}` (blade overrides); visual only; units are game units (1 = 1 cm)
  grass:{
   on:true,
   amount:{ low:0.3, high:1 },  // share of the blades drawn per cfg.grass quality ('off' = none)
   blade:{
    height:0.45,    // tallest blade tip above the pitch
    density:4.0,    // blades per unit along each axis (~106k over a 120x68 pitch)
    width:0.1,      // blade breadth at the root (it narrows by a third to the tip)
    slant:0.4,      // the tip: the low top corner stands this fraction of the height below the high one
    lean:0.25,      // random curl across the blade's face at the tip, fraction of its height
    minH:0.45,      // shortest blade, as a fraction of height
    ao:0.55,        // colour at the root (dark) ...
    tip:1.12,       // ... to the tip (a touch brighter)
    sway:0.49,      // idle sway at the tip, fraction of its height
    press:0.85,     // how flat a ball on the floor presses the grass (0..1)
    pressR:2.6,     // radius of that press, units
    seed:7          // lawn layout; the same seed always grows the same lawn
   }
  },

  /* ---- feel: hitstop, camera shake, follow-through, the kick's weight, the goal (js/feel.js) ---- */
  // each part has its own `on`; feel.on:false = the game as it was (the old shake, the plain goal)
  // a hit's strength is the ball's change of speed at one contact (a strike and a blocked shot both count), `from` = 0 .. `full` = 1
 feel:{
  on:true,
  from:55,          // a contact changing the ball's speed by less than this (u/s) is a touch: no feel
  full:170,         // ...this much is a full-strength hit
  gap:0.22,         // s before the same rod's next hit counts (a swing meets the ball many times)
  ai:0.55,          // strength share of an AI rod's hit (the player's own hits land hardest)
  sweet:0.25,       // strength added by a clean centre strike
  hitstop:{
   on:false,          // false = the old positional freeze (CONFIG.camera.hitstop)
   ms:[22,62],      // real-time freeze of the sim at the weakest and the strongest hit (ms)
   min:0.75,        // strength under this gets no freeze
   gap:0.12         // real s after a freeze ends before another may start
  },
  shake:{
   on:true,                 // false = the old positional shake (CONFIG.camera.shakeX / shakeY)
   hit:0.45,                // trauma a full-strength hit adds (0..1)
   decay:2.4,               // trauma lost per second
   pow:1.6,                 // shake = trauma^pow: higher = small hits stay smaller
   rot:[0.6,0.45,0.9],      // yaw, pitch, roll at full trauma (degrees)
   move:0.2,                // camera translation at full trauma (units)
   hz:16,                   // shake frequency
   push:0.45,               // camera shoved along the shot at a full-strength hit (units)
   pushHz:4.5,              // ...spring rate of that shove (critically damped)
   legacy:0.4,              // trauma per unit of the old S.shake (cannon blast, old goal / win paths)
   cine:0.5                 // share on the cinematic camera
  },
  swing:{
   on:true,                 // display only: the drawn leg runs on past a strike's stop and springs back
   decel:20,                // forward speed lost in one frame (rad/s) that reads as a strike stopping
   full:60,                 // ...this much lost gives the whole overshoot
   over:0.28,               // overshoot at a full stop (rad)
   hz:6,                    // spring rate of the overshoot
   damp:0.45,               // ...its damping (under 1 rings once)
   max:0.45                 // the drawn leg never runs further than this past the real one (rad)
  },
  spark:{
   on:true,                 // a flash and a few sparks off a hard hit
   min:0.55,                // strength from which a hit throws them
   n:[3,9], speed:[12,34], life:[0.12,0.3], size:[0.07,0.12], power:2.2,   // spark count, speed, life, size weakest..strongest; brightness
   flash:{ life:0.07, size:[1.4,3.4], power:1.4 }                            // the flash billboard at the contact
  },
  sound:{
   on:true,                                     // a kick drum + snare under the lab's kick take, the same for every ball; the rest of the table ducks under a player's hit
   floor:0.4,                                   // level share of the weakest hit (1 = every hit at full)
   kick:{ f:170, low:46, sweep:0.06, d:[0.2,0.34], v:0.9, click:0.2, drive:3 },   // kick drum: start / end pitch (Hz), pitch drop time (s), length weakest..strongest (s), level, beater click level, saturation (higher = fatter)
   snare:{ f:195, low:165, tone:0.35, d:[0.09,0.17], v:0.5, hi:4200, mid:1700, q:0.6 },   // snare: shell pitch start / end (Hz), shell level share, rattle length weakest..strongest (s), level, wire band centres (Hz), band Q
   ai:0.6,                                      // level share of these layers on an AI rod's hit
   send:0.4,                                    // reverb send of the layers
   duck:{ depth:0.6, hold:0.08, rel:0.25 }      // a player's hit: loops and AI rod bumps dip this far for hold s, back over rel s
  },
  goal:{
   on:true,
   freeze:0,             // s the frame holds with the ball over the line before the blast (0 = blast at once)
   shake:1,                 // trauma of the blast
   after:0.5,               // time-scale through the celebration (null = match.goalSlowmo)
   boom:{ on:true, f:110, low:30, d:0.75, v:0.5 },   // a sub drop under the stinger: start / end pitch (Hz), length (s), level
   spin:{ on:true, turns:2.2, fall:45, speed:220, T:1.1 },   // the blast turns the men: turns at the goal (rounded), falling off over `fall` units, wave speed (u/s), each spin's length (s)
   approach:{ on:true, scale:0.3, lead:0.1, past:3.5, minV:30 }   // slow-mo for a ball past the keeper going in: time-scale, from this long before the line (sim s), clear of the keeper rod by this, speed at least
  }
 },

  /* ---- the show (js/show.js): table boards, pitch line glow, the walkout ---- */
  // optional file: without it the game runs as before. A pitch picks its line mode with CONFIG.pitches.<id>.lines:{mode:'off'|'react'|'glow'}; no entry = lines.mode
 show:{
  on:true,
  shot:{ min:110, jump:0.35 },   // a ball leaving faster than min (km/h), having gained this share of its speed in one frame, goes up on the boards
  board:{
   on:true,
   cols:27, rows:11,            // centred 5x7 digits, including a two-digit score on each side
   w:10.96, h:5.4,              // outer case (u), between the rod collars
   rim:0.32, cut:0.55, bevel:0.08, depth:0.34, // metal lip, clipped corners, edge radius and depth into the rail
   at:[[-15,7.15,-33.72],[15,7.15,-33.72]], // Classic and fallback, glass just ahead of the rail trim
   tables:{
    arena:[[-15,7.04,-33.72],[15,7.04,-33.72]], // between the bowl fillet and the light ring
    circuit:[[-15,8.8,-33.72],[15,8.8,-33.72]]  // taller side wall
   },
   dot:0.39,                    // dot radius as a share of the dot pitch (0.5 = touching)
   gain:2.1, halo:0.16,         // lens brightness and local light under the glass
   off:0x15191e, back:0x080b10, // an unlit dot, the panel between dots
   amber:0xf0b24a,              // the boards' own colour
   speedT:4, goalT:5,           // s a shot's speed / the GOAL scroll stays up
   scroll:16                    // dots per second a scroll moves
  },
  siren:{                        // goal sirens: a beacon either side of each goal on the end wall; a goal spins that end's pair and dims the room
   on:true,
   at:[61.2,11,15.5],           // the +x pair: x, base y, z either side of the goal (the -x pair mirrors)
   tables:{ circuit:[61.2,16.2,15.5], arena:[62.6,10.3,19.5] },   // clear the fully widened Arena mouth
   r:0.7, h:1.3, base:0.4,     // dome radius, dome height, base height (u)
   baseCol:0x1e2026, glass:0x4a2420,   // the base, an unlit dome
   col:null,                    // lit colour; null = the scoring team's
   T:null,                      // s it spins, the fade out inside it; null = match.goalHold
   spin:7.5,                    // rad/s
   beam:{ len:24, r:4.5, gain:0.5, soft:2.5, n:2, tilt:0.08 },   // the sweeping beams: length, end radius (u), brightness, edge softness (higher = a thinner core), how many, tipped down (rad)
   glow:1.6, flash:5,           // the lit dome's emissive, plus this while a beam faces the camera
   dim:0.62,                    // the room's lights fall by this share while a pair spins (0 = no dim)
   fade:{ in:0.12, out:0.7 }    // s
  },
  lines:{
   on:true,
   mode:'react',                // for a pitch with no lines entry
   dir:'assets/pitches/lines/', // <pitch id>.png from tools/pitch-lines.mjs
   glow:0.6,                    // idle glow on 'glow' pitches, x the line's own colour
   breathe:{ amp:0.35, T:3.2 }, // the idle glow swells by this share over T s
   halo:{ lod:1.5, k:0.4 },     // spill round each lit line: mask mip bias (higher = wider), strength
   flood:{ speed:110, width:22, tail:46, T:2.6, gain:0.7, tint:1 },   // a goal: front speed (u/s), soft front, trailing fade (u), length (s), emissive peak, how far the lines turn the scorer's colour (0..1); from the end it went in
   pulse:{ speed:62, width:7, T:1.5, gain:4, col:0xffe7b8 } // a kickoff: a ring out of the centre circle
  },
  walk:{
   on:true,
   T:{ full:9, short:4.5 },     // length (s); cfg.walkout picks one or off
   spin:{ T:0.9, turns:1 },     // each rod's flourish as the camera passes it
   posW:4.5, lookW:5.5,         // spring rates the camera follows the path at (higher = tighter)
   // [u 0..1, x,y,z, lookX,lookY,lookZ], red's goal at -x, the near side +z; the play camera is the last key
   path:{
    full:[[0,-94,30,-24,-40,2,0],[0.12,-80,24,-46,-40,4,0],[0.42,30,20,-56,40,4,4],[0.55,86,30,-18,40,4,0],[0.62,86,30,26,38,4,0],[0.85,-22,24,58,-28,4,-4]],
    short:[[0,-92,38,30,-30,2,0],[0.6,24,26,60,12,4,0]]
   },
   pass:{ full:[[0.12,0.42],[0.62,0.85]], short:[[0,0.6],[0,0.6]] },     // path u while the camera runs along team 0's / team 1's rods
   cards:{ full:[[0.1,0.5],[0.58,0.92]], short:[[0.08,0.92],[0.08,0.92]], venue:[0.02,0.36] }   // walkout share each team's name card (and the venue line) is up
  }
 },

  /* ---- LED strip fx --------------------------------------------------- */
 leds:{
  idle:'rainbow',   // 'rainbow' = cycle through hues · 'theme' = hold the theme colour
  hueSpeed:0.06,    // rainbow cycle speed (full loops per second)
  baseBright:1.5,   // idle emissive intensity
  pulse:0.4,        // idle brightness wobble amount
  pulseSpeed:4,     // idle brightness wobble speed
  excite:1.8,       // extra brightness driven by crowd noise (Au.exc)
  goalStrobe:5,    // strobe frequency on a goal (Hz)
  goalBright:4.8    // peak emissive during the goal strobe
 },

 /* ---- fx pools ------------------------------------------------------- */
 fx:{ trailSpeed:26, spriteCount:70, particleCount:300, // min speed to trail, sprite pool, particle pool
   rodSleeves:{
    radius:.54, segments:20,
    length:7.2, span:.44,       // maximum sleeve length and share of the player spacing
    shoulder:1.96, gap:.055,    // clear the widest shoulder and the bumper face
    minBand:.5, wallGap:.25,    // room for an end band, limited by remaining travel
    steel:0xa3afb9, glass:0x84939c, trim:0x243039,
    glow:2.2, halo:.46
   },
   railLeds:{
    radius:.97, segments:24,
    bezel:0x57544d, glass:0x26312e, glow:1.1,
    flatInset:1.4, // distance from the pitch edge to the centre of the flat rail
    arena:{        // absolute rod x: [rim z, rim height, outward slope]
     7.5:[37.45,10.3,0], 22.5:[37.45,10.3,0],
     37.5:[37.0,10.3,0], 52.5:[36.15,10.3,0]
    }
   },
   // contact shadows (js/contact.js): a soft dark blob on the pitch under each boot and ball, whatever the lights; sizes in u, fade = height (u) at which it is gone
   contact:{ on:true, foot:{ x:2.0, z:2.0, str:0.45, fade:4, grow:0.25 }, ball:{ r:2.8, str:0.45, fade:8, grow:0.2 }, y:0.03 },
   // resident PointLights effects borrow from, keeping the light count constant (changing it recompiles); overflow drops the glow
   lightPool:3,
   lightReach:0.89,   // a glow's cutoff as a share of its asked radius: fx lights have no distance falloff (decay 0), this window fits r128's linear one
   warmMatch:true, // true = compile every fx a match can fire before kickoff
   // the goal blast: particles and the screen flash (shake, spin, slow-mo, line flood live in CONFIG.feel.goal / CONFIG.show); the scored ball always plays on into the net
   goalFx:{ on:true,
    lights:true,       // the goal lights flash in the team colour, blast or not
    sound:true,        // keep the goal stinger + crowd (Au.goal) when off
    net:{ grav:180, rest:0.22, floorRest:0.3, fric:2.2, poke:4, life:1.6, sink:14, keep:true,   // the ball in the net: gravity, share of speed the side walls and roof give back, floor bounce, roll friction (1/s), impact speed that pokes the cloth, s before it drops out, drop speed (u/s) through the tray, keep = it stays in the net through the celebration (drops out only while play goes on: multi-ball)
     soft:{ k:1400, c:30, max:3.2, fric:3 } },   // the back of the net: spring (a 150 u/s ball sinks ~2 u), damping (higher = deader), deepest it gives (u), drag on a ball sliding across it (1/s)
   },

   /* ---- vfx: GPU particles, blasts and confetti (js/vfx.js) ------------
      power = brightness (1 is a plain lit surface, the core of a goal flash is ~7). Sizes are table units: the ball is 3.8 across, the goal mouth 22.
      Speeds are units/s, lives are seconds; [a,b] is a random range per particle. */
   vfx:{
    on:true,              // false = the old square-point bursts
    sparks:2048, confetti:640, blasts:40,    // pool sizes: the most of each alive at once (the oldest is recycled)
    slow:0.7,             // how much of the goal slow-mo the particles follow (0 = real time, 1 = the game's own clock)
    slowMin:0.3,          // the particle clock never runs slower than this
    grav:110,             // spark gravity
    confG:30, confDrag:1.5,   // confetti falls at confG / confDrag units/s
    gold:0xf0b24a, spark:0xf6ddb0,   // Federation gold and its highlight
    sun:[0.35,1,0.5],     // where confetti catches its light from
    camera:{ on:true, zoom:4, push:1.6, hz:1.6, damp:1 },   // the punch on a hit: degrees of zoom, units shoved along the blast, spring rate, damping (1 = no overshoot)
    flash:0.4,            // peak of the screen flash on a goal (was 0.85, white)

    goal:{
     core:{ size:[12,30], life:0.24, power:5 },                                 // the white-hot flash at the ball
     puffs:{ n:5, size:[5,17], life:[0.5,0.95], power:1.5, spread:[1,6] },      // energy billboards in the team colour: size at birth / at death
     ring:{ size:30, life:0.85, power:1.0 },                                    // the shockwave rolling off the pitch
     sparks:{ n:170, speed:[30,115], drag:[1.3,2.2], life:[0.7,1.7], size:[0.14,0.3], tail:0.055, power:3.6, cone:0.9 },
     glitter:{ n:30, speed:[5,40], drag:[0.8,1.6], life:[1.2,2.6], size:[0.14,0.26], power:3.8 },
     embers:{ n:36, speed:[3,14], life:[1.4,2.8], size:[0.35,0.8], power:1.0 },   // big soft glows lifting off
     fountain:{ n:34, speed:[34,58], life:[0.8,1.3], size:[0.14,0.26], tail:0.06, power:3.4, over:1.1 },   // gold cold-spark fountains off the goal posts (over = seconds they run)
     confetti:{ n:0, speed:[40,100], life:[2.8,4.2], size:[0.1,0.2] },
     light:{ goal:6.3, flash:5.3, decay:3 },
     net:{ pulse:2.4, ripple:1.0, speed:34 },       // the net lights in the team colour and a wave runs across it
     punch:1
    },

    cannon:{   // kept small and short: the man it kills shatters under it and must be seen breaking up
     core:{ size:[4,8], life:0.15, power:3 },
     body:{ size:[7,12], life:0.3, power:0.7 },   // the fireball round the core
     puffs:{ n:3, size:[3,8], life:[0.35,0.6], power:0.8, spread:[1,4] },
     ring:{ size:22, life:0.6, power:0.5 },
     sparks:{ n:70, speed:[25,90], drag:[1.1,2.0], life:[0.5,1.3], size:[0.12,0.24], tail:0.05, power:3.0 },
     embers:{ n:16, speed:[4,18], life:[1.0,2.2], size:[0.35,0.7], power:1.2 },
     flash:{ col:'#ff8a2a', peak:0.18, dur:0.3 },   // the screen flash
     light:3.2,
     punch:0.9
    },

    impact:{ on:true, min:34, full:95, n:[4,14], speed:[10,36], life:[0.22,0.5], size:[0.09,0.16], power:2.6 },   // sparks off a hard hit on a wall or post

    pickup:{
     ring:{ size:17, life:0.6, power:1.8 },
     sparks:{ n:48, speed:[16,50], life:[0.6,1.2], size:[0.14,0.28], power:3.6 },
     glitter:{ n:30, speed:[3,20], life:[0.9,1.8], size:[0.14,0.24], power:3.6 }
    },

    finale:{
     board:2.6,                 // seconds the full-time board waits while it plays (0 = straight in; a key or click skips); with particles off it is 0
     rings:{ n:3, gap:0.32, life:1.2, size:62, power:1.0 },     // pulses rolling off the centre spot
     cannons:{ pieces:24, sparks:16, volleys:2, gap:0.55, speed:[45,100], life:[3.0,4.4], size:[0.2,0.45] },   // per corner
     fountains:{ n:4, per:30, over:2.2, speed:[40,66], life:[0.9,1.5], power:3.4 },    // per rail, gold
     shells:{ n:7, from:0.5, gap:0.38, rise:0.7, sparks:110, glitter:40, speed:[16,46], life:[1.2,2.2], power:3.6, light:1.45 },
     rain:{ n:160, from:0.7, over:2.8, height:[58,95], life:[3.4,5], size:[0.3,0.7] },
     light:6,                   // the goal lights, both ends, in the winner colour
     punch:0.8
    },

    confetti2d:{   // the shower over the board and the menus (league champion, medals); it used to be DOM rectangles
     on:true, cannon:46, speed:[900,1700], grav:700, drag:1.5, fall:300, life:[3.2,5], rain:42, rainFor:2.6, max:260
    }
   },

   heat:{
    on:true,
    from:0.94, full:1.0,
    col:0xff7147,
    glow:1.5,
    tint:0.3,
    pulse:7, pulseAmt:0.22,
    trail:0.8
   },

   /* ---- ice: the frost power-up's block on every slowed man (js/ice.js) ----------
      Sizes are table units: a figurine is ~10 tall, the ball 3.8 across. The block is fitted to the figurine's own outline, so it follows any model. */
   ice:{
    on:true,                 // false = frost slows the rods and shows nothing on the men
    col:0xb2d8ed,            // tint through the cloudy faces
    deep:0x5898b9,           // tint on the inner walls
    glow:0x9dd5ef,           // a little light so the ice reads in dark rooms
    glowK:0.14,
    opacity:0.80, back:0.31, // peak opacity before the frost, fracture and edge masks
    rough:0.23, env:1.6,     // surface roughness and room reflections
    rim:{ col:0xd8f3ff, power:2.3, k:0.92 },
    grow:0.28,               // seconds a block takes to form
    warn:2.0, flicker:16,    // the last seconds it pulses (flicker in rad/s)

    fit:{
     bands:12,               // slices of the figurine measured to fit the block
     zone:5.0, ramp:3.0,     // height the ball can reach (the block hugs the figure there), then how far it takes to open out
     pad:[0.32,0.52],        // clearance round the figure: at the feet / up in the body
     block:0.10,             // above the zone: how far it fills out toward the widest part of the figure
     chamfer:[0.22,0.46], jitter:[0.025,0.06],   // bevels and slight asymmetry
     maxHalfZ:5.0,           // never wider across the rod than this (a MID's men are 11.9 apart)
     gap:0.25,               // how far the base floats off the pitch
     top:0.18, roof:0.65, roofIn:0.64,   // wall above the head, the crown's rise, how far it pulls in
     variants:3,             // seeded shapes per team, so the men do not look stamped
     foot:true               // never cut inside the physical foot box
    },

    glint:{ every:0.32, size:0.24, power:1.8 },   // a twinkle somewhere on the frozen team every N seconds
    form:{ puff:[0.28,0.45], size:[1.5,3.8], glints:3 },   // condensation and a few chips as the shell sets
    shatter:{ pieces:8, speed:[6,18], up:[3,10], size:[0.45,0.95], glints:6, puff:true, flash:true,
     cols:[0xcdf1ff, 0x9fdcff, 0xe6f8ff, 0x7ec8f5] },   // per man: chunks thrown out of the block, glints (cols), a flash and a puff of mist
    shards:{ max:160, grav:140, drag:0.7, bounce:0.35, spin:[3,12], life:[1.3,2.1], fade:0.35, opacity:0.78 },   // the chunks: pool size, fall, how much each bounce keeps, tumble rad/s, how long they lie, the shrink at the end
    hot:0xe0f8ff, body:0x7fc4ee,   // the mist's bright core and its body
   },

   /* ---- boost: a power hit you can see (js/boost.js) ---------------------------------------
      A boosted rod's strike that leaves fast: a flash, a ring and sparks off the ball, a small camera punch, and a gold comet behind the ball.
      Speeds are units/s (a plain kick leaves at ~87), sizes table units. */
   boost:{
    on:true,                 // false = boost raises the hit and shows nothing
    col:0xfff04d,            // the boost colour (the pickup's)
    hot:0xfff6c8,            // the white-hot core of the flash and the brightest sparks
    min:50, full:120,        // the slowest exit speed that counts as a power hit / the speed that gets the whole effect
    gap:0.5,                 // seconds before the same rod can fire again: one a swing
    flash:{ life:0.14, size:[3,7], power:2.2 },
    ring:{ life:0.38, size:[5,9], power:0.7 },
    sparks:{ n:[10,26], speed:[28,75], life:[0.25,0.6], size:[0.12,0.26], power:3.4, tail:0.05, cone:0.55 },   // n and speed scale with the exit speed
    trail:{ life:1.4, min:30, fade:0.5, scale:1.35, streaks:2, glints:1, power:3.0, size:[0.14,0.3], streakSize:[0.2,0.4], tail:0.07 },   // the comet: how long it lasts (x0.7 to 1.2 with the hit), the slowest ball that still sheds it, the last seconds it fades over, how much bigger the trail sprite grows, dashes and twinkles a frame, the dash length
    punch:{ k:0.35, gap:0.5 },   // camera punch at full speed (a goal is 1), seconds between punches per team
    light:5.3,               // a pooled light pulse at full speed (0 = none)
    blast:{ flash:{ life:0.12, size:[3,6], power:2.0 }, sparks:{ n:22, speed:[30,85], life:[0.3,0.7], size:[0.12,0.24], power:3.2, cone:0.6 }, punch:0.5, light:4 },   // a power shot through a man (powerups.blast): a small flash and sparks thrown along the shot where he stood, kept small so his shatter reads

    /* the state: while a team is boosted its boots glow, its handle knobs go gold, a wave runs its rods at pickup and the glow stutters out at the end */
    glow:{ max:11, size:4.2, power:2.2, at:{ down:0.6, fwd:0.5 }, lift:1.2, rise:0.18, breath:0.22, hz:1.5,   // one soft point a boot: its size, brightness, where on the boot (from the physics foot box's centre, fitted to the drawn feet: toward the sole / the toe), how far it is drawn toward the camera so the boot does not hide it, seconds to light, how much it breathes and how fast
     pool:{ on:true, size:5.6, len:1.4, power:1.0, y:0.08, fade:3.5 } },   // a gold pool of light on the pitch under each boot: width, stretch along the foot, brightness, height off the pitch, how high the boot lifts before it is gone
    smear:{ v:30, life:0.2, size:0.8, power:1.8 },   // a boot moving faster than v units/s leaves a soft glow behind it every frame
    knob:{ k:0.85, glow:1.0 },                       // the handle knobs: how far toward gold, how much brighter
    wave:{ travel:0.35, stagger:0.1, steps:14, power:3.0, pop:[2.5,5] },   // at pickup: a pulse runs each rod from its handle end over its men in `travel` s, rods `stagger` s apart from the keeper out; a pop (size) at each boot as it passes
    end:{ warn:2.0, cut:0.7, floor:0.12, spit:true, pop:[2,4], power:1.8, sparks:6 },   // the last `warn` s: the glow drops out (cut: how much of the time it is dark by the end, floor: how dim), spits a few sparks as it catches; then a pop at each boot
    gauge:{ glow:4.0, hold:0.12, decay:0.35, delay:0.05 }   // the stamina rings (rod holes): a gold flash as the wave enters the rod, at every catch of the sputter and at the end (how bright, seconds to fade); `hold` is the faint tint while boosted (0 = none), the fill is never touched
   },

   /* ---- fire: the fireball (js/fire.js) ----------------------------------------------
      The ball is molten rock with glowing seams, inside a flame raymarched through a teardrop that streams behind it and rises when it is still.
      Sizes are table units (the ball's radius is 1.9), speeds units/s (a kick leaves at 90-230). `ramp` is the flame's temperature from cool to white-hot. */
   fire:{
    on:true,                 // false = the ball GLB's own material, no flame
    types:['fire'],          // ball types that burn
    max:6,                   // burning balls drawn at once (live balls and replay ghosts)
    steps:24,                // raymarch steps through the flame: more = smoother and dearer
    ramp:[0x6e0e02, 0xff4a0c, 0xffa232, 0xfff0c8],   // embers, flame, bright flame, white-hot
    core:{ crust:0x1c110d, scale:1.8, seam:0.06, seamK:2.6, crawl:0, pulse:3.1, glow:0.06, rim:0.8, rimP:2.4, bump:0.4, rough:0.82 },   // the ball: crust colour, plates across (cells per unit of radius), crack width (share of a plate), their glow, how fast the plates crawl (0 = fixed to the ball) and the glow breathes, the crust's dull glow, the bright edge (strength, how tight), crack relief, crust roughness
    flame:{ shell:1.55, rest:2.4, len:0.05, maxLen:11, rise:24, lift:0.17, drag:1, turn:16, flow:[7,0.4], flowMax:34, stretch:1.0, streak:0.01, streakMax:1.5, scale:0.8, erode:1.6, power:1.3, absorb:0.15, smoke:4, ign:0.35, floor:0.02, fade:1.2 },   // radius round the ball (x the ball's), tail length still (x radius) and per unit/s of speed, the longest; how hard it rises / trails, the least it climbs (sine), how fast it swings round (1/s); how fast the tongues stream (units/s + per unit/s of speed, capped), how long they are along the flow (+ per unit/s of speed); tongue size, how ragged, brightness, how much it soaks up (thick flame saturates; smoke grows toward the tip), seconds a new ball takes to catch, the pitch height it stops at and the height it fades in over
    embers:{ rate:[7,60], ref:120, carry:0.3, speed:[3,11], life:[0.35,0.9], size:[0.1,0.24], power:2.6, rise:-0.18, drag:1.6 },   // shed a second at rest / at `ref` units/s; how much of the ball's speed they keep, their own throw
    flare:{ dv:45, decay:2.8, grow:0.2, pow:0.5, sparks:[8,24], speed:[25,70], power:2.4, flash:[2.5,5] },   // a hit or bounce that changes the speed by over dv in a frame: the flame swells and brightens, settling at `decay` /s, and throws sparks
    light:{ base:3.4, flicker:0.3, up:1.2, flare:1.2 },   // the ball's pooled light: brightness, flicker, height over the ball, extra on a flare
    charge:{ out:0.6, seam:0.04, glow:0.3, smoulder:0.35, ring:{ life:0.4, size:9, power:0.8 } }   // a ball that has to catch (ballTypes.<type>.charge): seconds the flame takes to die when it goes out; the cold core's seam glow, light and embers (share of alight) at full charge, rising with it; the ring off the pitch as it lights
   },

   /* ---- explosion smoke (js/fx.js smokeBurst / smokeUpdate) ----*/
   smoke:{
    on:true,
    count:16,           // pool size — the most puffs that can be alive at once
    burst:4,            // puffs one cannonball throws
    stagger:0.04,       // seconds between them, so the cloud blooms instead of popping
    lifeMin:1.2, lifeMax:2.0,
    sizeMin:3.5, sizeMax:7.0, // width at birth, in table units (the table is 68 across)
    offset:5,           // how far off the blast a puff may start (stops the cloud being one blob)
    grow:2.4,           // how many times wider it ends up
    rise:9,             // upward drift, units/sec
    spread:12,          // sideways speed off the blast
    drag:1.0,           // how fast that sideways push dies away
    spin:1.4,           // turn rate, rad/sec, random direction per puff
    alpha:0.18,         // peak opacity of one puff — the first knob to turn down if the cloud hides too much
    fadeIn:0.1,         // fraction of life spent fading up
    fadeOut:0.45,       // ...and fading out; it holds full in between so the cloud is solid while it opens
    hot:0xff8a3c,       // colour at birth — still lit by the fireball
    cool:0x6a6e78,      // colour it settles to
    coolBy:0.3,         // fraction of life it takes to get there

    /* The dust wave rolling off the floor*/
    ring:{ on:true, life:0.7, from:3, to:18, alpha:0.22, col:0x6b6259, y:0.25, fadeHi:14 }
   },

   marks:{
    on:true,
    count:28,                      // marks on screen at once
    minImp:34, fullImp:80,         // softest hit that leaves anything / hit that leaves the most
    sizeMin:1.3, sizeMax:4.0,      // mark width in table units (the ball is 3.8 across)
    alphaMin:0.22, alphaMax:0.52,  // how dark: softest hit -> hardest
    streak:0.02, streakMax:2.4,    // how much sideways travel smears it / longest smear, x its width
    tilt:22,                       // degrees a square-on hit may lean, so no two look stamped
    hold:36, fade:5,                // seconds at full strength, then seconds fading away
    lift:0.25                      // how far it floats off the wall (stops the two z-fighting)
   },

   /* ---- rod holes as a STAMINA gauge (js/fx.js rodHolesUpdate) ----------*/
   rodHoles:{
    on:true,
    
    fillMin:0.06, fillSoft:0.07,
    /* the COLOUR of the lit part. idle = costing nothing, hot = fully slowed. */
    idle:0x3CB82A, warm:0xffdc91, hot:0xff8484,
    mid:0.55,              // where `warm` sits on the 0..1 cost axis
    gamma:0.75,            // <1 opens up the shallow end, where a default-stamina rod lives
    glow:1.6,              // emissive ADDED to the lit part (the authored material is left alone)
    lerp:6,                // smoothing per second — stops a ring flickering on a noisy value
    pulseFrom:0.70, pulseHz:2.2, pulseDepth:0.45,  // a badly-slowed ring breathes rather than sitting flat

    // a goal flashes the scorer's own ring on the LED strips' clock (fx.js ledUpdate); an own goal flashes the offending rod in `own`
    goal:{ on:true, glow:4.5, dim:0.12, hz:0, hold:0, own:0xbac0ca }
    //         hz 0 = follow the LED strobe rate · hold 0 = follow MATCH.goalHold
   } },

 /* ---- training mode (js/training.js) ---------------------------------- */
 training:{
  spawn:{x:0,z:0},                   // where the first ball drops on entering training
  launch:{speed:60,angle:0,loft:10},  // launcher defaults: speed u/s · angle° (0 = toward +x) · loft u/s
  speedMax:200,                      // launcher speed/loft clamp (keep ≤ ball maxV)
  clampMargin:2,                     // placed balls are clamped this far inside the walls
  ringColor:0x72ffc1                 // click-place ghost ring + panel accent
 },

 // ---- the tutorial (js/tutorial.js) ----
 // training with a lesson plan; offered once before the first Kick Off or League match (cfg.tutSeen), finishing sets cfg.tutDone
 // lesson text: [act] = first binding as a keycap, [mouse] = the mouse, {A} {LT+X} {LB/RB} = pad glyphs
 // `rods` = your rods shown, `start` = the one you hold, `ball` = placement (vx = rolled at you, re-served when it dies; zRod = z from the rod's centre), `check` = the tutCheck test
 // `auto` = auto rod-switch on for the lesson whatever Options says, `row` = a ball lying along the rod is still in play (worked there, not lost), `centre` = its rods start centred
 // `lessons` is the course offered before the first match; `advanced` is its own course, from the Training screen
 tutorial:{
  on:true,
  firstMatch:true,   // offer it before the first Kick Off / League match
  nextDelay:1.1,     // beat between a lesson done and the next one set up (s)
  stuckT:25,         // after this long on one lesson the skip is offered (s)
  serveEvery:3.0,    // a rolled ball is re-served once it has been dead this long (s)
  slideDist:36,      // SLIDE: table units of rod travel to pass
  ttTouches:4,       // TIC-TAC: touches in a row, each by the other man
  ttV:6,             // ...a touch sends the ball along the row at least this fast (u/s)
  rowBand:6,         // a `row` lesson's ball is on the row within this far either side of the rod
  rowIdle:8,         // ...and is re-served only once it has lain there this long (s)
  lessons:[
   {id:'slide',name:'SLIDE',rods:['ATT'],ball:null,check:'slide',
    kbm:'Move the [mouse], or hold [slideUp] and [slideDown], to slide your players across the table.',
    pad:'Push {LS} up and down to slide your players across the table.'},
   {id:'kick',name:'SHOOT',rods:['ATT'],ball:{x:25.4,z:0},centre:true,check:'goal',
    kbm:'Hold [power] and press [kick] to shoot. Put it in the net.',
    pad:'Hold {RT} and press {A} to shoot. Put it in the net.'},
   {id:'raise',name:'RAISE',rods:['ATT'],ball:{x:6,z:0,vx:34},check:'raise',
    kbm:'A ball is coming from behind. Hold [raise] to lift your players and let it through.',
    pad:'A ball is coming from behind. Hold {X} to lift your players and let it through.'},
   {id:'switch',name:'SWITCH RODS',rods:['DEF','MID','ATT'],start:'ATT',ball:null,check:'switch',
    kbm:'Press [rodPrev] and [rodNext] to change rods. Take hold of all three.',
    pad:'Press {LB} and {RB} to change rods. Take hold of all three.'},
   {id:'pass',name:'PASS',rods:['MID','ATT'],start:'MID',ball:{x:-4.9,z:0},lift:false,centre:true,check:'pass',
    kbm:'Tap [kick] to pass the ball up to your attack.',
    pad:'Tap {A} to pass the ball up to your attack.'},
   {id:'pin',name:'PIN',rods:['ATT'],ball:{x:36,z:0,vx:-17},centre:true,check:'pin',
    kbm:'A ball is coming. Hold [finesse] and [raise] to tilt your players and pin it.',
    pad:'A ball is coming. Hold {LT} and {X} to tilt your players and pin it.'},
   {id:'pinShot',name:'PIN SHOT',rods:['ATT'],ball:{x:36,z:0,vx:-17},keep:true,check:'pinShot',
    kbm:'Keep [finesse] held and kick with [kick]. Slide first and it goes in at an angle.',
    pad:'Keep {LT} held and kick with {A}. Slide first and it goes in at an angle.'}
  ],
  advanced:[
   {id:'fwdPin',name:'FORWARD PIN',rods:['ATT'],ball:{x:26.5,z:0},centre:true,check:'fwdPin',
    kbm:'Hold [finesse], then hold [kick] too. Your man reaches over the ball in front of him and pins it under his toe.',
    pad:'Hold {LT}, then hold {A} too. Your man reaches over the ball in front of him and pins it under his toe.'},
   {id:'fwdCatch',name:'FORWARD CATCH',rods:['ATT'],ball:{x:34.5,z:0,vx:-8},centre:true,check:'fwdPin',
    kbm:'A ball is rolling at you. Hold [finesse] and [kick]: the toe lifts, the ball rolls under it, and the foot comes down on it.',
    pad:'A ball is rolling at you. Hold {LT} and {A}: the toe lifts, the ball rolls under it, and the foot comes down on it.'},
   {id:'pinPass',name:'PIN PASS',rods:['MID','ATT'],start:'MID',ball:{x:6,z:0,vx:-17},lift:false,auto:true,centre:true,check:'pinPass',
    kbm:'Pin the ball with [finesse] and [raise], then keep [finesse] held and press [kick]. A kick from the pin is a pass: your attack takes it. Hold [power] as you kick to shoot.',
    pad:'Pin the ball with {LT} and {X}, then keep {LT} held and press {A}. A kick from the pin is a pass: your attack takes it. Hold {RT} as you kick to shoot.'},
   {id:'tictac',name:'TIC-TAC',rods:['ATT'],ball:{x:21,z:9.25,zRod:true},row:true,centre:true,check:'tictac',
    kbm:'Hold [finesse] and your feet turn square. Slide into the ball to tap it to the next man, then tap it back. Four touches in a row.',
    pad:'Hold {LT} and your feet turn square. Slide into the ball to tap it to the next man, then tap it back. Four touches in a row.'},
   {id:'walk',name:'WALK THE BALL',rods:['ATT'],ball:{x:19,z:26},row:true,centre:true,check:'walk',
    kbm:'Keep [raise] held. Press [finesse] to pin the ball and slide it along, let go to lift off, slide the next man over it and pin again. Use all three.',
    pad:'Keep {X} held. Squeeze {LT} to pin the ball and slide it along, let go to lift off, slide the next man over it and pin again. Use all three.'}
  ]
 },

 /* ---- skill trials (js/trials.js) --------- */
 trials:{
  on:true,
  pinTable:true,    
  resultDelay:0.8,

  // ---- drills: goal.kind 'drill', one rod (hold) and one move, read off the ball and the rod each frame (trials.js drillTick) ----
  // goal.move: tictac · pin · place · walk · roll · pinShot · rollShot · ttShot; n how many (tictac: lanes of `per` touches, place: lanes held `hold` s, ttShot: goals after `rally` touches)
  // lane {w, z:[from,to], min, max}: width and the range its centre is drawn in, each lane min..max from the last; serve: a list cycled per ball, each {rel, z, v (toward the rod), vz} as [from,to] ranges, rel/v dir-relative
  drill:{
   rowBand:6,      // a ball within this far either side of the rod (dir-relative x) is on its row
   touchV:6,       // TIC-TAC: a touch sends the ball along the row at least this fast (u/s)
   breakT:2.0,     // ...a ball stopped (under 1 u/s) this long after the last touch ends the rally (s)
   strikeT:1.5,    // ...a shot is out of the tic-tac if its swing starts within this of the last touch (s)
   swingT:0.6,     // a goal belongs to a swing whose last contact came within this of the swing's start (s)
   pinHold:0.3,    // a pin counts once it has held the ball this long (s)
   rollV:5,        // ROLL: the ball let go rolls along the row at least this fast (u/s)...
   rollDz:4,       // ...and is pinned at least this far from where it was let go
   first:0.8,      // beat before a served drill's first ball (s)
   gap:0.7,        // beat between a ball dealt with (or lost) and the next (s)
   reach:1.5,      // a ball inside the pin's windows (shots.pin.back..fwdFront) or this beyond them is in reach
   clear:0.6,      // a lost tic-tac ball is put back in the lane at least this clear of a man's foot
   deadV:3,        // a ball out of reach slower than this (u/s)...
   lostT:1.0,      // ...for this long is lost and put down again (s)
   awayT:3.0,      // ...as is one out of reach this long however fast (s)
   lane:{ color:0xF0B24A, miss:0xef6a4a, y:0.08, mid:0, len:12, edge:0.6, fill:0.3, hold:0.62, pulse:0.35, edgeA:1, flash:0.45 }
   //     the lane on the pitch: colour and its flash on a miss · height · centre (dir-relative x from the rod) and length along the row · edge width · fill alpha at rest, at a full hold, a touch's pulse · edge alpha · flash time (s)
  },
  // a discipline's trials are browsed in sets; a trial with no `set` is in the first
  sets:[
   {id:'match', name:'MATCH'},
   {id:'tictac',name:'TIC-TAC'},
   {id:'pin',   name:'PINS'},
   {id:'walk',  name:'WALK & ROLL'}
  ],

/* ---- the five disciplines  */
   cats:[
   {id:'GK',  name:'GOALKEEPER',sub:'Handle it, then start the move'},
   {id:'DEF', name:'DEFENCE',   sub:'Win it back, then play it long'},
   {id:'MID', name:'MIDFIELD',  sub:'Keep the ball moving'},
   {id:'ATT', name:'ATTACK',    sub:'Finish, and finish fast'},
   {id:'TEAM',name:'TEAM',      sub:'The whole rack, working as one'}
  ],

  list:[
// GK 
   {id:'distro',name:'DISTRIBUTION',cat:'GK',blurb:'Play it out from the back. Six clean balls between your keeper and your defence.',
    seed:70669,table:'classic',
    ball:{type:'classic',x:-48,z:0},
    hold:null,rods:{show:['0|GK','0|DEF']},
    goal:{kind:'stat',stat:'passes',n:6},limit:45,
    medals:{gold:15,silver:25,bronze:40}},

// THE SHOT-STOPPING TRIAL
   {id:'lastline',name:'THE LAST LINE',cat:'GK',blurb:'Ten attacks, one keeper, no defenders. Keep out as many as you can.',
    seed:96331,table:'classic',
    ball:{type:'classic',x:-27.2,z:0},
    hold:'GK',rods:{show:['0|GK','1|GK','1|DEF','1|MID','1|ATT']},
    ai:[false,true],diff:'pro',
    goal:{kind:'saveRun',n:10,attemptT:14,serveDelay:1.2,
     spawns:[
      {x:-27.2,z:  0},{x:-26.6,z: -4},{x:-27.6,z:  5},{x:-26.8,z: -8},{x:-28.0,z:  9},
      {x:-26.4,z: -2},{x:-27.4,z: 10},{x:-26.9,z:-10},{x:-28.2,z:  6},{x:-27.0,z: -7}
     ]},
    limit:0,
    medals:{gold:9,silver:7,bronze:5}},

// DEF
   {id:'longball',name:'THE LONG BALL',cat:'DEF',blurb:'Twice from your own defence, past a keeper who never moves.',
    seed:83117,table:'classic',
    ball:{type:'classic',x:-34,z:0},
    hold:'DEF',rods:{show:['0|DEF','1|GK']},
    goal:{kind:'goals',n:2},limit:60,
    medals:{gold:18,silver:30,bronze:48}},
   {id:'dTtLane',name:'TIC-TAC LANE',cat:'DEF',set:'tictac',blurb:'Work the ball between your two defenders and keep every touch inside the lane. Four touches and it moves.',
    seed:52203,table:'classic',
    ball:{type:'classic',x:-39,z:0},
    hold:'DEF',rods:{show:['0|DEF']},
    goal:{kind:'drill',move:'tictac',n:3,per:4,lane:{w:20,z:[-12,12],min:9}},limit:75,
    medals:{gold:18,silver:32,bronze:54}},
   {id:'dTtShot',name:'TIC-TAC STRIKE',cat:'DEF',set:'tictac',blurb:'Three touches between your defenders, then shoot the length of the table. Two goals.',
    seed:52229,table:'classic',
    ball:{type:'classic',x:-35,z:0},
    hold:'DEF',rods:{show:['0|DEF']},
    goal:{kind:'drill',move:'ttShot',n:2,rally:3},limit:135,
    medals:{gold:32,silver:57,bronze:97}},
   {id:'dBackPin',name:'BACK PIN',cat:'DEF',set:'pin',blurb:'Balls come at your defence on different lines. Tilt back and pin five of them under the foot.',
    seed:52251,table:'classic',
    ball:{type:'classic',x:-24,z:0},
    hold:'DEF',rods:{show:['0|DEF']},
    goal:{kind:'drill',move:'pin',pin:'back',n:5,serve:[{rel:[12.5,14],z:[-26,26],v:[11,17],vz:[-1.5,1.5]}]},limit:60,
    medals:{gold:15,silver:21,bronze:32}},
   {id:'dFwdPin',name:'FORWARD PIN',cat:'DEF',set:'pin',blurb:'Reach over the ball in front of a defender and pin it under the toe. Some lie still, some roll in.',
    seed:52277,table:'classic',
    ball:{type:'classic',x:-33.5,z:6},
    hold:'DEF',rods:{show:['0|DEF']},
    goal:{kind:'drill',move:'pin',pin:'fwd',n:5,serve:[{rel:[3.6,4.6],z:[-24,24]},{rel:[11,13],z:[-24,24],v:[5,9]}]},limit:60,
    medals:{gold:11,silver:15,bronze:23}},
   {id:'dPlace',name:'PIN AND PLACE',cat:'DEF',set:'pin',blurb:'Pin the ball and carry it into the lane. Hold it there and the lane moves across the table.',
    seed:52303,table:'classic',
    ball:{type:'classic',x:-41.1,z:0},
    hold:'DEF',rods:{show:['0|DEF']},
    goal:{kind:'drill',move:'place',n:4,hold:1,lane:{w:6,z:[-26,26],min:14}},limit:75,
    medals:{gold:18,silver:31,bronze:53}},
   {id:'dPinShot',name:'PIN SHOT',cat:'DEF',set:'pin',blurb:'Pin the ball as it comes, then hold power and kick to shoot from the pin, the length of the table. Three goals.',
    seed:52329,table:'classic',
    ball:{type:'classic',x:-24,z:0},
    hold:'DEF',rods:{show:['0|DEF']},
    goal:{kind:'drill',move:'pinShot',n:3,serve:[{rel:[12.5,14],z:[-16,16],v:[11,16],vz:[-1,1]}]},limit:60,
    medals:{gold:12,silver:16,bronze:25}},
   {id:'dWalk',name:'WALK THE LINE',cat:'DEF',set:'walk',blurb:'Pin, lift off, pin with the other defender. Across and back again.',
    seed:52351,table:'classic',
    ball:{type:'classic',x:-41.1,z:-6},
    hold:'DEF',rods:{show:['0|DEF']},
    goal:{kind:'drill',move:'walk'},limit:60,
    medals:{gold:6,silver:9,bronze:16}},
   {id:'dRoll',name:'ROLL CALL',cat:'DEF',set:'walk',blurb:'Carry the ball on the pin, let it roll across the gap and pin it with the other defender. Three rolls.',
    seed:52377,table:'classic',
    ball:{type:'classic',x:-41.1,z:-6},
    hold:'DEF',rods:{show:['0|DEF']},
    goal:{kind:'drill',move:'roll',n:3},limit:60,
    medals:{gold:15,silver:26,bronze:45}},
   {id:'dRollShot',name:'ROLL AND FIRE',cat:'DEF',set:'walk',blurb:'Roll it to the other defender, pin it, hold power and kick to shoot the length of the table. Two goals, each off a roll.',
    seed:52399,table:'classic',
    ball:{type:'classic',x:-41.1,z:-6},
    hold:'DEF',rods:{show:['0|DEF']},
    goal:{kind:'drill',move:'rollShot',n:2},limit:75,
    medals:{gold:16,silver:28,bronze:49}},

//  MID
   {id:'onetwo',name:'ONE-TWO',cat:'MID',blurb:'Five completed passes between your midfield and your attack.',
    seed:52733,table:'classic',
    ball:{type:'classic',x:-3,z:0},
    hold:null,rods:{show:['0|MID','0|ATT']},
    goal:{kind:'stat',stat:'passes',n:5},limit:45,
    medals:{gold:18,silver:28,bronze:40}},
   {id:'mTtLane',name:'TIC-TAC LANE',cat:'MID',set:'tictac',blurb:'Quick touches between two midfielders, every one inside the lane. Four touches and it moves.',
    seed:63203,table:'classic',
    ball:{type:'classic',x:-9,z:5.95},
    hold:'MID',rods:{show:['0|MID']},
    goal:{kind:'drill',move:'tictac',n:3,per:4,lane:{w:8,z:[-20,20],min:6,max:12}},limit:90,
    medals:{gold:21,silver:36,bronze:62}},
   {id:'mTtShot',name:'TIC-TAC STRIKE',cat:'MID',set:'tictac',blurb:'Three touches along the midfield, then shoot. Two goals.',
    seed:63229,table:'classic',
    ball:{type:'classic',x:-5,z:5.95},
    hold:'MID',rods:{show:['0|MID']},
    goal:{kind:'drill',move:'ttShot',n:2,rally:3},limit:60,
    medals:{gold:8,silver:14,bronze:24}},
   {id:'mBackPin',name:'BACK PIN',cat:'MID',set:'pin',blurb:'Balls roll into midfield on different lines. Tilt back and pin five of them under the foot.',
    seed:63251,table:'classic',
    ball:{type:'classic',x:6,z:0},
    hold:'MID',rods:{show:['0|MID']},
    goal:{kind:'drill',move:'pin',pin:'back',n:5,serve:[{rel:[12.5,14],z:[-26,26],v:[11,17],vz:[-1.5,1.5]}]},limit:60,
    medals:{gold:15,silver:21,bronze:32}},
   {id:'mFwdPin',name:'FORWARD PIN',cat:'MID',set:'pin',blurb:'Reach over the ball in front of a midfielder and pin it under the toe. Some lie still, some roll in.',
    seed:63277,table:'classic',
    ball:{type:'classic',x:-3.5,z:5.95},
    hold:'MID',rods:{show:['0|MID']},
    goal:{kind:'drill',move:'pin',pin:'fwd',n:5,serve:[{rel:[3.6,4.6],z:[-24,24]},{rel:[11,13],z:[-24,24],v:[5,9]}]},limit:60,
    medals:{gold:11,silver:15,bronze:23}},
   {id:'mPlace',name:'PIN AND PLACE',cat:'MID',set:'pin',blurb:'Pin the ball and carry it into the lane. Your midfielders only slide so far: hand it on along the row.',
    seed:63303,table:'classic',
    ball:{type:'classic',x:-11.1,z:5.95},
    hold:'MID',rods:{show:['0|MID']},
    goal:{kind:'drill',move:'place',n:4,hold:1,lane:{w:6,z:[-24,24],min:12}},limit:75,
    medals:{gold:20,silver:35,bronze:60}},
   {id:'mPinShot',name:'PIN SHOT',cat:'MID',set:'pin',blurb:'Pin the ball as it comes, then hold power and kick to shoot from the pin, from halfway. Three goals.',
    seed:63329,table:'classic',
    ball:{type:'classic',x:6,z:0},
    hold:'MID',rods:{show:['0|MID']},
    goal:{kind:'drill',move:'pinShot',n:3,serve:[{rel:[12.5,14],z:[-16,16],v:[11,16],vz:[-1,1]}]},limit:60,
    medals:{gold:11,silver:15,bronze:23}},
   {id:'mWalk',name:'WALK THE LINE',cat:'MID',set:'walk',blurb:'Pin, lift off, pin with the next man. All five midfielders hold it, across the row and back.',
    seed:63351,table:'classic',
    ball:{type:'classic',x:-11.1,z:-18.5},
    hold:'MID',rods:{show:['0|MID']},
    goal:{kind:'drill',move:'walk'},limit:90,
    medals:{gold:20,silver:36,bronze:61}},
   {id:'mRoll',name:'ROLL CALL',cat:'MID',set:'walk',blurb:'Carry the ball on the pin, let it roll along the row and pin it with the next man. Six rolls.',
    seed:63377,table:'classic',
    ball:{type:'classic',x:-11.1,z:-18.5},
    hold:'MID',rods:{show:['0|MID']},
    goal:{kind:'drill',move:'roll',n:6},limit:60,
    medals:{gold:14,silver:24,bronze:41}},
   {id:'mRollShot',name:'ROLL AND FIRE',cat:'MID',set:'walk',blurb:'Roll it from one midfielder to the next, pin it, hold power and kick to shoot. Two goals, each off a roll.',
    seed:63399,table:'classic',
    ball:{type:'classic',x:-11.1,z:-18.5},
    hold:'MID',rods:{show:['0|MID']},
    goal:{kind:'drill',move:'rollShot',n:2},limit:60,
    medals:{gold:11,silver:19,bronze:33}},

// ATT
   {id:'snap',name:'SNAP SHOT',cat:'ATT',blurb:'One ball, one empty net. How fast can you put it away?',
    seed:10231,table:'classic',
    ball:{type:'classic',x:26.5,z:0},
    hold:'ATT',rods:{show:['0|ATT']},
    goal:{kind:'goals',n:1},limit:0,
    medals:{gold:2,silver:3.5,bronze:6}},

   {id:'keeper',name:"KEEPER'S NIGHTMARE",cat:'ATT',blurb:'Three past a keeper who never moves. Find the corners.',
    seed:20477,table:'classic',
    ball:{type:'classic',x:26.5,z:0},
    hold:'ATT',rods:{show:['0|ATT','1|GK']},
    goal:{kind:'goals',n:3},limit:40,
    medals:{gold:12,silver:20,bronze:32}},

   {id:'frame',name:'RATTLE THE FRAME',cat:'ATT',blurb:'Ring the woodwork three times. Posts and bar both count.',
    seed:44021,table:'classic',
    ball:{type:'classic',x:26.5,z:0},
    hold:'ATT',rods:{show:['0|ATT']},
    goal:{kind:'stat',stat:'woodwork',n:3},limit:75,
    medals:{gold:25,silver:40,bronze:65}},

   {id:'wall',name:'THE WALL',cat:'ATT',blurb:'Three past a keeper that actually moves.',
    seed:61457,table:'classic',
    ball:{type:'classic',x:26.5,z:0},
    hold:'ATT',rods:{show:['0|ATT','1|GK']},
    ai:[false,true],diff:'pro',
    goal:{kind:'goals',n:3},limit:45,
    medals:{gold:15,silver:25,bronze:40}},
   {id:'aTtLane',name:'TIC-TAC LANE',cat:'ATT',set:'tictac',blurb:'Tic-tac between two men and keep every touch inside the lane. Four touches and it moves.',
    seed:41203,table:'classic',
    ball:{type:'classic',x:21,z:9.25},
    hold:'ATT',rods:{show:['0|ATT']},
    goal:{kind:'drill',move:'tictac',n:3,per:4,lane:{w:14,z:[-16,16],min:10,max:20}},limit:105,
    medals:{gold:26,silver:45,bronze:77}},
   {id:'aTtShot',name:'TIC-TAC STRIKE',cat:'ATT',set:'tictac',blurb:'Three touches along the row, then shoot. Three goals past a keeper who never moves.',
    seed:41229,table:'classic',
    ball:{type:'classic',x:25,z:9.25},
    hold:'ATT',rods:{show:['0|ATT','1|GK']},
    goal:{kind:'drill',move:'ttShot',n:3,rally:3},limit:135,
    medals:{gold:35,silver:60,bronze:104}},
   {id:'aBackPin',name:'BACK PIN',cat:'ATT',set:'pin',blurb:'Balls roll at you on different lines. Tilt back and pin five of them under the foot.',
    seed:41251,table:'classic',
    ball:{type:'classic',x:36,z:0},
    hold:'ATT',rods:{show:['0|ATT']},
    goal:{kind:'drill',move:'pin',pin:'back',n:5,serve:[{rel:[12.5,14],z:[-22,22],v:[11,17],vz:[-1.5,1.5]}]},limit:60,
    medals:{gold:15,silver:20,bronze:32}},
   {id:'aFwdPin',name:'FORWARD PIN',cat:'ATT',set:'pin',blurb:'Reach over the ball in front of you and pin it under the toe. Some lie still, some roll in.',
    seed:41277,table:'classic',
    ball:{type:'classic',x:26.5,z:0},
    hold:'ATT',rods:{show:['0|ATT']},
    goal:{kind:'drill',move:'pin',pin:'fwd',n:5,serve:[{rel:[3.6,4.6],z:[-22,22]},{rel:[11,13],z:[-22,22],v:[5,9]}]},limit:60,
    medals:{gold:11,silver:15,bronze:23}},
   {id:'aPlace',name:'PIN AND PLACE',cat:'ATT',set:'pin',blurb:'Pin the ball and carry it into the lane. Hold it there and the lane moves on.',
    seed:41303,table:'classic',
    ball:{type:'classic',x:18.9,z:-6},
    hold:'ATT',rods:{show:['0|ATT']},
    goal:{kind:'drill',move:'place',n:4,hold:1,lane:{w:6,z:[-24,24],min:12}},limit:90,
    medals:{gold:21,silver:37,bronze:63}},
   {id:'aPinShot',name:'PIN SHOT',cat:'ATT',set:'pin',blurb:'Pin the ball as it comes, then shoot from the pin. Three past a keeper who never moves.',
    seed:41329,table:'classic',
    ball:{type:'classic',x:36,z:0},
    hold:'ATT',rods:{show:['0|ATT','1|GK']},
    goal:{kind:'drill',move:'pinShot',n:3,serve:[{rel:[12.5,14],z:[-14,14],v:[11,16],vz:[-1,1]}]},limit:60,
    medals:{gold:14,silver:25,bronze:43}},
   {id:'aWalk',name:'WALK THE LINE',cat:'ATT',set:'walk',blurb:'Pin, lift off, pin with the next man. Every man holds it, across the row and back.',
    seed:41351,table:'classic',
    ball:{type:'classic',x:18.9,z:-13},
    hold:'ATT',rods:{show:['0|ATT']},
    goal:{kind:'drill',move:'walk'},limit:60,
    medals:{gold:11,silver:20,bronze:34}},
   {id:'aRoll',name:'ROLL CALL',cat:'ATT',set:'walk',blurb:'Carry the ball on the pin, let it roll along the row and pin it with the next man. Four rolls.',
    seed:41377,table:'classic',
    ball:{type:'classic',x:18.9,z:-13},
    hold:'ATT',rods:{show:['0|ATT']},
    goal:{kind:'drill',move:'roll',n:4},limit:60,
    medals:{gold:15,silver:27,bronze:46}},
   {id:'aRollShot',name:'ROLL AND FIRE',cat:'ATT',set:'walk',blurb:'Roll it from one man to the next, pin it, shoot. Three goals, each off a roll.',
    seed:41399,table:'classic',
    ball:{type:'classic',x:18.9,z:-13},
    hold:'ATT',rods:{show:['0|ATT','1|GK']},
    goal:{kind:'drill',move:'rollShot',n:3},limit:75,
    medals:{gold:19,silver:34,bronze:58}},

// TEAM 
   {id:'fullset',name:'THE FULL SET',cat:'TEAM',blurb:'Score once with your defence, once with your midfield, once up front.',
    seed:31889,table:'classic',
    ball:{type:'classic',x:-34,z:0},
    hold:null,rods:{show:['0|GK','0|DEF','0|MID','0|ATT']},
    goal:{kind:'roleGoals',roles:['DEF','MID','ATT']},limit:90,
    medals:{gold:40,silver:60,bronze:85}}
  ],

/* ---- the daily challenge (FEATURE-IDEAS 3.3) --- */
  daily:{
   on:true,
   templates:[
    {from:'snap',    ball:{x:[26.2,28.4], z:[-8,8]}},
    {from:'keeper',  ball:{x:[26.2,28.4], z:[-8,8]}},
    {from:'frame',   ball:{x:[26.2,28.4], z:[-6,6]}},
    {from:'wall',    ball:{x:[26.2,28.4], z:[-8,8]}},
    {from:'fullset', ball:{x:[-33.8,-31.6], z:[-6,6]}},
    {from:'onetwo',  ball:{x:[-3.8,-1.6], z:[-6,6]}},
    {from:'distro',  ball:{x:[-49.0,-46.4], z:[-5,5]}},
    {from:'longball',ball:{x:[-33.8,-31.6], z:[-6,6]}}
   ]
  }
 },

/* ---- goal instant replay (js/replay.js) ------------------------------ */
 replay:{
  on:true,          // master switch (false = the recorder never runs)
  winner:true,      // also replay the match-winning goal, delaying the win screen
  buffer:10,        // seconds of play the ring buffer holds (keep above len + after)
  len:6.5,          // longest stretch of footage before the goal a replay shows (s)
  after:0.8,        // footage kept after the goal: the ball on into the net (s)
  afterK:0.5,       // share of the slow-mo eased back out through that tail (0 = stays slowest)
  minLen:1.4,       // rallies shorter than this skip the replay (s)
  speed:0.7,        // playback rate through the approach
  slowLast:1.3,     // the N seconds of footage before the goal ease into slow-mo…
  slowSpeed:0.22,   // …down to this rate right at the goal
  holdT:0.55,       // freeze-frame on the ball crossing the line, then the tail plays (s)
  zoom:0.8,         // fov multiplier at max slow-mo (1 = no push-in)
  camLerp:5.5,      // camera position chase rate (lower = floatier)
  lookLerp:8,       // look-target chase rate
  area:{ sigX:0.35, sigZ:0.9, zKeep:0.7 },   // the camera films a patch of table, not the ball: on-screen seconds the ball's track is smoothed over along / across the pitch (higher = steadier), share of the patch's offset from the centre line kept
  trailEvery:0.045, // seconds between trail sprites on a fast replayed ball
  roll:true,        // spin the replayed ball along its path (the recorder stores position only)
  wall:{ m:3, ramp:6, clear:4 },   // a low camera near a wall rises to its top + clear: starts ramp + m inside the wall, fully up m inside it
  audio:{
   on:true,        // re-fire the rally's sounds during playback
   gain:0.9,       // level of a replayed sound vs the same sound live
   pitch:0.85,     // how far pitch follows the playback rate (0 = normal pitch throughout)
   pitchMin:0.3,   // pitch floor
   goalSting:true, // re-fire the goal horn on the freeze-frame, at normal pitch
   events:192      // ring capacity for logged sounds (overflow drops the oldest)
  },
  // armed at the first frame of every replay so the key writes the whole replay; costs one encode per goal
  save:{
   on:true,
   // the key is a binding (CONFIG.binds.def.saveClip, rebindable); every other key still skips
   pad:3,          // gamepad button (A/B/Start still skip)
   hint:'[S] save clip',   // fallback only; the live hint is built from the saveClip binding
   hintPad:'{Y} save clip',// ...and {BTN} a pad button, by its Xbox slot. Keep in step with `pad` (3 = Y)
   saving:'SAVING CLIP'
  },
  // camera shot placement in world units; `gx` is the beaten goal's end (±60), so values marked ×gx mirror
  shots:{
   rail: {y:26, z:52, followX:.8, bob:2.5},       // sideline dolly: height, distance out, ball chase, bob
   net:  {xMult:1.35, y:22, rise:6, sway:7},      // behind the goal: x past the line (×gx), height, climb, drift
   crane:{xFrom:.62, xTo:1.02, yFrom:42, yTo:20, zFrom:46, zTo:30}, // corner crane: start→end (x ×gx)
   drone:{y:62, dip:8, z:26, sway:8},             // sky drone: height, descent, base z, drift
   ball: {back:24, up:16, minY:17, lookAhead:24, lookY:1}, // ball cam behind the ball facing the goal: trail distance, height over the ball, floor (above a raised leg, ~14.4), gaze ahead x / y
   top:  {yFrom:60, yTo:48, tilt:5, lead:5, drift:5},     // overhead, top of screen toward the beaten goal: height start→end, set back for a slight slant, look ahead of the play, push toward the goal over the replay
   shoulder:{back:38, push:12, y:24, side:12, ahead:14}    // behind the attack facing the goal: distance behind the play, dolly in over the replay, height, offset to one side (side picked per replay), look ahead
  }
 },

/* ---- clip capture (js/capture.js) ------------------------------------ */
 capture:{
  on:true,             // master switch for the recorder
  fps:60,              // canvas capture rate (keep above 0)
  bitrate:12000000,    // video bits/s
  audio:true,          // mux the game audio into the clip
  audioBitrate:128000, // audio bits/s
  chunkMs:250,         // MediaRecorder timeslice
  revokeMs:20000,      // how long the blob URL is held alive after the download fires
  prefix:'fuzeball_goal',  // download filename prefix
  // first supported wins (js/capture.js clipMime); MP4/H.264 leads (every editor takes it), WebM is the Firefox path
  // avc1 levels: 640033 = High L5.1, 64002A = High L4.2, 42E01E = Baseline L3.0
  mime:['video/mp4;codecs=avc1.640033,mp4a.40.2','video/mp4;codecs=avc1.64002A,mp4a.40.2',
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4',
        'video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm']
 },

// ---- photo mode (js/photo.js, F1) ----
// everything here is a limit or a default; `on:false` removes the mode
 photo:{
  on:true,
  key:'F1',            // toggle. preventDefault'd, or the browser opens its own help
  freezeOnEnter:true,  // halt the sim the instant the mode opens — the whole point of a still
  freezeFx:true,       // ...and particles / trails / the LED pulse with it (fxUpdate runs at rdt 0)
  hideDebug:true,      // the C overlay's proxies would land in the shot; restored on exit
  hideMarks:true,      // opening state of the markers toggle (held-rod cones, drop ring, sweet-spot guide)

  // --- panel groups ---
  // sections collapse and cfg.photoGroups remembers them; this is the first-run state (ids: shot cam look frame scene shots path cap seq keys)
  defOpen:['shot','cam','cap'],

  // --- rig ---
  // always an orbit; 'Free look' pins the camera and moves the target instead, one set of limits
  rig:{
   yaw:0, pitch:26, roll:0, dist:120, fov:42,   // opening composition (degrees / world units)
   target:{x:0,y:7,z:0},
   pitchMax:89,          // ±. lookAt goes degenerate at exactly 90 against a world up vector
   rollMax:60,           // ± dutch tilt
   distMin:5,  distMax:400,
   fovMin:8,   fovMax:110,
   tXMax:200, tYMin:-30, tYMax:160, tZMax:200,  // target slider ranges
   near:0.4,  far:1600   // wider than the match camera's 1..700 so a long lens still clears the room
  },
// --- movement rates ---
// key* per second, drag* per pixel, wheel per notch; Shift = fast, Ctrl or Alt = fine
  speed:{keyPan:70, keyRise:45, keyOrbit:70, keyDolly:90,
   fast:3.4, fine:0.15,
   dragOrbit:0.30,   // degrees per pixel
   dragPan:0.14,     // world units per pixel, x(dist/100); a fixed gain is glued at 300u and violent at 10
   dragDolly:0.006,  // middle-drag: FRACTION of the current distance per pixel
   wheel:0.09},      // ...and per wheel notch, same reason

  // --- framing ---
  // a crop is a letterbox mask; photoCropFov() narrows the vertical fov by the crop's height fraction
  aspects:[
   {lab:'WINDOW', a:0},
   {lab:'16:9',   a:16/9},
   {lab:'21:9',   a:21/9},
   {lab:'3:2',    a:3/2},
   {lab:'4:3',    a:4/3},
   {lab:'1:1',    a:1},
   {lab:'4:5',    a:4/5},
   {lab:'9:16',   a:9/16}
  ],
  defAspect:1,          // index into aspects — 16:9

  // --- capture ---
  // output px = crop CSS px x scale, rendered at pixelRatio 1 (cfg.renderScale can't cap a still); maxPx clamps to the GL limit
  scales:[1,2,3,4],
  defScale:2,
  maxPx:8192,           // hard ceiling; clamped again against the GL context's own limits
  prefix:'fuzeball_shot',
  flash:0.16,           // seconds the white shutter flash holds
  shutter:true,         // two-tone shutter click on capture
  // reallocate the shadow map at the still's scale for the one frame; false = the live map size
  shadowBoost:true,
  shadowMax:4096,

  // --- turntable ---
  // for orbiting video grabs, not stills; fights the freeze by design
  spin:{speed:9, min:1, max:60},   // deg/s

  // --- clip recorder (R) ---
  // records the crop via an off-screen canvas for js/capture.js; bounded by the live backing store
  record:{
   on:true,
   audio:false,        // a camera move has no soundtrack; true muxes the game audio like a goal clip
   fps:60,
   bitrate:24000000,   // video bits/s. A turntable is slow, smooth, high-detail — deliberately generous
   mime:['video/mp4;codecs=avc1.640033','video/mp4;codecs=avc1.64002A','video/mp4;codecs=avc1.42E01E',
         'video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'],
   maxPx:2560,         // long-edge ceiling; the blit downscales past it (even dimensions)
   autoStop:true,      // a recording STARTED with the turntable on stops itself after one 360°
   maxSec:120,         // hard backstop for a free (non-turntable) take
   prefix:'fuzeball_turntable'
  },

  // --- offline turntable render (SHIFT+R) ---
  // frame by frame: exact CFR, full resolution, no codec; one STORE zip
  seq:{
   on:true,
   heights:[720,1080,1440,2160],  // width comes from the CROP's aspect
   defHeight:1080,
   fps:[24,30,60], defFps:30,
   secs:10, secsMin:2, secsMax:40,   // one full revolution over this long
   // jpeg at .92 is ~8x smaller than png and indistinguishable once graded as h.264; png survives compositing
   fmt:'jpeg', quality:0.92,
   /* Rough bytes-per-pixel for the size ESTIMATE on the panel. Deliberately generous. */
   bpp:{jpeg:0.22, png:1.6},
   maxFrames:1800,          // 60s at 30fps
   maxBytes:1200000000,     // ~1.2GB. Frames are held in memory until the zip is written.
   maxPx:4096,              // per-axis ceiling, clamped against the GL context's own limit
   shadowBoost:true,        // as for a still: a 2048 map stretched over a 2160p frame reads as a render
   readme:true,             // drop the ffmpeg line + import fps into the zip
   prefix:'fuzeball_turntable'
  },

  // --- camera path (V) ---
  // an order of saved slots plus a duration (slots are referenced, not copied); R rolls a real-time take, SHIFT+R renders it offline
  path:{
   on:true,
   secs:8, secsMin:1, secsMax:60,   // how long the whole move takes, end to end
   maxPts:12,        // waypoints per path. A slot may repeat - 1 - 3 - 1 is a there-and-back
   // Catmull-Rom through the waypoints instead of straight legs (off = dolly-and-cut)
   smooth:true,
   // ease in and out over the whole move rather than per leg; ignored on a loop
   ease:true,
   loop:false,
   live:false,       // sweep with the sim RUNNING. Real-time recorder only - see phSeqStart
   recAutoPlay:true, // R restarts the move from the top and rolls
   recAutoStop:true, // ...and writes the take out when it lands
   recTail:0.4,      // seconds held on the end pose before the take closes, so there is a cut point
   prefix:'fuzeball_path'
  },

  slots:6               // saved-shot slots (persisted in cfg.photoShots)
 },

};

// =========== Derived aliases ===========
const F=CONFIG.table;
const BALL_R=CONFIG.physics.ballR, ROD_H=CONFIG.physics.rodH, PLAYER_H=CONFIG.physics.playerH, ARM=CONFIG.physics.arm,
       PRAD=CONFIG.physics.prad, GRAV=CONFIG.physics.grav,
       FOOT_T=CONFIG.physics.footT, FOOT_BOX=CONFIG.physics.footBox, FOOT_BOX_OFF=CONFIG.physics.footBoxOff,
       FOOT_BOX_REACH=CONFIG.physics.footBoxReach, FOOT_JITTER=CONFIG.physics.footJitter;
const AUMIX=CONFIG.audioMix, AUSND=CONFIG.audioMix.sounds, AUC=CONFIG.audioMix.crowd;
const PHY=CONFIG.physics, KICK=CONFIG.kick, SWINGS=CONFIG.swings, AIC=CONFIG.ai, CTRL=CONFIG.control,
      PWR=CONFIG.powerups, DEAD=CONFIG.deadball, CAM=CONFIG.camera, MATCH=CONFIG.match, SRV=CONFIG.serve, SIM=CONFIG.sim, REPLAY=CONFIG.replay,
      CAPTURE=CONFIG.capture, PHOTO=CONFIG.photo, MOM=CONFIG.moments, MSTAT=CONFIG.matchStats, SHOT=CONFIG.shots;
const RODDEFS=CONFIG.rods.defs, DIFFS=CONFIG.diffs, BALL_TYPES=CONFIG.ballTypes,
       PU_TYPES=CONFIG.puTypes, ROOMS=CONFIG.rooms, CUP=CONFIG.league.cup;
const pCount=CONFIG.fx.particleCount;
function goalFxOn(){const G=CONFIG.fx.goalFx;return!G||G.on!==false;}   // false = no goal blast (CONFIG.fx.goalFx)
const ARENA=CONFIG.tables.arena.bowl;   // bowl shape params, read by arena.js

// =========== Persisted player settings (localStorage) ===========
// the in-menu options, distinct from the CONFIG tuning knobs above
let cfg={diff:'pro',goals:5,gameTime:0,room:'arcade',reflections:true,atmos:'high',table:'classic',pitch:'pub_classic',skins:{},special:true,power:true,fuze:true,auto:true,sound:true,ambience:true,replay:true,
 // Options > Audio: bus volumes 0..1 (square curve in Au.mix); muteBg silences an unfocused window
  volMaster:1,volFx:1,volCrowd:1,volUi:1,volMusic:1,volAmbience:1,muteBg:false,
 // the in-match track picked with the music key (a CONFIG.audioMix.music.match file); '' = the first
 musicMatch:'',
 // the tutorial (js/tutorial.js): offered once before the first match, and finished at least once
 tutSeen:false,tutDone:false,
 kickGuide:true,    // contact brackets and launch direction (Options > Display)
 // the "kick = pin shot" plate while a ball is pinned (js/hud.js); Options > Display
 pinHint:true,
 // the HUD scoreboard and clock (js/hud.js); off leaves them to the table's boards; Options > Display
 scoreboard:true,
 // the walkout before a Kick Off / League / Cup match (js/show.js): 'full' | 'short' | 'off'
 walkout:'full',
 // gameTime: match limit in minutes (0 = unlimited, first to `goals`).
 redName:'Team 1',blueName:'Team 2',redColor:CONFIG.playerModel.kitDefault[0],blueColor:CONFIG.playerModel.kitDefault[1],
 // Per-team AI difficulty (overrides legacy single `diff`).
 diffRed:null,diffBlue:null,
 // Customize panel: figurine, material finish and size per team.
  modelRed:'cyborg',modelBlue:'cyborg',
  redMetalness:.15,redRoughness:.45,redGlow:0,redScale:1,
  blueMetalness:.15,blueRoughness:.45,blueGlow:0,blueScale:1,
  // true = keep the material values exported with the model.
  redFinishDefault:false,blueFinishDefault:false,
 // controls: padSlideSens / kbdSens scale a full stick / key against the rod's own top speed (never past it), mouseSens multiplies CTRL.mouseSens; padSlideCurve 1 = linear, >1 = finer near centre
padSlideAxis:'ly',padAngleAxis:'ry',padSlideSens:1,padAngleSens:1,padSlideCurve:1,
padSlideInvert:false,padAngleInvert:false,padDeadzone:0.25,
// Total Control pad: LT eases slide toward padTCFine, RT toward padTCFast, neither = padTCBase
padControlMode:'classic',padTCBase:0.75,padTCFine:0.35,padTCFast:1.6,padTCSwerve:1,padTCSpinInvert:false,
// face buttons on a pinned ball: 'sq' = X / square passes, B / circle shoots; 'ci' = the other way round; 'off' = A and RT + A only
padPinBtns:'sq',
mouseSens:1,kbdSens:1,
// rebound keyboard/mouse actions: action -> [codes], only for actions the player changed (js/binds.js)
keyBinds:{},
// cursor lock: hides the pointer and lets the mouse run past the screen edge; ESC releases it and pauses
mouseLock:true,
// per-screen panel arrangements from the Layout editor: screen-id -> {v:2,p:{elId:{x,y,w,h}},h}
layouts:{},
// the player's own layout presets: screen-id -> [{n:name, L:<a layouts entry>}]; synced
layoutPresets:{},
// display: renderScale scales the device pixel ratio, fpsCap 0 = uncapped, gfxPreset = last-picked preset
// shadowQuality picks a tier from CONFIG.render.shadow.quality (only while `shadows` is on); grass = 'off'|'low'|'high'
renderScale:1,shadows:true,shadowQuality:'low',grass:'high',fpsCap:0,showFps:false,gfxPreset:'high'};
// =========== WHERE A SETTING LIVES: PLAYER vs MACHINE ===========
// cfg persists as two localStorage keys: PLAYER (Cloud-synced) and MACHINE (this computer only, e.g. renderScale)
// adding a setting: put its key in exactly one set (an unlisted key defaults to PLAYER and is reported once)
const CFG_KEY={player:'fuzeball_player',machine:'fuzeball_machine',legacy:'fuzeball'};

// never leaves this computer: display, performance, hardware calibration, window geometry
const CFG_MACHINE=new Set([
 'renderScale','shadows','shadowQuality','grass','fpsCap','showFps','gfxPreset','physQuality','reducedFx','trails',
 'particles','marks','rodHoles','reflections','atmos','profiler',
 'layouts',        // per-screen panel arrangements (width-relative since v:2 so they'd survive syncing; kept local for now)
 'padDeadzone',    // stick calibration: a drifty pad on ONE machine, not a preference
  'volMaster','volFx','volCrowd','volUi','volMusic','volAmbience','muteBg'   // volume is set to THIS machine's speakers, not carried to a Deck
]);
// Follows the person. Identity, choices, progress.
const CFG_PLAYER=new Set([
 'diff','diffRed','diffBlue','goals','gameTime','special','power','fuze','auto','replay',
 'sound','ambience',
 'table','room','pitch','skins',
 'redName','blueName','redColor','blueColor',
 'modelRed','modelBlue',
 'redMetalness','redRoughness','redGlow','redScale','redFinishDefault',
 'blueMetalness','blueRoughness','blueGlow','blueScale','blueFinishDefault',
// control preferences sync (inversion, sensitivity, TC curve, pin buttons); padDeadzone doesn't (calibrated to a stick)
 'padSlideAxis','padAngleAxis','padSlideSens','padAngleSens','padSlideCurve',
 'padSlideInvert','padAngleInvert','padControlMode','padTCBase','padTCFine','padTCFast',
 'padTCSwerve','padTCSpinInvert','padPinBtns','mouseSens','kbdSens','mouseLock','keyBinds',
'trials','daily','trnSpots','photoShots','photoPath','photoGroups','layoutPresets',  // progress + authored content
 'tutSeen','tutDone',                                            // the tutorial: offered once, and finished (an achievement reads tutDone)
 'kickGuide','pinHint',                                                      // an on-screen help preference, follows the person
 'scoreboard',                                                   // the HUD scoreboard and clock, on or off
 'musicMatch',                                                   // the in-match track they last picked
 'walkout',                                                      // the walkout before a match: full, short or off
 'theme','model','metalness','roughness','glow','modelScale'     // legacy, migrated just below
]);
/* Bucket a key. Unlisted -> PLAYER, reported ONCE per key per session. */
const cfgWarned=new Set();let cfgOrphans=null;
function cfgBucket(k){
 if(CFG_MACHINE.has(k))return 'machine';
 if(!CFG_PLAYER.has(k)&&!cfgWarned.has(k)){cfgWarned.add(k);(cfgOrphans||(cfgOrphans=[])).push(k);}
 return 'player';
}
function cfgSplit(src){const o={player:{},machine:{}};for(const k in src)o[cfgBucket(k)][k]=src[k];return o;}
// the Steam Cloud manifest: the Electron wrapper mirrors these localStorage keys to JSON files for Auto-Cloud; excludes machine and legacy
function cfgSyncKeys(){
 const out=[CFG_KEY.player,'fuzeball_league_slot','fuzeball_career'];
 try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);
  if(k&&k.indexOf('fuzeball_league_')===0&&k!=='fuzeball_league_slot')out.push(k);}}catch(e){}
 return out;
}
// load: player first, then machine on top, so a stale player value loses to this computer's
(function cfgLoad(){
 let p=null,m=null;
 try{p=JSON.parse(localStorage.getItem(CFG_KEY.player)||'null');}catch(e){}
 try{m=JSON.parse(localStorage.getItem(CFG_KEY.machine)||'null');}catch(e){}
 if(p||m){if(p)Object.assign(cfg,p);if(m)Object.assign(cfg,m);return;}
 // first boot after the split: fold the legacy blob in and let the first saveCfg() write the two new keys
 // the legacy 'fuzeball' key is kept as a one-time backup
 let l=null;try{l=JSON.parse(localStorage.getItem(CFG_KEY.legacy)||'null');}catch(e){}
 if(l)Object.assign(cfg,l);
})();
if(cfg.model&&!cfg.modelRed){cfg.modelRed=cfg.model;cfg.modelBlue=cfg.model;delete cfg.model;saveCfg();}
// a figurine that was cut from the registry falls back to the default
for(const k of ['modelRed','modelBlue'])if(!CONFIG.playerModel.models.some(m=>m.id===cfg[k])){cfg[k]=CONFIG.playerModel.default;saveCfg();}
// Migrate the legacy single `diff` into per-team fields when those are missing.
if(!cfg.diffRed)cfg.diffRed=cfg.diff||'pro';
if(!cfg.diffBlue)cfg.diffBlue=cfg.diff||'pro';
cfg.diff=cfg.diffRed;
// migrate the legacy global finish into per-team fields; old saves keep identical Red+Blue
if(typeof cfg.metalness==='number'){cfg.redMetalness=cfg.blueMetalness=cfg.metalness;delete cfg.metalness;}
if(typeof cfg.roughness==='number'){cfg.redRoughness=cfg.blueRoughness=cfg.roughness;delete cfg.roughness;}
if(typeof cfg.glow==='number'){cfg.redGlow=cfg.blueGlow=cfg.glow;delete cfg.glow;}
if(typeof cfg.modelScale==='number'){cfg.redScale=cfg.blueScale=cfg.modelScale;delete cfg.modelScale;}
if(typeof cfg.redMetalness!=='number')cfg.redMetalness=.15;
if(typeof cfg.redRoughness!=='number')cfg.redRoughness=.45;
if(typeof cfg.redGlow!=='number')cfg.redGlow=0;
if(typeof cfg.redScale!=='number')cfg.redScale=1;
if(typeof cfg.blueMetalness!=='number')cfg.blueMetalness=.15;
if(typeof cfg.blueRoughness!=='number')cfg.blueRoughness=.45;
if(typeof cfg.blueGlow!=='number')cfg.blueGlow=0;
if(typeof cfg.blueScale!=='number')cfg.blueScale=1;
if(typeof cfg.redFinishDefault!=='boolean')cfg.redFinishDefault=false;
if(typeof cfg.blueFinishDefault!=='boolean')cfg.blueFinishDefault=false;
// Migrate the old `theme` into a `room`; unknown values fall back to 'open'.
if(!cfg.room||!CONFIG.rooms[cfg.room]){cfg.room=(cfg.theme&&CONFIG.themeToRoom[cfg.theme])||'open';}
if(typeof cfg.reflections!=='boolean')cfg.reflections=true;
if(typeof cfg.replay!=='boolean')cfg.replay=true;
// Display settings: backfill for old saves so the Display tab reads sane values.
if(typeof cfg.renderScale!=='number'||!(cfg.renderScale>0))cfg.renderScale=1;
cfg.renderScale=clamp(cfg.renderScale,0.4,1);
if(typeof cfg.shadows!=='boolean')cfg.shadows=true;
// anything that isn't a known tier reads as Low, so an old save keeps the tuning it was running
if(cfg.shadowQuality!=='high')cfg.shadowQuality='low';
if(!['off','low','high'].includes(cfg.grass))cfg.grass='high';
if(cfg.fpsCap!=='match'&&typeof cfg.fpsCap!=='number')cfg.fpsCap=0;   // number, or 'match' (track detected refresh)
if(typeof cfg.showFps!=='boolean')cfg.showFps=false;
if(typeof cfg.profiler!=='boolean')cfg.profiler=false;   // frame profiler overlay (M)
if(typeof cfg.gfxPreset!=='string')cfg.gfxPreset='high';
if(typeof cfg.physQuality!=='string')cfg.physQuality='high';
if(typeof cfg.reducedFx!=='boolean')cfg.reducedFx=false;
if(typeof cfg.trails!=='boolean')cfg.trails=true;
if(typeof cfg.particles!=='boolean')cfg.particles=true;
if(typeof cfg.marks!=='boolean')cfg.marks=true;
if(typeof cfg.rodHoles!=='boolean')cfg.rodHoles=true;   // rod-hole stamina rings
if('fog' in cfg){cfg.atmos=cfg.fog===false?'off':cfg.gfxPreset==='low'?'low':'high';delete cfg.fog;}   // the old Fog tick: off stays off
if(!['off','low','high'].includes(cfg.atmos))cfg.atmos='high';
delete cfg.redYaw;delete cfg.blueYaw;   // the old Customize rotation slider
// (legacy cfg.theme is left as-is, only the pitch migration below reads it)
// per-table chosen skin: table-id -> skin-id; missing = the table's defSkin
if(!cfg.skins||typeof cfg.skins!=='object')cfg.skins={};
if(!cfg.layouts||typeof cfg.layouts!=='object')cfg.layouts={};
if(!cfg.layoutPresets||typeof cfg.layoutPresets!=='object')cfg.layoutPresets={};
// Migrate old saves: derive pitch from theme if missing (theme→pitch map).
if(!cfg.pitch){
  const tm={pub_classic:'pub_classic',classic:'classic',neon:'cyatron',royal:'royal',verdant:'verdantia'};
  cfg.pitch=tm[cfg.theme]||'pub_classic';
  saveCfg();
}
// persist the player's settings; during a league/cup fixture its venue belongs to the league save, so lgVenueHeld's values are written
function saveCfg(){try{
 // a league venue and a skill trial's table are parked, not live, so Options can't make them the Kick Off setting
 const v=((typeof lgVenueHeld==='function')&&lgVenueHeld())||((typeof trialVenueHeld==='function')&&trialVenueHeld());
 // the venue substitution happens before the split: table/room/pitch/skins are PLAYER keys
 const src=v?Object.assign({},cfg,{table:v.table,room:v.room,pitch:v.pitch,skins:v.skins}):cfg;
 const b=cfgSplit(src);
 localStorage.setItem(CFG_KEY.player,JSON.stringify(b.player));
 localStorage.setItem(CFG_KEY.machine,JSON.stringify(b.machine));
 if(cfgOrphans){
  console.warn('Fuzeball: cfg key(s) in neither CFG_PLAYER nor CFG_MACHINE, defaulted to PLAYER '+
   '(they WILL sync between machines) — add them to one of the two sets in js/config.js: '+cfgOrphans.join(', '));
  cfgOrphans=null;   // cfgWarned keeps them from being re-collected, so this fires once per key
 }
}catch(e){}}

/* Physics quality presets */
const PHYS_Q={
 high:{subTravel:0.20,subMax:16},   // 16: ~0.5us per substep per ball measured live (2026-09-25), so a fast rally costs microseconds
 balanced:{subTravel:0.28,subMax:6},
 performance:{subTravel:0.38,subMax:5}
};
function applyPhysQuality(){const q=PHYS_Q[cfg.physQuality]||PHYS_Q.high;CONFIG.physics.subTravel=q.subTravel;CONFIG.physics.subMax=q.subMax;}
applyPhysQuality();   // apply the saved quality at boot, before any physics runs
// Per-team figurine def (falls back to the first if the id is stale).
function activeModel(team){const M=CONFIG.playerModel;return M.models.find(m=>m.id===cfg[team===0?'modelRed':'modelBlue'])||M.models[0];}
// Per-team material finish, so Red and Blue can be sculpted independently.
function tmMetal(t){return clamp(cfg[t===0?'redMetalness':'blueMetalness'],0,1);}
function tmRough(t){return clamp(cfg[t===0?'redRoughness':'blueRoughness'],0,1);}
function tmGlow(t){return Math.max(0,cfg[t===0?'redGlow':'blueGlow']);}
function tmScale(t){return cfg[t===0?'redScale':'blueScale']||1;}
// a figurine's root y on its rod pivot: `rodY` puts that model height on the rod, so `scale` grows about the rod; no rodY = the base at playerH
function figY(am){return am&&am.rodY!=null?-am.scale*am.rodY:PLAYER_H;}
// a man on a rod is the Figurine Sizer's fit: the Customize scale is for the menu previews only
function manY(t){return figY(activeModel(t));}
// 'Default' finish flag: the team keeps the material values exported with the model.
function tmDefault(t){return !!cfg[t===0?'redFinishDefault':'blueFinishDefault'];}
// snapshot a material's authored finish once so Default can restore it (applyTeamFinish calls it first)
function matSaveOrig(m){
 if(!m.userData)m.userData={};
 if(!m.userData.fbOrig)m.userData.fbOrig={metalness:m.metalness,roughness:m.roughness,
  emissive:m.emissive?m.emissive.getHex():null,emissiveIntensity:m.emissiveIntensity};
 return m;}

function applyTeamFinish(m,t,col,isGlow){
 matSaveOrig(m);
 if(tmDefault(t)){const o=m.userData.fbOrig;
  m.metalness=o.metalness;m.roughness=o.roughness;
  if(m.emissive){if(col&&o.emissive!=null)m.emissive.setHex(o.emissive);m.emissiveIntensity=o.emissiveIntensity;}
 }else{
  const rv=tmRough(t),gv=tmGlow(t);
  m.metalness=tmMetal(t);m.roughness=isGlow?Math.max(.12,rv):rv;
  if(m.emissive){if(col)m.emissive.set(col);m.emissiveIntensity=isGlow?Math.max(.55,gv):gv;}
 }
 m.needsUpdate=true;}
