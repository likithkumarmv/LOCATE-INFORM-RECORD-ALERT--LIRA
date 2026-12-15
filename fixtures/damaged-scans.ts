import sharp from "sharp";

/** Fictional fields under low contrast and uneven lighting. In the erased case the parcel value has no ink. */
export function damagedScan(parcel: string, eraseParcel = false) {
  if (!/^\d{1,4}\/\d[A-Z]?$/.test(parcel)) throw new Error("Invalid fictional parcel");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="950" height="300">
  <rect width="100%" height="100%" fill="white"/>
  <rect x="625" width="50" height="300" fill="#565656"/>
  <g font-family="Arial" font-size="40" fill="#e7e7e7">
    <text x="42" y="75">PARCEL: ${parcel}</text>
    <text x="42" y="150">EXTENT: 2 acres</text>
    <text x="42" y="225">VILLAGE: DEMO</text>
  </g>
  ${eraseParcel ? '<rect x="225" y="32" width="275" height="62" fill="white"/>' : ""}
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}
