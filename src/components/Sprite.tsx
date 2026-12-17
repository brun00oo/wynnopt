import type { EquipSlot, WynnClass } from '../engine/types';

// One character per pixel. Warm metal, cool steel and gems share a palette.
const palette: Record<string, string> = {
  x: '#1c162e',
  d: '#403254',
  s: '#706887',
  m: '#a39dbd',
  l: '#dadcf3',
  w: '#fff9e6',
  b: '#813f35',
  o: '#ce7135',
  g: '#ffb941',
  y: '#ffed8b',
  p: '#62369f',
  v: '#995af4',
  h: '#d9a3ff',
  a: '#3851a2',
  c: '#39bbe9',
  i: '#9affff',
  r: '#b63459',
  f: '#ff6179',
  t: '#308b71',
  e: '#61ebb0',
};
const art = {
  mage: `
..........pppp
.........phwhvp
........phwhvvp
.......goihvpp
.......ygvpp.g
........ygb.go
.......ogyygo
......bosgo
.....boyb
....boyb
...bogo
..bygb
.ogob
bgo
bb`,
  archer: `
.....ogggo...l
....oyb..og.lw
...oyb.....ml
...gb.....md.l
...ob....m....l
....g...m.....l
....ob.m......o
.....mg......og
....m.bg....oyb
...m...go..oyb
..m.....ogogb
.ml......bb
ll
l`,
  warrior: `
............llw
...........lwwm
..........lwlms
.........lwlms
........lwlms
.......glsms
.......oygs
......bogyo
.....bobo
....gobb
...ogo
..ogo
.ogo
ogo
bb`,
  assassin: `
.............l
............lm
...........lwm
..........lwms
.........lwlms
........lwlms
....o..lwlms
....yglwlms
.....ygmss
.....bygo
....bvb.yg
...bhb..oo
..bvb
.gob
yo`,
  shaman: `
........g....g
.......oyb..oyb
.......gtoooetg
.......bgteetgb
........tywwyt
........otyyto
......o.gteetg
......byogttg
.......ogoyg
......obg
.....ogb
....bgb
...ogb
..ogo
..b`,
  helmet: `
.....llllll
...llwlllmms
..lwlmmsmllms
.mlmmssdsmmms
.lmmmsmsdsmmsd
.lmmmmmglmmlsd
.lwllygygyglms
.mmdxddgddxdms
.smx...g...xms
.sms...g...xms
.dms...o...xsd
.dmms.....dmsd
..smms...dmms
...dsd...dsd`,
  chestplate: `
..llm......mll
.lwmlm....mlmwl
lwllmlg..glmlmml
lmmlmmyggymmmmsm
msdmlmmggmmlmsds
dsdmlwmgmmmlmsdd
..slmlmggmlmms
...mllmggmlms
...smllgmllms
...dmmmgmmmsd
...smssossmms
...mgggyggggs
...solmgmlmos
....dsmmmsdd`,
  leggings: `
..mmmmmmmmmm
..lgggyygggs
..slmlggmlms
..mllmmmmmms
..mllmmssmms
..lmmmsdsmlms
..lmlms.smlms
..smmms.smmls
.lwlmms.sllms
.lmlmsd.mlmms
.smmms..smmls
.sgggs..sgggs
.smmsd..smmsd
.dssd...dssd`,
  boots: `
...lmlmms..lmlmms
...mllmss..mlmmss
...mmlmss..mlmmss
...sggggs..sggggs
...mllmsd..mlmmsd
...mmmsmd..mmmsmd
..llmmsmd.llmmsmd
.lwlmmsmdlwlmmsmd
lmmlmsmsdmmlmsmsd
smmsmsssdmmsmsssd
ddddddddddddddddd`,
  ring1: `
....gggg
...gywwyg
..ogwcciyg
..oyiccaog
.ogogaaogo
.gyboggboo
gyb.....og
yg......og
yg......go
gg.....gyb
ogy...gyo
.bgyyygo
..booog`,
  ring2: `
....gggg
...gywwyg
..ogwffhyg
..oyhfrrog
.ogogrrgoo
.gyboggboo
gyb.....og
yg......og
yg......go
gg.....gyb
ogy...gyo
.bgyyygo
..booog`,
  bracelet: `
.....oggggggo
...ogyyooboyyg
..ogyob...boygo
.oggo.....boggo
.gyo......oygyo
ogo......oyoggo
ygb....ogyoggo
gyygoogyoggyo
ogygyyoogyyo
.ogoooggygo
..oggggoo
...booob`,
  necklace: `
gy...........yg
og...........go
.gy.........yg
.og.........go
..gy.......yg
...go.....og
....og...go
.....gygyg
.....ogygo
....oghwvgo
....gyhvvyg
....ogvvvgo
.....ogpgo
......ogo
.......o`,
};

export function Sprite({ name }: { name: WynnClass | Exclude<EquipSlot, 'weapon'> }) {
  const rows = art[name].trim().split('\n');
  const width = Math.max(...rows.map((row) => row.length));
  const paths: Record<string, string> = {};
  rows.forEach((row, y) =>
    [...row].forEach((pixel, x) => {
      if (palette[pixel]) paths[pixel] = (paths[pixel] ?? '') + `M${x} ${y}h1v1h-1z`;
    }),
  );
  return (
    <svg
      className="sprite"
      aria-hidden="true"
      viewBox={`0 0 ${width} ${rows.length}`}
      shapeRendering="crispEdges"
    >
      {Object.entries(paths).map(([key, d]) => (
        <path key={key} fill={palette[key]} d={d} />
      ))}
    </svg>
  );
}
