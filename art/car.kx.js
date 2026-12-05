pal({
  paint: { color: "#e9edf2", rough: 0.35, metal: 0.1 },   // Dial White, a little gloss
  paintD: { color: "#c9d0d9", rough: 0.4 },
  glass: { color: "#1a2433", rough: 0.08, metal: 0.3 },   // Cluster-dark windows
  tyre: { color: "#20242b", rough: 0.9 },
  head: { color: "#fff3d6", emit: "#ffd27a", glow: 2 },
  tail: { color: "#c8202a", emit: "#ff3b30", glow: 1.5 },
})

// A compact hatchback, 4.0 m long, front towards +Z
model("car",
  // lower body: a soft, chunky block
  subdiv(1, box(1.78, 0.62, 4.0, { mat: "paint", bevel: 0.16, pos: [0, 0.28, 0] })),
  // greenhouse: side profile (x = along the car, front at -x), extruded across the width
  tf({ rot: [0, 90, 0], pos: [0, 0.86, 0] },
    extrude([-1.15, 0, 1.35, 0, 1.05, 0.5, -0.35, 0.5], 1.48, { mat: "glass", smooth: 30 })),
  // roof panel standing proud of the glass
  subdiv(1, box(1.42, 0.08, 1.38, { mat: "paint", bevel: 0.03, pos: [0, 1.33, -0.38] })),
  // wheels peeking out at the corners
  sym("x", sym("z", cyl(0.34, 0.24, { mat: "tyre", sides: 12, rot: [0, 0, 90], pos: [0.9, 0.34, 1.28] }))),
  // mirrors
  sym("x", box(0.18, 0.1, 0.12, { mat: "paintD", bevel: 0.02, pos: [0.92, 0.88, 0.62] })),
  // lights
  sym("x", box(0.34, 0.1, 0.06, { mat: "head", bevel: 0.02, pos: [0.58, 0.66, 1.98] })),
  sym("x", box(0.3, 0.1, 0.06, { mat: "tail", bevel: 0.02, pos: [0.6, 0.7, -2.0] })),
)

// Render: KILN render car.kx.js car --out behind.png --size 600x600 --yaw 180 --pitch 40 --transparent --no-ground
// then crop to the car and scale to 96px wide as ../car.png (3x of the 32px it's shown at).
