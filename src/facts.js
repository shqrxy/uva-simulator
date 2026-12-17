// Every caption shown to players needs a source. Add facts here as { match, lines, sources }.
// Anything without a curated entry falls back to what OpenStreetMap says (type, floors, footprint).
export const FACTS = [
  { match: /\brotunda\b/i, lines: ['Jefferson\'s library at the head of the Lawn, modeled on the Pantheon', 'With Monticello, a UNESCO World Heritage Site since 1987', 'Home of the University library until 1937'],
    sources: ['https://whc.unesco.org/en/list/442/', 'https://news.virginia.edu/node/368786'] },
  { match: /shannon library|alderman library/i, lines: ['Reopened January 2024 after a four-year renovation', 'Renamed in 2024 for Edgar Shannon, UVA\'s fourth president', 'Known as Alderman Library from 1937'],
    sources: ['https://library.virginia.edu/node/3155', 'https://news.virginia.edu/node/368786'] },
  { match: /school of data science/i, lines: ['Sits at the east entrance of the Emmet-Ivy Corridor', 'The first academic building on the corridor'],
    sources: ['https://news.virginia.edu/node/369291', 'https://www.fm.virginia.edu/depts/fpc/projects/active/ivy-corridor/index.html'] },
  { match: /virginia guesthouse|hotel and conference/i, lines: ['Nine stories, 214 rooms, at 2017 Ivy Road', 'Opened April 6 with the new UVA Welcome Center inside'],
    sources: ['https://news.virginia.edu/node/388091'] },
  { match: /karsh/i, lines: ['A 65,000 sq ft, four-story building meant to echo the Rotunda', 'The Batten School will use about 17,500 sq ft of it'],
    sources: ['https://karshinstitute.virginia.edu/node/894', 'https://news.virginia.edu/content/crews-put-top-home-uvas-karsh-institute-democracy'] },
  { match: /observatory hill dining|o'?hill/i, lines: ['Rebuilt in 2005 as a three-story hall with big windows', 'Sits at Alderman and McCormick Roads, by the first-year halls'],
    sources: ['https://uvamagazine.org/articles/food_for_thought', 'https://virginia.campusdish.com/LocationsAndMenus/observatoryhilldiningroom'] },
  { match: /pavill?ion|the lawn/i, lines: ['Ten distinct Pavilions line the Lawn; odd numbers are west, even numbers east', 'Each Pavilion was designed as a different lesson in architecture'],
    sources: ['https://www2.iath.virginia.edu/wilson/uva/pavilionVII/Introduction.pdf'] },
  { match: /old cabell hall|\bcabell hall\b/i, lines: ['Opened in 1898 as the Academical Building', 'Stanford White designed it to close the south end of the Lawn'],
    sources: ['https://music.virginia.edu/och', 'https://as.virginia.edu/news/scaffolding-update-new-roof-slated-old-cabell-hall'] },
  { match: /university chapel/i, lines: ['Completed in 1890 in the Gothic Revival style', 'Its tower and pointed windows stand apart from the Jeffersonian core'],
    sources: ['https://officearchitect.virginia.edu/sites/officearchitect/files/2025-06/2025UVAHPFP.pdf'] },
  { match: /brooks hall/i, lines: ['Opened in 1877 as the Lewis Brooks Museum of Natural Science', 'Naturalist names and animal heads mark its facade'],
    sources: ['https://news.virginia.edu/content/whats-true-story-brooks-hall-architectural-historian-has-answer', 'https://anthropology.as.virginia.edu/brooks-hall-university-virginia-unraveling-mystery'] },
  { match: /^the corner$/i, lines: ['Across University Avenue from the Grounds, with local restaurants and shops'],
    sources: ['https://www.virginia.edu/life-uva/', 'https://www.openstreetmap.org/'] },
  { match: /verve/i, lines: ['12-story student housing development at 100 Stadium Road & Jefferson Park Ave (729,262 sq ft)', '463 units (1,332 beds), 386 structured parking spaces, and 25,000 sq ft of amenities', 'Developed by Subtext & ESG Architecture; Tower A topped out Dec 2025, Towers B & C mid-2026, opening Summer 2027'],
    sources: ['https://cvillepedia.org/VERVE_Charlottesville', 'https://subtextliving.com/subtext-unveils-largest-development-to-date-verve-charlottesville-at-university-of-virginia/', 'https://www.jm-a.com/about/news/'] },
  { match: /contemplative commons/i, lines: ['55,000 sq ft, four-story U-shaped biophilic building next to Dell Pond, completed September 2024', 'Designed by Aidlin Darling Design & VMDO Architects with fieldstone base walls, mass-timber colonnade, and aluminum brise-soleils', 'Includes an accessible elevated third-floor pedestrian bridge overlooking the Dell courtyard and water feature'],
    sources: ['https://www.architecturalrecord.com/articles/17961-a-building-and-site-for-contemplative-practice-by-aidlin-darling-design-takes-shape-at-the-university-of-virginia', 'https://news.virginia.edu/content/first-look-inside-new-contemplative-commons', 'https://metropolismag.com/projects/contemplative-commons-a-campus-building-that-asks-students-to-slow-down/'] },
  { match: /scott stadium/i, lines: ['UVA football consecutive field goals record: 15 straight without a miss by Brian Delaney (2020, surpassing Jake McInerney\'s 1989 record)'],
    sources: ['https://jerryratcliffe.com/10-things-we-learned-about-virginia-football-after-clemson/'] },
  { match: /white spot/i, lines: ['Classic Corner diner at 1407 University Avenue, home of the Gus Burger (cheeseburger topped with a fried egg)', 'Open Monday–Saturday (9:00 AM–2:00 AM / 2:30 AM); closed Sundays'],
    sources: ['https://www.thespotuva.com/', 'https://toast.app/r/the-spot-1407-university-avenue/order'] },
  { match: /4th-?year 5k|fourth-?year 5k|4y5k/i, lines: ['Annual all-ages Community of Care 5K tradition held on the morning of the last home football game from UVA Hospital Drive (135 Hospital Drive)', 'Organized by Peer Health Educators in memory of Leslie Baltz (1997) and honoring Lavel Davis Jr., Devin Chandler, and D\'Sean Perry'],
    sources: ['https://runsignup.com/Race/VA/Charlottesville/4thYear5k', 'https://news.virginia.edu/content/long-and-winding-road-4th-year-5k-30-years-old-and-still-going-strong'] },
];
const TYPE = { university: 'Academic building', college: 'Academic building', school: 'School', dormitory: 'Residence hall', apartments: 'Apartments', house: 'House', detached: 'House', residential: 'Residence', church: 'Church', chapel: 'Chapel', parking: 'Parking deck', hospital: 'Hospital', commercial: 'Commercial', retail: 'Shops', office: 'Offices', hotel: 'Hotel', stadium: 'Stadium', grandstand: 'Grandstand', library: 'Library', public: 'Public building', civic: 'Civic building', yes: 'Building', roof: 'Covered walk', restaurant:'Restaurant', cafe:'Cafe', fast_food:'Quick bite', pub:'Pub', bar:'Bar', books:'Bookshop', clothes:'Clothing shop', chemist:'Pharmacy', convenience:'Convenience store', beauty:'Beauty shop', hairdresser:'Hair salon', bank:'Bank', shoes:'Shoe shop', shoe:'Shoe shop', pastry:'Bakery', bakery:'Bakery', deli:'Deli', ice_cream:'Ice cream shop', supermarket:'Market' };
export function typeLabel(t) { return TYPE[t] || (t ? t[0].toUpperCase() + t.slice(1).replace(/_/g, ' ') : 'Building'); }
export function factFor(rec) {
  const f = rec.name && FACTS.find(f => f.match.test(rec.name));
  if (f) return { lines: f.lines, sources: f.sources };
  if (rec.business) return { lines: [rec.address ? `${typeLabel(rec.type)} · ${rec.address}` : typeLabel(rec.type), 'Store name and category from the local OpenStreetMap snapshot.'], sources: [rec.osmUrl, 'https://www.virginia.edu/life-uva/'].filter(Boolean) };
  const h = rec.top - rec.base, floors = Math.max(1, Math.round(h / 3.6));
  return { lines: [`${typeLabel(rec.type)} · about ${floors} floor${floors > 1 ? 's' : ''}`, `${Math.round(rec.area).toLocaleString()} m² footprint, from OpenStreetMap`], sources: [] };
}
