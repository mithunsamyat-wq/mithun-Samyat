/**
 * Complete 118-Element Periodic Table + Engineering & Quantum Materials Catalog
 * + Deterministic PhET-style Physical & Chemical Chamber Simulator.
 */

export type MaterialCategory =
  | 'alkali'
  | 'alkaline-earth'
  | 'transition'
  | 'post-transition'
  | 'metalloid'
  | 'nonmetal'
  | 'halogen'
  | 'noble-gas'
  | 'lanthanide'
  | 'actinide'
  | 'composite'
  | 'semiconductor'
  | 'quantum'
  | 'biological';

export interface UniversalLabMaterial {
  id: string;
  symbol: string;
  name: string;
  atomicNumber: number | null; // 1..118 for periodic elements, null for engineered materials
  atomicMass: number; // g/mol or effective molar mass
  category: MaterialCategory;
  meltingPointK: number;
  boilingPointK: number;
  densityGcm3: number;
  electronegativity: number; // Pauling scale (0 if noble/composite)
  valenceElectrons: number;
  colorHex: string;
  keyUse: string;
}

const CATEGORY_COLOR: Record<MaterialCategory, string> = {
  alkali: '#f97316',
  'alkaline-earth': '#fb923c',
  transition: '#38bdf8',
  'post-transition': '#60a5fa',
  metalloid: '#a78bfa',
  nonmetal: '#10b981',
  halogen: '#facc15',
  'noble-gas': '#ec4899',
  lanthanide: '#2dd4bf',
  actinide: '#fb7185',
  composite: '#ff6b00',
  semiconductor: '#6366f1',
  quantum: '#c084fc',
  biological: '#34d399',
};

// Compact tuple: [Z, symbol, name, mass, category, meltK, boilK, density, en, valence, keyUse]
type ElementTuple = [
  number,
  string,
  string,
  number,
  MaterialCategory,
  number,
  number,
  number,
  number,
  number,
  string
];

