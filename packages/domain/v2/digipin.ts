/** India Post DIGIPIN: a 10 character address for a 4 m square, from the Department of Posts' published grid. */
const grid = [["F", "C", "9", "8"], ["J", "3", "2", "7"], ["K", "4", "5", "6"], ["L", "M", "P", "T"]];
export function digipin(lat: number, lon: number) {
  let south = 2.5, north = 38.5, west = 63.5, east = 99.5, code = "";
  if (lat < south || lat > north || lon < west || lon > east) return null;
  for (let level = 1; level <= 10; level++) {
    const tall = (north - south) / 4, wide = (east - west) / 4;
    const row = Math.min(3, Math.max(0, 3 - Math.floor((lat - south) / tall))), column = Math.min(3, Math.max(0, Math.floor((lon - west) / wide)));
    code += grid[row]![column]! + (level === 3 || level === 6 ? "-" : "");
    north = south + tall * (4 - row); south += tall * (3 - row);
    west += wide * column; east = west + wide;
  }
  return code;
}
