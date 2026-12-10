import sharp from "sharp";

export function mutationPhoto(faded = false) {
  const color = faded ? "#777" : "#171717";
  const image = sharp(Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="380">' +
    '<rect width="1120" height="380" fill="#f9f7f2"/>' +
    '<g font-family="Arial, sans-serif" font-size="58" fill="' + color + '">' +
    '<text x="54" y="96">FICTIONAL MUTATION RECORD</text>' +
    '<text x="54" y="198">PARCEL: 42/2A</text>' +
    '<text x="54" y="286">EXTENT: 1 acre 16 guntas</text></g></svg>',
  ));
  return image.jpeg({ quality: faded ? 55 : 88 }).toBuffer();
}