const RAW_ELEMENTS: ElementTuple[] = [
  [1, 'H', 'Hydrogen', 1.008, 'nonmetal', 14, 20, 0.00009, 2.2, 1, 'Fuel cells, fusion plasma, rocket propellant'],
  [2, 'He', 'Helium', 4.0026, 'noble-gas', 1, 4.2, 0.00018, 0, 2, 'Cryogenic superconducting magnets, lift gas'],
  [3, 'Li', 'Lithium', 6.94, 'alkali', 454, 1615, 0.534, 0.98, 1, 'EV battery anodes, lightweight aerospace alloys'],
  [4, 'Be', 'Beryllium', 9.0122, 'alkaline-earth', 1560, 2742, 1.85, 1.57, 2, 'Space telescope mirrors, X-ray windows'],
  [5, 'B', 'Boron', 10.81, 'metalloid', 2349, 4200, 2.34, 2.04, 3, 'P-type semiconductor dopant, borosilicate glass'],
  [6, 'C', 'Carbon', 12.011, 'nonmetal', 3823, 4098, 2.26, 2.55, 4, 'Graphene, carbon fiber, diamond, organic chemistry'],
  [7, 'N', 'Nitrogen', 14.007, 'nonmetal', 63, 77, 0.00125, 3.04, 5, 'Cryogenics, GaN semiconductors, inert blanketing'],
  [8, 'O', 'Oxygen', 15.999, 'nonmetal', 54, 90, 0.00143, 3.44, 6, 'Combustion oxidizer, oxide dielectrics, respiration'],
  [9, 'F', 'Fluorine', 18.998, 'halogen', 53, 85, 0.0017, 3.98, 7, 'Plasma wafer etching, PTFE polymers'],
  [10, 'Ne', 'Neon', 20.18, 'noble-gas', 24.5, 27.1, 0.0009, 0, 8, 'Excimer lithography lasers, plasma signage'],
  [11, 'Na', 'Sodium', 22.99, 'alkali', 371, 1156, 0.97, 0.93, 1, 'Sodium-ion batteries, liquid-metal reactor coolant'],
  [12, 'Mg', 'Magnesium', 24.305, 'alkaline-earth', 923, 1363, 1.74, 1.31, 2, 'Ultralight automotive & aerospace structural frames'],
  [13, 'Al', 'Aluminum', 26.982, 'post-transition', 933, 2792, 2.7, 1.61, 3, 'EV chassis, heat sinks, aircraft fuselages'],
  [14, 'Si', 'Silicon', 28.085, 'metalloid', 1687, 3538, 2.33, 1.9, 4, 'CMOS microchips, photovoltaics, MEMS sensors'],
  [15, 'P', 'Phosphorus', 30.974, 'nonmetal', 317, 553, 1.82, 2.19, 5, 'N-type silicon doping, LFP battery cathodes, DNA'],
  [16, 'S', 'Sulfur', 32.06, 'nonmetal', 388, 718, 2.07, 2.58, 6, 'Li-S solid-state batteries, vulcanized rubber'],
  [17, 'Cl', 'Chlorine', 35.45, 'halogen', 171, 239, 0.0032, 3.16, 7, 'Water purification, PVC, semiconductor cleaning'],
  [18, 'Ar', 'Argon', 39.948, 'noble-gas', 84, 87, 0.00178, 0, 8, 'Sputtering plasma, TIG welding shield gas'],
  [19, 'K', 'Potassium', 39.098, 'alkali', 336, 1032, 0.86, 0.82, 1, 'Electrolytes, agricultural fertilizers, bio-signaling'],
  [20, 'Ca', 'Calcium', 40.078, 'alkaline-earth', 1115, 1757, 1.55, 1.0, 2, 'Metallurgy reducing agent, structural biomaterials'],
  [21, 'Sc', 'Scandium', 44.956, 'transition', 1814, 3109, 2.99, 1.36, 3, 'High-strength Al-Sc aerospace alloys, solid-oxide cells'],
  [22, 'Ti', 'Titanium', 47.867, 'transition', 1941, 3560, 4.51, 1.54, 4, 'Jet turbines, biomedical implants, spacecraft hulls'],
  [23, 'V', 'Vanadium', 50.942, 'transition', 2183, 3680, 6.11, 1.63, 5, 'Grid redox flow batteries, high-strength tool steel'],
  [24, 'Cr', 'Chromium', 51.996, 'transition', 2180, 2944, 7.19, 1.66, 6, 'Stainless steel corrosion barrier, hard coatings'],
  [25, 'Mn', 'Manganese', 54.938, 'transition', 1519, 2334, 7.43, 1.55, 7, 'NMC EV battery cathodes, wear-resistant steel'],
  [26, 'Fe', 'Iron', 55.845, 'transition', 1811, 3134, 7.87, 1.83, 8, 'Structural steel, electric motor cores, hemoglobin'],
  [27, 'Co', 'Cobalt', 58.933, 'transition', 1768, 3200, 8.9, 1.88, 9, 'Superalloys, high-density lithium cathodes, magnets'],
  [28, 'Ni', 'Nickel', 58.693, 'transition', 1728, 3186, 8.91, 1.91, 10, 'High-nickel EV cells, jet engine superalloys'],
  [29, 'Cu', 'Copper', 63.546, 'transition', 1358, 2835, 8.96, 1.9, 11, 'Chip M1 interconnects, EV stator windings, PCBs'],
  [30, 'Zn', 'Zinc', 65.38, 'transition', 693, 1180, 7.14, 1.65, 12, 'Galvanization, zinc-air batteries, brass alloys'],
  [31, 'Ga', 'Gallium', 69.723, 'post-transition', 303, 2477, 5.91, 1.81, 3, 'GaN fast chargers, GaAs RF amplifiers, LEDs'],
  [32, 'Ge', 'Germanium', 72.63, 'metalloid', 1211, 3106, 5.32, 2.01, 4, 'Infrared optics, SiGe high-speed transistors, fiber'],
  [33, 'As', 'Arsenic', 74.922, 'metalloid', 1090, 887, 5.73, 2.18, 5, 'GaAs laser diodes, solar cells, semiconductor dopant'],
  [34, 'Se', 'Selenium', 78.971, 'nonmetal', 494, 958, 4.81, 2.55, 6, 'Photoconductors, CIGS thin-film solar panels'],
  [35, 'Br', 'Bromine', 79.904, 'halogen', 266, 332, 3.12, 2.96, 7, 'Flow battery electrolytes, flame retardants'],
  [36, 'Kr', 'Krypton', 83.798, 'noble-gas', 116, 120, 0.0037, 3.0, 8, 'Satellite Hall-effect ion thrusters, KrF lasers'],
  [37, 'Rb', 'Rubidium', 85.468, 'alkali', 312, 961, 1.53, 0.82, 1, 'Atomic clocks, quantum Bose-Einstein condensates'],
  [38, 'Sr', 'Strontium', 87.62, 'alkaline-earth', 1050, 1655, 2.64, 0.95, 2, 'Optical lattice atomic clocks, ferrite magnets'],
  [39, 'Y', 'Yttrium', 88.906, 'transition', 1799, 3609, 4.47, 1.22, 3, 'YBCO high-Tc superconductors, YAG lasers, LEDs'],
  [40, 'Zr', 'Zirconium', 91.224, 'transition', 2128, 4682, 6.52, 1.33, 4, 'Thermal barrier ceramics, nuclear cladding, zirconia'],
  [41, 'Nb', 'Niobium', 92.906, 'transition', 2750, 5017, 8.57, 1.6, 5, 'Superconducting qubits, MRI magnets, rocket nozzles'],
  [42, 'Mo', 'Molybdenum', 95.95, 'transition', 2896, 4912, 10.28, 2.16, 6, 'MoS2 2D transistors, high-temp furnace alloys'],
  [43, 'Tc', 'Technetium', 98, 'transition', 2430, 4538, 11.5, 1.9, 7, 'Medical nuclear imaging tracers'],
  [44, 'Ru', 'Ruthenium', 101.07, 'transition', 2607, 4423, 12.37, 2.2, 8, 'Sub-3nm chip barrier liners, hydrogen catalysis'],
  [45, 'Rh', 'Rhodium', 102.91, 'transition', 2237, 3968, 12.41, 2.28, 9, 'Catalytic converters, precision thermocouples'],
  [46, 'Pd', 'Palladium', 106.42, 'transition', 1828, 3236, 12.02, 2.2, 10, 'Hydrogen purification membranes, MLCC capacitors'],
  [47, 'Ag', 'Silver', 107.87, 'transition', 1235, 2435, 10.49, 1.93, 11, 'Highest electrical conductivity, solar cell contacts'],
  [48, 'Cd', 'Cadmium', 112.41, 'transition', 594, 1040, 8.65, 1.69, 12, 'CdTe thin-film photovoltaics, quantum dots'],
  [49, 'In', 'Indium', 114.82, 'post-transition', 430, 2345, 7.31, 1.78, 3, 'ITO transparent touchscreens, InP photonics'],
  [50, 'Sn', 'Tin', 118.71, 'post-transition', 505, 2875, 7.29, 1.96, 4, 'Lead-free PCB solder, EUV plasma light droplets'],
  [51, 'Sb', 'Antimony', 121.76, 'metalloid', 904, 1860, 6.69, 2.05, 5, 'Phase-change memory alloys, IR detectors'],
  [52, 'Te', 'Tellurium', 127.6, 'metalloid', 723, 1261, 6.24, 2.1, 6, 'Thermoelectric coolers, CdTe solar modules'],
  [53, 'I', 'Iodine', 126.9, 'halogen', 387, 457, 4.93, 2.66, 7, 'Perovskite solar cells, satellite ion propulsion'],
  [54, 'Xe', 'Xenon', 131.29, 'noble-gas', 161, 165, 0.0059, 2.6, 8, 'Deep-space ion drives, dark matter detectors'],
  [55, 'Cs', 'Cesium', 132.91, 'alkali', 302, 944, 1.93, 0.79, 1, 'SI second definition atomic clocks, space navigation'],
  [56, 'Ba', 'Barium', 137.33, 'alkaline-earth', 1000, 2170, 3.62, 0.89, 2, 'BaTiO3 high-k capacitors, YBCO superconductors'],
  [57, 'La', 'Lanthanum', 138.91, 'lanthanide', 1193, 3737, 6.15, 1.1, 3, 'High-refractive camera lenses, NiMH electrodes'],
  [58, 'Ce', 'Cerium', 140.12, 'lanthanide', 1068, 3716, 6.77, 1.12, 3, 'CMP wafer polishing slurry, catalytic oxidation'],
  [59, 'Pr', 'Praseodymium', 140.91, 'lanthanide', 1208, 3793, 6.77, 1.13, 3, 'High-strength EV permanent magnets, fiber amps'],
  [60, 'Nd', 'Neodymium', 144.24, 'lanthanide', 1297, 3347, 7.01, 1.14, 3, 'NdFeB ultra-strong EV traction motor magnets'],
  [61, 'Pm', 'Promethium', 145, 'lanthanide', 1315, 3273, 7.26, 1.13, 3, 'Betavoltaic micro-batteries for space probes'],
  [62, 'Sm', 'Samarium', 150.36, 'lanthanide', 1345, 2067, 7.52, 1.17, 3, 'High-temperature SmCo magnets, neutron absorbers'],
  [63, 'Eu', 'Europium', 151.96, 'lanthanide', 1099, 1802, 5.24, 1.2, 3, 'Red/blue OLED & LED phosphors, anti-counterfeit ink'],
  [64, 'Gd', 'Gadolinium', 157.25, 'lanthanide', 1585, 3546, 7.9, 1.2, 3, 'Magnetic refrigeration, MRI contrast agents'],
  [65, 'Tb', 'Terbium', 158.93, 'lanthanide', 1629, 3503, 8.23, 1.1, 3, 'Terfenol-D magnetostrictive actuators, green LEDs'],
  [66, 'Dy', 'Dysprosium', 162.5, 'lanthanide', 1680, 2840, 8.54, 1.22, 3, 'High-coercivity EV motor magnets at high temp'],
  [67, 'Ho', 'Holmium', 164.93, 'lanthanide', 1734, 2993, 8.8, 1.23, 3, 'Strongest magnetic moment, surgical lasers'],
  [68, 'Er', 'Erbium', 167.26, 'lanthanide', 1802, 3141, 9.07, 1.24, 3, 'EDFA transoceanic optical fiber amplifiers'],
  [69, 'Tm', 'Thulium', 168.93, 'lanthanide', 1818, 2223, 9.32, 1.25, 3, 'Portable X-ray sources, eye-safe LiDAR lasers'],
  [70, 'Yb', 'Ytterbium', 173.05, 'lanthanide', 1097, 1469, 6.9, 1.1, 3, 'Trapped-ion quantum computers, industrial fiber lasers'],
  [71, 'Lu', 'Lutetium', 174.97, 'lanthanide', 1925, 3675, 9.84, 1.27, 3, 'PET scanner scintillators, high-index immersion optics'],
  [72, 'Hf', 'Hafnium', 178.49, 'transition', 2506, 4876, 13.31, 1.3, 4, 'HfO2 high-k transistor gate dielectric in modern CPUs'],
  [73, 'Ta', 'Tantalum', 180.95, 'transition', 3290, 5731, 16.69, 1.5, 5, 'Copper barrier liners, high-reliability capacitors'],
  [74, 'W', 'Tungsten', 183.84, 'transition', 3695, 5828, 19.25, 2.36, 6, 'Chip contact plugs, fusion diverter armor, filaments'],
  [75, 'Re', 'Rhenium', 186.21, 'transition', 3459, 5869, 21.02, 1.9, 7, 'Single-crystal jet turbine blades, rocket thrusters'],
  [76, 'Os', 'Osmium', 190.23, 'transition', 3306, 5285, 22.59, 2.2, 8, 'Densest stable element, ultra-hard electrical contacts'],
  [77, 'Ir', 'Iridium', 192.22, 'transition', 2719, 4701, 22.56, 2.2, 9, 'Green hydrogen PEM electrolyzers, spark plugs'],
  [78, 'Pt', 'Platinum', 195.08, 'transition', 2041, 4098, 21.45, 2.28, 10, 'Hydrogen fuel cell catalysts, precision lab sensors'],
  [79, 'Au', 'Gold', 196.97, 'transition', 1337, 3129, 19.3, 2.54, 11, 'Wire bonding, space thermal shields, nanophotonics'],
  [80, 'Hg', 'Mercury', 200.59, 'transition', 234, 630, 13.53, 2.0, 12, 'Liquid-metal physics benchmarks, UV discharge lamps'],
  [81, 'Tl', 'Thallium', 204.38, 'post-transition', 577, 1746, 11.85, 1.62, 3, 'Infrared optical crystals, high-Tc superconductors'],
  [82, 'Pb', 'Lead', 207.2, 'post-transition', 601, 2022, 11.34, 2.33, 4, 'Radiation shielding, acoustic damping, perovskites'],
  [83, 'Bi', 'Bismuth', 208.98, 'post-transition', 545, 1837, 9.78, 2.02, 5, 'Bi2Te3 thermoelectrics, topological insulators'],
  [84, 'Po', 'Polonium', 209, 'post-transition', 527, 1235, 9.2, 2.0, 6, 'Radioisotope thermal sources, anti-static physics'],
  [85, 'At', 'Astatine', 210, 'halogen', 575, 610, 7.0, 2.2, 7, 'Targeted alpha-particle oncology research'],
  [86, 'Rn', 'Radon', 222, 'noble-gas', 202, 211, 0.0097, 2.2, 8, 'Geophysical seismic & atmospheric tracing'],
  [87, 'Fr', 'Francium', 223, 'alkali', 300, 950, 1.87, 0.7, 1, 'Atomic parity violation & laser-trap physics'],
  [88, 'Ra', 'Radium', 226, 'alkaline-earth', 973, 2010, 5.5, 0.9, 2, 'Targeted radiopharmaceutical alpha therapy'],
  [89, 'Ac', 'Actinium', 227, 'actinide', 1323, 3471, 10.07, 1.1, 3, 'Targeted alpha-emitter medical research'],
  [90, 'Th', 'Thorium', 232.04, 'actinide', 2023, 5061, 11.72, 1.3, 4, 'Molten-salt clean nuclear reactors, nuclear clocks'],
  [91, 'Pa', 'Protactinium', 231.04, 'actinide', 1841, 4300, 15.37, 1.5, 5, 'Paleoceanography radiometric dating'],
  [92, 'U', 'Uranium', 238.03, 'actinide', 1405, 4404, 19.1, 1.38, 6, 'Fission power generation, deep-space reactors'],
  [93, 'Np', 'Neptunium', 237, 'actinide', 917, 4273, 20.45, 1.36, 5, 'High-energy neutron detectors, Pu-238 precursor'],
  [94, 'Pu', 'Plutonium', 244, 'actinide', 913, 3501, 19.84, 1.28, 6, 'Deep-space RTG power for Voyager & Mars rovers'],
  [95, 'Am', 'Americium', 243, 'actinide', 1449, 2880, 13.67, 1.13, 3, 'Ionization smoke detectors, industrial gauges'],
  [96, 'Cm', 'Curium', 247, 'actinide', 1613, 3383, 13.51, 1.28, 3, 'Mars rover Alpha Particle X-Ray Spectrometers'],
  [97, 'Bk', 'Berkelium', 247, 'actinide', 1259, 2900, 14.78, 1.3, 3, 'Superheavy element synthesis target'],
  [98, 'Cf', 'Californium', 251, 'actinide', 1173, 1743, 15.1, 1.3, 3, 'Reactor startup neutron source, mineral analysis'],
  [99, 'Es', 'Einsteinium', 252, 'actinide', 1133, 1269, 8.84, 1.3, 3, 'Actinide chemistry & nuclear structure studies'],
  [100, 'Fm', 'Fermium', 257, 'actinide', 1800, 2200, 9.7, 1.3, 3, 'Heavy-element nuclear physics research'],
  [101, 'Md', 'Mendelevium', 258, 'actinide', 1100, 1800, 10.3, 1.3, 3, 'Heavy-ion nuclear reaction studies'],
  [102, 'No', 'Nobelium', 259, 'actinide', 1100, 1800, 9.9, 1.3, 2, 'Laser spectroscopy of transactinide atoms'],
  [103, 'Lr', 'Lawrencium', 266, 'actinide', 1900, 2600, 14.4, 1.3, 3, 'Relativistic electron shell research'],
  [104, 'Rf', 'Rutherfordium', 267, 'transition', 2400, 5800, 17.0, 1.3, 4, 'Transactinide group-4 chemistry'],
  [105, 'Db', 'Dubnium', 268, 'transition', 2500, 5600, 21.6, 1.4, 5, 'Superheavy group-5 bonding studies'],
  [106, 'Sg', 'Seaborgium', 269, 'transition', 2600, 5500, 23.0, 1.5, 6, 'Hexacarbonyl relativistic complex studies'],
  [107, 'Bh', 'Bohrium', 270, 'transition', 2500, 5200, 26.0, 1.5, 7, 'Superheavy oxychloride volatility studies'],
  [108, 'Hs', 'Hassium', 277, 'transition', 2500, 5000, 27.0, 1.6, 8, 'Tetroxide gas-phase nuclear chemistry'],
  [109, 'Mt', 'Meitnerium', 278, 'transition', 2400, 4800, 27.5, 1.6, 9, 'Nuclear shell stability research'],
  [110, 'Ds', 'Darmstadtium', 281, 'transition', 2300, 4700, 26.5, 1.7, 10, 'Heavy-ion fusion physics'],
  [111, 'Rg', 'Roentgenium', 282, 'transition', 2200, 4600, 22.5, 1.7, 11, 'Relativistic coinage-metal theory'],
  [112, 'Cn', 'Copernicium', 285, 'transition', 283, 340, 14.0, 1.8, 12, 'Closed-shell volatile metal studies'],
  [113, 'Nh', 'Nihonium', 286, 'post-transition', 700, 1400, 16.0, 1.8, 3, 'Cold-fusion superheavy discovery'],
  [114, 'Fl', 'Flerovium', 289, 'post-transition', 284, 380, 11.4, 1.9, 4, 'Island-of-stability relativistic physics'],
  [115, 'Mc', 'Moscovium', 290, 'post-transition', 670, 1400, 13.5, 1.9, 5, 'Superheavy alpha-decay chain research'],
  [116, 'Lv', 'Livermorium', 293, 'post-transition', 709, 1085, 12.9, 2.0, 6, 'Hot-fusion nuclear cross-section studies'],
  [117, 'Ts', 'Tennessine', 294, 'halogen', 723, 883, 7.2, 2.1, 7, 'Superheavy metalloid-halogen boundary'],
  [118, 'Og', 'Oganesson', 294, 'noble-gas', 325, 450, 7.2, 0, 8, 'Strongest spin-orbit relativistic noble element'],
];

