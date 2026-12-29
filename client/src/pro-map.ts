/**
 * The colours of the town's map in Tarvuz Pro: the green-grey ground of the app's own pages, white streets with an edge,
 * street names dark enough to read in the sun. Every key of the map's "light" flavour is here: the library takes them as one set.
 */
const ground = '#E6ECE8', edge = '#C6D1CA', white = '#FFFFFF', green = '#BFE0CB', ink = '#44544B';
export const PRO_MAP = {
  background: ground, earth: ground, park_a: '#CFE6D6', park_b: green, hospital: '#F0DEDE', industrial: '#DEE5E6', school: '#EAE6DA', wood_a: '#CFE6D6', wood_b: green, pedestrian: '#ECEEE6', scrub_a: '#D6E6DB', scrub_b: '#C6E0CF',
  glacier: white, sand: '#ECE8D8', beach: '#EFEAD6', aerodrome: '#E0E4E6', runway: '#F2F3F5', water: '#A9D3E8', zoo: '#CFE6D6', military: '#E0E0E0',
  tunnel_other_casing: edge, tunnel_minor_casing: edge, tunnel_link_casing: edge, tunnel_major_casing: edge, tunnel_highway_casing: edge, tunnel_other: '#DDE4DF', tunnel_minor: '#DDE4DF', tunnel_link: '#DDE4DF', tunnel_major: '#DDE4DF', tunnel_highway: '#DDE4DF',
  pier: '#DDE4DF', buildings: '#D3DCD6', minor_service_casing: edge, minor_casing: edge, link_casing: edge, major_casing_late: '#B4C2BA', highway_casing_late: '#A9BAB0',
  other: '#F4F7F5', minor_service: '#F6F9F7', minor_a: white, minor_b: white, link: white, major_casing_early: '#B4C2BA', major: white, highway_casing_early: '#A9BAB0', highway: '#FFF6DC', railway: '#9FB0A6', boundaries: '#94A59B',
  bridges_other_casing: edge, bridges_minor_casing: edge, bridges_link_casing: edge, bridges_major_casing: '#B4C2BA', bridges_highway_casing: '#A9BAB0', bridges_other: white, bridges_minor: white, bridges_link: white, bridges_major: white, bridges_highway: '#FFF6DC',
  roads_label_minor: ink, roads_label_minor_halo: white, roads_label_major: '#33443B', roads_label_major_halo: white, ocean_label: '#4E7FA0', subplace_label: '#5C6C63', subplace_label_halo: ground, city_label: '#1F2E26', city_label_halo: ground,
  state_label: '#7D8C84', state_label_halo: ground, country_label: '#7D8C84', address_label: '#5C6C63', address_label_halo: white,
  pois: { blue: '#1A8CBD', green: '#20834D', lapis: '#315BCF', pink: '#C93A93', red: '#D62839', slategray: '#5B6B62', tangerine: '#CB6704', turquoise: '#0D9AA5' },
  landcover: { grassland: 'rgba(214,234,221,1)', barren: 'rgba(240,236,222,1)', urban_area: 'rgba(230,236,232,1)', farmland: 'rgba(222,236,226,1)', glacier: 'rgba(255,255,255,1)', scrub: 'rgba(224,234,220,1)', forest: 'rgba(196,226,208,1)' },
};
