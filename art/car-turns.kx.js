include("car.kx.js")

// The car turned on the spot, every 5°, for the map marker: car-r means turned r° to the right of straight ahead (away
// from the camera). Rendered from a fixed camera behind and above, so the light stays put and the car turns under it,
// as on the road. pivot "origin": the centre of the car stays where it is.
// Render each: KILN render car-turns.kx.js car-R --size 450x450 --yaw 180 --pitch 40 --focus 0,0,0 --transparent --no-ground
//   --zoom (half-diagonal of car-R's bounds / car-0's), so every turn has the same scale (kiln frames by the bounds).
// Sheet (../car-turns.webp): crop each around the centre (it's the point under the car) to 405×329, scale to 207×168
// (car-0 is 96 px wide), 12 a row, WebP quality 60.
for (let r = 0; r < 360; r += 5) model(`car-${r}`, { pivot: "origin" }, stamp("car", { rot: [0, -r, 0] }))