export const PERIODIC_ELEMENTS: UniversalLabMaterial[] = RAW_ELEMENTS.map(
  ([z, symbol, name, mass, category, meltK, boilK, density, en, valence, keyUse]) => ({
    id: `el-${z}-${symbol.toLowerCase()}`,
    symbol,
    name,
    atomicNumber: z,
    atomicMass: mass,
    category,
    meltingPointK: meltK,
    boilingPointK: boilK,
    densityGcm3: density,
    electronegativity: en,
    valenceElectrons: valence,
    colorHex: CATEGORY_COLOR[category],
    keyUse,
  })
);

export const ENGINEERING_MATERIALS: UniversalLabMaterial[] = [
  {
    id: 'mat-graphene',
    symbol: 'Gr',
    name: 'Monolayer Graphene',
    atomicNumber: null,
    atomicMass: 12.01,
    category: 'quantum',
    meltingPointK: 4510,
    boilingPointK: 5000,
    densityGcm3: 2.26,
    electronegativity: 2.55,
    valenceElectrons: 4,
    colorHex: '#a855f7',
    keyUse: 'Ultra-high electron mobility, ballistic transistors, composite reinforcement',
  },
  {
    id: 'mat-sic',
    symbol: 'SiC',
    name: 'Silicon Carbide (4H-SiC)',
    atomicNumber: null,
    atomicMass: 40.1,
    category: 'semiconductor',
    meltingPointK: 3003,
    boilingPointK: 3400,
    densityGcm3: 3.21,
    electronegativity: 2.22,
    valenceElectrons: 4,
    colorHex: '#6366f1',
    keyUse: '800V EV traction inverters, extreme-temperature power electronics',
  },
  {
    id: 'mat-gan',
    symbol: 'GaN',
    name: 'Gallium Nitride',
    atomicNumber: null,
    atomicMass: 83.73,
    category: 'semiconductor',
    meltingPointK: 2773,
    boilingPointK: 3100,
    densityGcm3: 6.15,
    electronegativity: 2.42,
    valenceElectrons: 4,
    colorHex: '#38bdf8',
    keyUse: 'High-frequency 5G/6G RF amplifiers, compact GaN power adapters, blue LEDs',
  },
  {
    id: 'mat-ybco',
    symbol: 'YBCO',
    name: 'YBCO High-Tc Superconductor',
    atomicNumber: null,
    atomicMass: 666.2,
    category: 'quantum',
    meltingPointK: 1280,
    boilingPointK: 2200,
    densityGcm3: 6.3,
    electronegativity: 2.1,
    valenceElectrons: 2,
    colorHex: '#c084fc',
    keyUse: '93K zero-resistance maglev coils, compact fusion magnets',
  },
  {
    id: 'mat-cfrp',
    symbol: 'CFRP',
    name: 'Carbon Fiber Composite',
    atomicNumber: null,
    atomicMass: 16.5,
    category: 'composite',
    meltingPointK: 1950,
    boilingPointK: 3600,
    densityGcm3: 1.58,
    electronegativity: 2.5,
    valenceElectrons: 4,
    colorHex: '#ff6b00',
    keyUse: 'F1 monocoques, EV hypercar tubs, spacecraft wings',
  },
  {
    id: 'mat-ti64',
    symbol: 'Ti64',
    name: 'Ti-6Al-4V Aerospace Alloy',
    atomicNumber: null,
    atomicMass: 46.2,
    category: 'composite',
    meltingPointK: 1933,
    boilingPointK: 3550,
    densityGcm3: 4.43,
    electronegativity: 1.56,
    valenceElectrons: 4,
    colorHex: '#94a3b8',
    keyUse: 'Supersonic airframes, 3D-printed rocket parts, medical implants',
  },
  {
    id: 'mat-perovskite',
    symbol: 'PVK',
    name: 'Halide Perovskite (MAPbI₃)',
    atomicNumber: null,
    atomicMass: 619.9,
    category: 'semiconductor',
    meltingPointK: 580,
    boilingPointK: 920,
    densityGcm3: 4.16,
    electronegativity: 2.4,
    valenceElectrons: 4,
    colorHex: '#f59e0b',
    keyUse: 'Next-gen tandem 33%+ efficiency photovoltaics & LEDs',
  },
  {
    id: 'mat-aerogel',
    symbol: 'SiO₂-A',
    name: 'Silica Aerogel',
    atomicNumber: null,
    atomicMass: 60.08,
    category: 'composite',
    meltingPointK: 1473,
    boilingPointK: 2500,
    densityGcm3: 0.003,
    electronegativity: 2.6,
    valenceElectrons: 4,
    colorHex: '#7dd3fc',
    keyUse: 'Mars rover thermal insulation, hypervelocity stardust capture',
  },
  {
    id: 'mat-li-nmc',
    symbol: 'NMC811',
    name: 'Li-NMC811 Battery Cathode',
    atomicNumber: null,
    atomicMass: 97.3,
    category: 'composite',
    meltingPointK: 1380,
    boilingPointK: 2600,
    densityGcm3: 4.75,
    electronegativity: 2.3,
    valenceElectrons: 2,
    colorHex: '#10b981',
    keyUse: 'High-energy-density EV battery cells (>280 Wh/kg)',
  },
  {
    id: 'mat-nitinol',
    symbol: 'NiTi',
    name: 'Nitinol Shape-Memory Alloy',
    atomicNumber: null,
    atomicMass: 53.3,
    category: 'composite',
    meltingPointK: 1583,
    boilingPointK: 3100,
    densityGcm3: 6.45,
    electronegativity: 1.72,
    valenceElectrons: 4,
    colorHex: '#2dd4bf',
    keyUse: 'Superelastic robotic muscles, deployable Mars rover tires, stents',
  },
  {
    id: 'mat-h2o',
    symbol: 'H₂O',
    name: 'Deionized Water',
    atomicNumber: null,
    atomicMass: 18.015,
    category: 'biological',
    meltingPointK: 273.15,
    boilingPointK: 373.15,
    densityGcm3: 1.0,
    electronegativity: 2.82,
    valenceElectrons: 8,
    colorHex: '#38bdf8',
    keyUse: 'Universal solvent, electrolysis hydrogen feedstock, thermal coolant',
  },
  {
    id: 'mat-nacl',
    symbol: 'NaCl',
    name: 'Sodium Chloride Electrolyte',
    atomicNumber: null,
    atomicMass: 58.44,
    category: 'composite',
    meltingPointK: 1074,
    boilingPointK: 1738,
    densityGcm3: 2.16,
    electronegativity: 2.04,
    valenceElectrons: 8,
    colorHex: '#e2e8f0',
    keyUse: 'Molten-salt thermal storage, ionic conductivity labs',
  },
  {
    id: 'mat-hcl',
    symbol: 'HCl',
    name: 'Hydrochloric Acid (1M)',
    atomicNumber: null,
    atomicMass: 36.46,
    category: 'biological',
    meltingPointK: 159,
    boilingPointK: 188,
    densityGcm3: 1.18,
    electronegativity: 2.68,
    valenceElectrons: 8,
    colorHex: '#fb7185',
    keyUse: 'Strong acid titration, metal etching, pH kinetics',
  },
  {
    id: 'mat-naoh',
    symbol: 'NaOH',
    name: 'Sodium Hydroxide (1M)',
    atomicNumber: null,
    atomicMass: 40.0,
    category: 'biological',
    meltingPointK: 596,
    boilingPointK: 1661,
    densityGcm3: 2.13,
    electronegativity: 2.1,
    valenceElectrons: 8,
    colorHex: '#f472b6',
    keyUse: 'Strong base neutralization, silicon anisotropic wet etching',
  },
  {
    id: 'mat-diamond',
    symbol: 'C-Dia',
    name: 'Synthetic CVD Diamond',
    atomicNumber: null,
    atomicMass: 12.011,
    category: 'quantum',
    meltingPointK: 4300,
    boilingPointK: 5100,
    densityGcm3: 3.51,
    electronegativity: 2.55,
    valenceElectrons: 4,
    colorHex: '#e0f2fe',
    keyUse: 'NV-center room-temp quantum sensors, ultimate chip heat spreaders',
  },
  {
    id: 'mat-dna',
    symbol: 'DNA',
    name: 'Double-Helix Nucleic Acid',
    atomicNumber: null,
    atomicMass: 650,
    category: 'biological',
    meltingPointK: 358,
    boilingPointK: 420,
    densityGcm3: 1.7,
    electronegativity: 2.7,
    valenceElectrons: 6,
    colorHex: '#34d399',
    keyUse: 'CRISPR gene editing, DNA origami nanomachines, molecular storage',
  },
];

