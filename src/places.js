// Building alias table and fuzzy matching helpers for "My Classes" route planner.
// Every alias target is verified against real OSM building names in data/world.json.

export const ALIASES = [
  [/^chem( bldg| building)?$/i, /chemistry building/i],
  [/^gilmer$/i, /gilmer hall/i],
  [/^rice$/i, /rice hall/i],
  [/^(olsson|ols)$/i, /olsson hall/i],
  [/^thornton( [a-e])?$/i, /thornton hall/i],
  [/^nau$/i, /nau hall/i],
  [/^(new cabell|ncab)$/i, /new cabell hall/i],
  [/^(old cabell|ocab)$/i, /old cabell hall/i],
  [/^clark$/i, /clark hall/i],
  [/^monroe$/i, /james monroe hall|monroe hall/i],
  [/^(shannon|alderman)( library)?$/i, /shannon library|alderman library/i],
  [/^clemons( library)?$/i, /clemons library/i],
  [/^(physics|phys)$/i, /physics building/i],
  [/^wilson$/i, /wilson hall/i],
  [/^(pavilion|pav) ?([ivx]+)$/i, /pavill?ion/i], // OSM spells it "Pavillion"
  [/^(the )?rotunda$/i, /^the rotunda$|^rotunda$/i],
  [/^newcomb$/i, /newcomb hall/i],
  [/^(o'?hill|obs hill)$/i, /observatory hill dining/i],
  [/^runk$/i, /runk dining/i],
  [/^afc$/i, /aquatic and fitness center/i],
  [/^(mem gym|memorial gym)$/i, /memorial gymnasium/i],
  [/^jpj$/i, /john paul jones arena/i],
];

export function verifyAliases(buildings) {
  const names = [...new Set(buildings.map(b => b.n).filter(Boolean))];
  const unresolved = [];
  for (let i = 0; i < ALIASES.length; i++) {
    const [src, target] = ALIASES[i];
    if (!names.some(n => target.test(n))) {
      unresolved.push({ pattern: String(src), target: String(target) });
    }
  }
  return unresolved;
}