export const ALL_UNIVERSAL_MATERIALS: UniversalLabMaterial[] = [
  ...PERIODIC_ELEMENTS,
  ...ENGINEERING_MATERIALS,
];

export type ChamberEnvironment = 'vacuum' | 'air' | 'aqueous' | 'cryogenic' | 'plasma';

export interface ChamberSimulationInput {
  materialIds: string[];
  temperatureK: number;
  pressureAtm: number;
  electricFieldKvM: number;
  environment: ChamberEnvironment;
}

export interface MaterialPhaseReadout {
  id: string;
  symbol: string;
  name: string;
  phase: 'solid' | 'liquid' | 'gas' | 'plasma' | 'superconducting';
  colorHex: string;
}

export interface ChamberSimulationResult {
  selectedMaterials: UniversalLabMaterial[];
  materialPhases: MaterialPhaseReadout[];
  dominantPhase: 'solid' | 'liquid' | 'gas' | 'plasma' | 'superconducting';
  thermalEnergyEv: number;
  avgDensityGcm3: number;
  electronegativityDelta: number;
  predictedBondType: 'Ionic / Exothermic' | 'Polar Covalent' | 'Metallic Alloy' | 'Inert / Physical Mix' | 'Single-Material Study';
  reactivityIndex: number; // 0..100
  plasmaIonizationPct: number; // 0..100
  safetyNote: string;
}

export function findMaterialById(id: string): UniversalLabMaterial | undefined {
  return ALL_UNIVERSAL_MATERIALS.find((m) => m.id === id);
}

export function searchUniversalMaterials(
  query: string,
  categoryFilter: MaterialCategory | 'all' | 'elements' | 'engineered' = 'all'
): UniversalLabMaterial[] {
  const q = query.trim().toLowerCase();
  return ALL_UNIVERSAL_MATERIALS.filter((item) => {
    if (categoryFilter === 'elements' && item.atomicNumber === null) return false;
    if (categoryFilter === 'engineered' && item.atomicNumber !== null) return false;
    if (
      categoryFilter !== 'all' &&
      categoryFilter !== 'elements' &&
      categoryFilter !== 'engineered' &&
      item.category !== categoryFilter
    ) {
      return false;
    }
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.symbol.toLowerCase().includes(q) ||
      item.keyUse.toLowerCase().includes(q) ||
      (item.atomicNumber !== null && String(item.atomicNumber) === q)
    );
  });
}

export function simulateMaterialsReaction(input: ChamberSimulationInput): ChamberSimulationResult {
  const tempK = Math.max(1, Math.min(10000, Number(input.temperatureK) || 298));
  const pressureAtm = Math.max(0.01, Math.min(1000, Number(input.pressureAtm) || 1));
  const eField = Math.max(0, Math.min(200, Number(input.electricFieldKvM) || 0));

  const selectedMaterials = input.materialIds
    .map((id) => findMaterialById(id))
    .filter((m): m is UniversalLabMaterial => Boolean(m));

  // Effective thermal energy kB * T in electron-volts (kB = 8.617333e-5 eV/K)
  const thermalEnergyEv = Number((tempK * 8.617333e-5).toFixed(4));

  // Pressure modestly shifts boiling point via Clausius-Clapeyron approximation
  const pressureShift = 1 + Math.log10(pressureAtm) * 0.14;
  const plasmaThresholdK = Math.max(2600, 4800 - eField * 18);

  const materialPhases: MaterialPhaseReadout[] = selectedMaterials.map((m) => {
    let phase: MaterialPhaseReadout['phase'] = 'solid';
    if (
      (m.id === 'mat-ybco' && tempK <= 93) ||
      (m.symbol === 'Nb' && tempK <= 9.2) ||
      (m.symbol === 'Hg' && tempK <= 4.15) ||
      (m.symbol === 'Pb' && tempK <= 7.2)
    ) {
      phase = 'superconducting';
    } else if (input.environment === 'plasma' || tempK >= plasmaThresholdK) {
      phase = 'plasma';
    } else if (tempK >= m.boilingPointK * pressureShift) {
      phase = 'gas';
    } else if (tempK >= m.meltingPointK) {
      phase = 'liquid';
    } else {
      phase = 'solid';
    }
    return {
      id: m.id,
      symbol: m.symbol,
      name: m.name,
      phase,
      colorHex: m.colorHex,
    };
  });

  const dominantPhase: ChamberSimulationResult['dominantPhase'] = materialPhases.some(
    (p) => p.phase === 'superconducting'
  )
    ? 'superconducting'
    : materialPhases.some((p) => p.phase === 'plasma')
      ? 'plasma'
      : materialPhases.some((p) => p.phase === 'gas')
        ? 'gas'
        : materialPhases.some((p) => p.phase === 'liquid')
          ? 'liquid'
          : 'solid';

  const avgDensityGcm3 =
    selectedMaterials.length === 0
      ? 0
      : Number(
          (
            selectedMaterials.reduce((acc, m) => acc + m.densityGcm3, 0) /
            selectedMaterials.length
          ).toFixed(3)
        );

  const activeEns = selectedMaterials
    .map((m) => m.electronegativity)
    .filter((v) => v > 0);
  const electronegativityDelta =
    activeEns.length >= 2
      ? Number((Math.max(...activeEns) - Math.min(...activeEns)).toFixed(2))
      : 0;

  const hasNobleOnly =
    selectedMaterials.length > 0 &&
    selectedMaterials.every((m) => m.category === 'noble-gas');
  const hasAlkaliAndWater =
    selectedMaterials.some((m) => m.category === 'alkali') &&
    (input.environment === 'aqueous' || selectedMaterials.some((m) => m.id === 'mat-h2o'));

  let predictedBondType: ChamberSimulationResult['predictedBondType'] = 'Single-Material Study';
  if (selectedMaterials.length >= 2) {
    if (hasNobleOnly) {
      predictedBondType = 'Inert / Physical Mix';
    } else if (electronegativityDelta >= 1.7 || hasAlkaliAndWater) {
      predictedBondType = 'Ionic / Exothermic';
    } else if (
      selectedMaterials.every(
        (m) =>
          m.category === 'transition' ||
          m.category === 'alkaline-earth' ||
          m.category === 'post-transition' ||
          m.category === 'composite'
      )
    ) {
      predictedBondType = 'Metallic Alloy';
    } else if (electronegativityDelta >= 0.4) {
      predictedBondType = 'Polar Covalent';
    } else {
      predictedBondType = 'Inert / Physical Mix';
    }
  }

  let reactivityScore = 10;
  if (hasNobleOnly) {
    reactivityScore = Math.min(25, Math.round(eField * 0.15));
  } else {
    reactivityScore = Math.round(
      Math.min(
        100,
        electronegativityDelta * 24 +
          (hasAlkaliAndWater ? 45 : 0) +
          Math.min(35, tempK / 140) +
          eField * 0.25 +
          (input.environment === 'plasma' ? 22 : 0)
      )
    );
  }

  const plasmaIonizationPct =
    dominantPhase === 'plasma'
      ? Math.min(100, Math.round(45 + ((tempK - 1800) / 5000) * 40 + eField * 0.3))
      : Math.min(35, Math.round(eField * 0.22));

  let safetyNote = 'Nominal virtual containment. Safe to inspect 3D atomic & lattice dynamics.';
  if (selectedMaterials.some((m) => m.category === 'actinide')) {
    safetyNote = 'Virtual radiological shielding active (actinide isotopes simulated safely in software).';
  } else if (hasAlkaliAndWater) {
    safetyNote = 'Vigorous exothermic alkali-water reaction simulated inside virtual blast containment.';
  } else if (dominantPhase === 'plasma') {
    safetyNote = 'Magnetic confinement field active for high-energy ionized plasma state.';
  } else if (dominantPhase === 'superconducting') {
    safetyNote = 'Meissner flux exclusion active — zero electrical resistance achieved below Tc.';
  }

  return {
    selectedMaterials,
    materialPhases,
    dominantPhase,
    thermalEnergyEv,
    avgDensityGcm3,
    electronegativityDelta,
    predictedBondType,
    reactivityIndex: reactivityScore,
    plasmaIonizationPct,
    safetyNote,
  };
}
