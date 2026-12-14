/**
 * 100% Offline Local Maps, Vector Projection & Geodesic Routing Engine.
 * Zero external APIs, zero tile servers, zero internet required.
 * Pure TypeScript so it runs identically in Node (`node:test`) and the browser.
 */

export type LocalPlaceCategory = 'capital' | 'city' | 'tech-hub' | 'campus' | 'landmark' | 'custom';
export type LocalMapRegion = 'world' | 'india' | 'karnataka';

export interface LocalMapPlace {
  id: string;
  name: string;
  aliases?: string[];
  region: string;
  country: string;
  lat: number;
  lng: number;
  category: LocalPlaceCategory;
  elevationM?: number;
  populationLabel?: string;
  highlights: string;
}

export interface LocalRouteCalculation {
  origin: LocalMapPlace;
  destination: LocalMapPlace;
  distanceKm: number;
  distanceMiles: number;
  roadEstimateKm: number;
  bearingDeg: number;
  compassDirection: string;
  travelTimes: {
    walk: string;
    cycle: string;
    drive: string;
    train: string;
    flight: string | null;
  };
  midpoint: { lat: number; lng: number };
}

export interface LocalMapVisualSpec {
  title: string;
  region: LocalMapRegion;
  focusPlaceId?: string;
  routeOriginId?: string;
  routeDestinationId?: string;
  customPlaces?: LocalMapPlace[];
}

export interface LocalMapViewport {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export const REGION_VIEWPORTS: Record<LocalMapRegion, LocalMapViewport> = {
  world: { minLat: -58, maxLat: 76, minLng: -165, maxLng: 175 },
  india: { minLat: 6.5, maxLat: 36.5, minLng: 67.0, maxLng: 98.0 },
  karnataka: { minLat: 11.4, maxLat: 18.6, minLng: 73.7, maxLng: 78.8 },
};

/**
 * Simplified high-clarity vector polygons (lat, lng pairs) rendered directly offline in SVG.
 */
export const WORLD_CONTINENT_POLYGONS: Array<{ id: string; label: string; points: Array<[number, number]> }> = [
  {
    id: 'north-america',
    label: 'North America',
    points: [
      [70, -162], [69, -135], [62, -95], [53, -56], [44, -64], [30, -81], [25, -80],
      [28, -97], [19, -96], [15, -88], [9, -79], [16, -98], [23, -106], [32, -117],
      [48, -124], [60, -149], [64, -165],
    ],
  },
  {
    id: 'south-america',
    label: 'South America',
    points: [
      [11, -74], [10, -62], [1, -50], [-6, -35], [-22, -41], [-35, -53], [-54, -68],
      [-48, -75], [-18, -71], [-5, -81], [4, -77],
    ],
  },
  {
    id: 'europe',
    label: 'Europe',
    points: [
      [36, -9], [43, -9], [48, -5], [51, 2], [58, 5], [70, 20], [69, 40], [56, 48],
      [45, 40], [41, 29], [38, 24], [40, 18], [44, 12], [43, 3], [36, -5],
    ],
  },
  {
    id: 'africa',
    label: 'Africa',
    points: [
      [35, -6], [37, 10], [31, 32], [20, 38], [11, 51], [-2, 41], [-15, 40], [-34, 25],
      [-34, 18], [-17, 12], [4, 9], [5, -8], [15, -17], [28, -13],
    ],
  },
  {
    id: 'asia',
    label: 'Asia',
    points: [
      [41, 29], [45, 40], [56, 48], [68, 65], [73, 105], [68, 165], [52, 141], [40, 130],
      [31, 122], [22, 114], [10, 106], [1, 104], [16, 97], [22, 90], [8, 77], [23, 68],
      [25, 56], [13, 45], [30, 35], [37, 27],
    ],
  },
  {
    id: 'australia',
    label: 'Australia',
    points: [
      [-12, 131], [-12, 142], [-25, 153], [-38, 148], [-35, 136], [-34, 115], [-21, 114],
    ],
  },
];

export const INDIA_OUTLINE_POLYGON: Array<[number, number]> = [
  [35.5, 74.5], [34.5, 78.5], [31.5, 79.0], [29.0, 80.5], [27.5, 88.2], [28.2, 96.5],
  [25.5, 95.0], [22.0, 92.8], [22.0, 88.5], [19.5, 85.2], [16.0, 81.2], [13.0, 80.3],
  [8.1, 77.5], [10.0, 76.2], [13.0, 74.8], [15.4, 73.8], [19.0, 72.8], [21.5, 72.5],
  [22.5, 69.0], [24.0, 68.5], [27.0, 70.0], [30.0, 73.8], [32.8, 74.2],
];

export const KARNATAKA_OUTLINE_POLYGON: Array<[number, number]> = [
  [18.4, 77.2], [17.9, 77.6], [16.8, 77.4], [15.8, 77.1], [14.7, 77.0], [13.7, 78.5],
  [12.7, 78.3], [11.8, 77.2], [11.6, 76.2], [12.1, 75.5], [12.8, 74.8], [14.8, 74.1],
  [15.9, 74.2], [16.8, 74.8], [17.6, 76.2],
];

/**
 * Bundled 100% offline gazetteer covering Karnataka, India, STEM campuses, and major global cities.
 */
export const LOCAL_MAP_PLACES: LocalMapPlace[] = [
  // Karnataka Hub Cities & Districts
  {
    id: 'bengaluru',
    name: 'Bengaluru',
    aliases: ['bangalore', 'blr', 'silicon valley of india'],
    region: 'Karnataka',
    country: 'India',
    lat: 12.9716,
    lng: 77.5946,
    category: 'tech-hub',
    elevationM: 920,
    populationLabel: '13.6M',
    highlights: 'Capital of Karnataka, India’s technology & aerospace research hub (ISRO HQ, IISc).',
  },
  {
    id: 'mysuru',
    name: 'Mysuru',
    aliases: ['mysore'],
    region: 'Karnataka',
    country: 'India',
    lat: 12.2958,
    lng: 76.6394,
    category: 'city',
    elevationM: 763,
    populationLabel: '1.3M',
    highlights: 'Heritage city of Karnataka, home to Mysuru Palace, CFTRI, and Infosys Global Education Center.',
  },
  {
    id: 'mangaluru',
    name: 'Mangaluru',
    aliases: ['mangalore'],
    region: 'Karnataka',
    country: 'India',
    lat: 12.9141,
    lng: 74.856,
    category: 'city',
    elevationM: 22,
    populationLabel: '724K',
    highlights: 'Major Arabian Sea port city, coastal education center (NITK Surathkal).',
  },
  {
    id: 'hubballi',
    name: 'Hubballi-Dharwad',
    aliases: ['hubli', 'dharwad', 'hubballi'],
    region: 'Karnataka',
    country: 'India',
    lat: 15.3647,
    lng: 75.124,
    category: 'city',
    elevationM: 671,
    populationLabel: '1.1M',
    highlights: 'North Karnataka commercial & academic twin-city hub (IIT Dharwad).',
  },
  {
    id: 'belagavi',
    name: 'Belagavi',
    aliases: ['belgaum'],
    region: 'Karnataka',
    country: 'India',
    lat: 15.8497,
    lng: 74.4977,
    category: 'city',
    elevationM: 762,
    populationLabel: '610K',
    highlights: 'Northwest Karnataka educational & engineering hub (VTU Headquarters).',
  },
  {
    id: 'shivamogga',
    name: 'Shivamogga',
    aliases: ['shimoga'],
    region: 'Karnataka',
    country: 'India',
    lat: 13.9299,
    lng: 75.5681,
    category: 'city',
    elevationM: 569,
    populationLabel: '380K',
    highlights: 'Gateway to Malnad & the Western Ghats, near Jog Falls.',
  },
  {
    id: 'tumakuru',
    name: 'Tumakuru',
    aliases: ['tumkur'],
    region: 'Karnataka',
    country: 'India',
    lat: 13.3379,
    lng: 77.1173,
    category: 'city',
    elevationM: 822,
    populationLabel: '350K',
    highlights: 'Industrial & education city northwest of Bengaluru along NH-48.',
  },
  {
    id: 'udupi',
    name: 'Udupi',
    aliases: ['manipal'],
    region: 'Karnataka',
    country: 'India',
    lat: 13.3409,
    lng: 74.7421,
    category: 'city',
    elevationM: 27,
    populationLabel: '165K',
    highlights: 'Coastal Karnataka city famous for temple heritage and Manipal university town.',
  },
  {
    id: 'davanagere',
    name: 'Davanagere',
    aliases: ['davangere'],
    region: 'Karnataka',
    country: 'India',
    lat: 14.4644,
    lng: 75.9218,
    category: 'city',
    elevationM: 602,
    populationLabel: '480K',
    highlights: 'Central Karnataka trade & educational city on the Bengaluru–Pune corridor.',
  },
  {
    id: 'kalaburagi',
    name: 'Kalaburagi',
    aliases: ['gulbarga'],
    region: 'Karnataka',
    country: 'India',
    lat: 17.3297,
    lng: 76.8343,
    category: 'city',
    elevationM: 454,
    populationLabel: '620K',
    highlights: 'Historic Kalyana Karnataka regional center and university hub.',
  },
  {
    id: 'mandya',
    name: 'Mandya',
    region: 'Karnataka',
    country: 'India',
    lat: 12.5218,
    lng: 76.8951,
    category: 'city',
    elevationM: 678,
    populationLabel: '150K',
    highlights: 'Agricultural heartland along the Bengaluru–Mysuru Expressway.',
  },
  {
    id: 'hassan',
    name: 'Hassan',
    region: 'Karnataka',
    country: 'India',
    lat: 13.0033,
    lng: 76.1004,
    category: 'city',
    elevationM: 972,
    populationLabel: '175K',
    highlights: 'Home to ISRO Master Control Facility and Hoysala temple architecture nearby.',
  },
  {
    id: 'madikeri',
    name: 'Madikeri (Coorg)',
    aliases: ['coorg', 'kodagu'],
    region: 'Karnataka',
    country: 'India',
    lat: 12.4244,
    lng: 75.7382,
    category: 'landmark',
    elevationM: 1150,
    highlights: 'Western Ghats coffee highlands and source region of the Kaveri river.',
  },
  {
    id: 'iisc-bengaluru',
    name: 'IISc Bengaluru',
    aliases: ['iisc', 'indian institute of science'],
    region: 'Karnataka',
    country: 'India',
    lat: 13.0219,
    lng: 77.5671,
    category: 'campus',
    elevationM: 925,
    highlights: 'India’s premier scientific & engineering research university in Bengaluru.',
  },

  // Major Indian Cities & STEM Landmarks
  {
    id: 'new-delhi',
    name: 'New Delhi',
    aliases: ['delhi', 'ncr'],
    region: 'Delhi',
    country: 'India',
    lat: 28.6139,
    lng: 77.209,
    category: 'capital',
    elevationM: 216,
    populationLabel: '32.9M',
    highlights: 'Capital of India, home to IIT Delhi, Parliament, and national research councils.',
  },
  {
    id: 'mumbai',
    name: 'Mumbai',
    aliases: ['bombay'],
    region: 'Maharashtra',
    country: 'India',
    lat: 19.076,
    lng: 72.8777,
    category: 'city',
    elevationM: 14,
    populationLabel: '21.3M',
    highlights: 'India’s financial capital, home to IIT Bombay, TIFR, and BARC.',
  },
  {
    id: 'chennai',
    name: 'Chennai',
    aliases: ['madras'],
    region: 'Tamil Nadu',
    country: 'India',
    lat: 13.0827,
    lng: 80.2707,
    category: 'city',
    elevationM: 6,
    populationLabel: '11.9M',
    highlights: 'Automotive, SaaS, and deep-tech coastal city (IIT Madras Research Park).',
  },
  {
    id: 'hyderabad',
    name: 'Hyderabad',
    aliases: ['hyd', 'cyberabad'],
    region: 'Telangana',
    country: 'India',
    lat: 17.385,
    lng: 78.4867,
    category: 'tech-hub',
    elevationM: 542,
    populationLabel: '10.8M',
    highlights: 'Major AI, biotech, and semiconductor hub (IIIT Hyderabad, HITEC City).',
  },
  {
    id: 'kolkata',
    name: 'Kolkata',
    aliases: ['calcutta'],
    region: 'West Bengal',
    country: 'India',
    lat: 22.5726,
    lng: 88.3639,
    category: 'city',
    elevationM: 9,
    populationLabel: '15.3M',
    highlights: 'Cultural & scientific capital of Eastern India (ISI Kolkata, Jadavpur University).',
  },
  {
    id: 'pune',
    name: 'Pune',
    region: 'Maharashtra',
    country: 'India',
    lat: 18.5204,
    lng: 73.8567,
    category: 'tech-hub',
    elevationM: 560,
    populationLabel: '7.2M',
    highlights: 'Education, robotics, and astrophysics hub (IUCAA, C-DAC, COEP).',
  },
  {
    id: 'kochi',
    name: 'Kochi',
    aliases: ['cochin'],
    region: 'Kerala',
    country: 'India',
    lat: 9.9312,
    lng: 76.2673,
    category: 'city',
    elevationM: 4,
    populationLabel: '2.4M',
    highlights: 'Maritime gateway of Kerala with startup and marine engineering ecosystems.',
  },
  {
    id: 'thiruvananthapuram',
    name: 'Thiruvananthapuram',
    aliases: ['trivandrum'],
    region: 'Kerala',
    country: 'India',
    lat: 8.5241,
    lng: 76.9366,
    category: 'city',
    elevationM: 10,
    populationLabel: '1.7M',
    highlights: 'Home to Vikram Sarabhai Space Centre (ISRO VSSC) and Technopark.',
  },
  {
    id: 'ahmedabad',
    name: 'Ahmedabad',
    region: 'Gujarat',
    country: 'India',
    lat: 23.0225,
    lng: 72.5714,
    category: 'city',
    elevationM: 53,
    populationLabel: '8.6M',
    highlights: 'Home to ISRO Space Applications Centre (SAC), PRL, and IIM Ahmedabad.',
  },
  {
    id: 'jaipur',
    name: 'Jaipur',
    region: 'Rajasthan',
    country: 'India',
    lat: 26.9124,
    lng: 75.7873,
    category: 'city',
    elevationM: 431,
    populationLabel: '4.2M',
    highlights: 'Pink City of Rajasthan and historic astronomy observatory Jantar Mantar.',
  },
  {
    id: 'goa',
    name: 'Panaji (Goa)',
    aliases: ['goa', 'panaji'],
    region: 'Goa',
    country: 'India',
    lat: 15.4909,
    lng: 73.8278,
    category: 'city',
    elevationM: 7,
    highlights: 'Coastal state on India’s west coast, home to NIO oceanography institute.',
  },
  {
    id: 'varanasi',
    name: 'Varanasi',
    aliases: ['banaras', 'kashi'],
    region: 'Uttar Pradesh',
    country: 'India',
    lat: 25.3176,
    lng: 82.9739,
    category: 'city',
    elevationM: 81,
    populationLabel: '1.7M',
    highlights: 'Ancient river city on the Ganga and home to IIT (BHU) Varanasi.',
  },
  {
    id: 'srinagar',
    name: 'Srinagar',
    region: 'Jammu & Kashmir',
    country: 'India',
    lat: 34.0837,
    lng: 74.7973,
    category: 'city',
    elevationM: 1585,
    highlights: 'Himalayan valley city around Dal Lake and NIT Srinagar.',
  },
  {
    id: 'guwahati',
    name: 'Guwahati',
    region: 'Assam',
    country: 'India',
    lat: 26.1445,
    lng: 91.7362,
    category: 'city',
    elevationM: 55,
    highlights: 'Gateway to Northeast India along the Brahmaputra (IIT Guwahati).',
  },
  {
    id: 'sriharikota',
    name: 'ISRO Sriharikota (SDSC)',
    aliases: ['sriharikota', 'satish dhawan', 'isro launchpad'],
    region: 'Andhra Pradesh',
    country: 'India',
    lat: 13.7199,
    lng: 80.2304,
    category: 'landmark',
    elevationM: 5,
    highlights: 'India’s primary orbital rocket launchport (PSLV, GSLV, LVM3, Chandrayaan).',
  },

  // Global Cities & Innovation Centers
  {
    id: 'san-francisco',
    name: 'San Francisco',
    aliases: ['sf', 'silicon valley', 'bay area'],
    region: 'California',
    country: 'USA',
    lat: 37.7749,
    lng: -122.4194,
    category: 'tech-hub',
    elevationM: 16,
    populationLabel: '4.6M',
    highlights: 'Global AI & startup hub adjacent to Silicon Valley and Stanford.',
  },
  {
    id: 'mountain-view',
    name: 'Mountain View',
    aliases: ['silicon valley'],
    region: 'California',
    country: 'USA',
    lat: 37.3861,
    lng: -122.0839,
    category: 'tech-hub',
    elevationM: 32,
    highlights: 'Heart of Silicon Valley, Computer History Museum, and NASA Ames.',
  },
  {
    id: 'new-york',
    name: 'New York City',
    aliases: ['nyc', 'new york'],
    region: 'New York',
    country: 'USA',
    lat: 40.7128,
    lng: -74.006,
    category: 'city',
    elevationM: 10,
    populationLabel: '19.6M',
    highlights: 'Global finance, research, media, and UN headquarters metropolis.',
  },
  {
    id: 'boston',
    name: 'Boston (MIT & Harvard)',
    aliases: ['boston', 'cambridge', 'mit', 'harvard'],
    region: 'Massachusetts',
    country: 'USA',
    lat: 42.3601,
    lng: -71.0589,
    category: 'campus',
    elevationM: 14,
    highlights: 'Global robotics, biotech, and academic cluster (MIT & Harvard).',
  },
  {
    id: 'london',
    name: 'London',
    aliases: ['uk'],
    region: 'England',
    country: 'United Kingdom',
    lat: 51.5072,
    lng: -0.1276,
    category: 'capital',
    elevationM: 11,
    populationLabel: '9.6M',
    highlights: 'UK capital, Prime Meridian (Greenwich 0° longitude), AI research center.',
  },
  {
    id: 'paris',
    name: 'Paris',
    region: 'Île-de-France',
    country: 'France',
    lat: 48.8566,
    lng: 2.3522,
    category: 'capital',
    elevationM: 35,
    populationLabel: '11.2M',
    highlights: 'European center of mathematics, science, and design.',
  },
  {
    id: 'zurich',
    name: 'Zurich (ETH / CERN Region)',
    aliases: ['zurich', 'switzerland', 'eth'],
    region: 'Zurich',
    country: 'Switzerland',
    lat: 47.3769,
    lng: 8.5417,
    category: 'campus',
    elevationM: 408,
    highlights: 'Home to ETH Zurich (Albert Einstein’s alma mater) and robotics labs.',
  },
  {
    id: 'berlin',
    name: 'Berlin',
    region: 'Berlin',
    country: 'Germany',
    lat: 52.52,
    lng: 13.405,
    category: 'capital',
    elevationM: 34,
    highlights: 'German capital and European deep-tech engineering center.',
  },
  {
    id: 'dubai',
    name: 'Dubai',
    aliases: ['uae'],
    region: 'Dubai',
    country: 'UAE',
    lat: 25.2048,
    lng: 55.2708,
    category: 'city',
    elevationM: 5,
    highlights: 'Global aviation crossroads and Middle East technology hub.',
  },
  {
    id: 'singapore',
    name: 'Singapore',
    region: 'Singapore',
    country: 'Singapore',
    lat: 1.3521,
    lng: 103.8198,
    category: 'capital',
    elevationM: 15,
    populationLabel: '5.9M',
    highlights: 'Equatorial city-state hub for semiconductors, finance, and NUS/NTU.',
  },
  {
    id: 'tokyo',
    name: 'Tokyo',
    aliases: ['japan'],
    region: 'Kanto',
    country: 'Japan',
    lat: 35.6762,
    lng: 139.6503,
    category: 'capital',
    elevationM: 40,
    populationLabel: '37.1M',
    highlights: 'World’s largest metropolitan area, leader in robotics and precision hardware.',
  },
  {
    id: 'seoul',
    name: 'Seoul',
    aliases: ['korea', 'south korea'],
    region: 'Seoul',
    country: 'South Korea',
    lat: 37.5665,
    lng: 126.978,
    category: 'capital',
    elevationM: 38,
    highlights: 'Global semiconductor memory and electronics innovation center.',
  },
  {
    id: 'sydney',
    name: 'Sydney',
    aliases: ['australia'],
    region: 'New South Wales',
    country: 'Australia',
    lat: -33.8688,
    lng: 151.2093,
    category: 'city',
    elevationM: 19,
    highlights: 'Southern Hemisphere harbor city and quantum computing research hub.',
  },
  {
    id: 'toronto',
    name: 'Toronto',
    aliases: ['canada'],
    region: 'Ontario',
    country: 'Canada',
    lat: 43.6532,
    lng: -79.3832,
    category: 'tech-hub',
    elevationM: 76,
    highlights: 'Pioneering deep-learning research hub (University of Toronto / Vector Institute).',
  },
  {
    id: 'cairo',
    name: 'Cairo',
    aliases: ['egypt'],
    region: 'Cairo',
    country: 'Egypt',
    lat: 30.0444,
    lng: 31.2357,
    category: 'capital',
    elevationM: 23,
    highlights: 'Nile River metropolis beside the Great Pyramids of Giza.',
  },
  {
    id: 'nairobi',
    name: 'Nairobi',
    aliases: ['kenya'],
    region: 'Nairobi',
    country: 'Kenya',
    lat: -1.2921,
    lng: 36.8219,
    category: 'capital',
    elevationM: 1795,
    highlights: 'East Africa’s “Silicon Savannah” fintech and innovation capital.',
  },
  {
    id: 'sao-paulo',
    name: 'São Paulo',
    aliases: ['sao paulo', 'brazil'],
    region: 'São Paulo',
    country: 'Brazil',
    lat: -23.5505,
    lng: -46.6333,
    category: 'city',
    elevationM: 760,
    highlights: 'South America’s largest economic and engineering metropolis.',
  },
];

const EARTH_RADIUS_KM = 6371.0088;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function haversineDistanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
  return Math.round(EARTH_RADIUS_KM * c * 10) / 10;
}

const COMPASS_POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

export function computeCompassBearing(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): { bearingDeg: number; compassDirection: string } {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLng = toRad(b.lng - a.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const raw = (toDeg(Math.atan2(y, x)) + 360) % 360;
  const bearingDeg = Math.round(raw);
  const idx = Math.round(bearingDeg / 22.5) % 16;
  return { bearingDeg, compassDirection: COMPASS_POINTS[idx] };
}

function formatDurationHours(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return '< 5 min';
  const totalMins = Math.max(1, Math.round(hours * 60));
  if (totalMins < 60) return `${totalMins} min`;
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  if (h >= 48) {
    const days = Math.floor(h / 24);
    const remH = h % 24;
    return remH > 0 ? `${days}d ${remH}h` : `${days}d`;
  }
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export function estimateOfflineTravelTimes(distanceKm: number): LocalRouteCalculation['travelTimes'] {
  const roadKm = distanceKm * 1.22;
  return {
    walk: formatDurationHours(roadKm / 5),
    cycle: formatDurationHours(roadKm / 18),
    drive: formatDurationHours(roadKm / 58),
    train: formatDurationHours(roadKm / 85),
    flight: distanceKm >= 300 ? formatDurationHours(distanceKm / 820 + 0.75) : null,
  };
}

export function calculateOfflineRoute(
  origin: LocalMapPlace,
  destination: LocalMapPlace
): LocalRouteCalculation {
  const distanceKm = haversineDistanceKm(origin, destination);
  const distanceMiles = Math.round(distanceKm * 0.621371 * 10) / 10;
  const roadEstimateKm = Math.round(distanceKm * 1.22 * 10) / 10;
  const { bearingDeg, compassDirection } = computeCompassBearing(origin, destination);
  return {
    origin,
    destination,
    distanceKm,
    distanceMiles,
    roadEstimateKm,
    bearingDeg,
    compassDirection,
    travelTimes: estimateOfflineTravelTimes(distanceKm),
    midpoint: {
      lat: (origin.lat + destination.lat) / 2,
      lng: (origin.lng + destination.lng) / 2,
    },
  };
}

export function searchLocalPlaces(
  query: string,
  customPins: LocalMapPlace[] = []
): LocalMapPlace[] {
  const all = [...customPins, ...LOCAL_MAP_PLACES];
  const q = query.trim().toLowerCase();
  if (!q) return all;

  const scored: Array<{ place: LocalMapPlace; score: number }> = [];
  for (const place of all) {
    const name = place.name.toLowerCase();
    const aliases = (place.aliases ?? []).map((a) => a.toLowerCase());
    const region = place.region.toLowerCase();
    const country = place.country.toLowerCase();

    let score = 0;
    if (name === q || aliases.includes(q)) score = 100;
    else if (name.startsWith(q) || aliases.some((a) => a.startsWith(q))) score = 80;
    else if (name.includes(q) || aliases.some((a) => a.includes(q))) score = 60;
    else if (region.includes(q) || country.includes(q)) score = 35;
    else if (place.highlights.toLowerCase().includes(q)) score = 20;

    if (score > 0) scored.push({ place, score });
  }

  scored.sort((a, b) => b.score - a.score || a.place.name.localeCompare(b.place.name));
  return scored.map((s) => s.place);
}

export function findPlaceMentionedInText(
  text: string,
  customPins: LocalMapPlace[] = []
): LocalMapPlace[] {
  const lower = text.toLowerCase();
  const all = [...customPins, ...LOCAL_MAP_PLACES];
  const matches: Array<{ place: LocalMapPlace; index: number }> = [];
  const seenIds = new Set<string>();

  for (const place of all) {
    const candidates = [place.name.toLowerCase(), ...(place.aliases ?? []).map((a) => a.toLowerCase())];
    for (const term of candidates) {
      if (term.length < 3) continue;
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`\\b${escaped}\\b`, 'i');
      const m = regex.exec(lower);
      if (m && !seenIds.has(place.id)) {
        seenIds.add(place.id);
        matches.push({ place, index: m.index });
        break;
      }
    }
  }

  matches.sort((a, b) => a.index - b.index);
  return matches.map((m) => m.place);
}

export function inferBestRegionForPlaces(
  places: LocalMapPlace[],
  promptLower: string
): LocalMapRegion {
  if (/\bkarnataka\b/.test(promptLower)) return 'karnataka';
  if (/\bindia\b/.test(promptLower)) return 'india';
  if (/\bworld\b|\bglobal\b/.test(promptLower)) return 'world';
  if (places.length > 0 && places.every((p) => p.region === 'Karnataka')) return 'karnataka';
  if (places.length > 0 && places.every((p) => p.country === 'India')) return 'india';
  return places.length === 0 ? 'india' : 'world';
}

export interface ParsedLocalMapIntent {
  isMapQuery: boolean;
  region: LocalMapRegion;
  mentionedPlaces: LocalMapPlace[];
  route: LocalRouteCalculation | null;
  focusPlace: LocalMapPlace | null;
  visualSpec: LocalMapVisualSpec | null;
}

export function parseMapQueryIntent(
  prompt: string,
  customPins: LocalMapPlace[] = []
): ParsedLocalMapIntent {
  const lower = prompt.trim().toLowerCase();
  const mentionedPlaces = findPlaceMentionedInText(prompt, customPins);

  const hasMapKeywords =
    /\b(map|maps|route|directions|distance|how far|coordinates|latitude|longitude|compass|bearing|navigate|navigation|travel time|location of|where is|locate|offline map|local map|pin)\b/.test(
      lower
    );

  const hasFromToPattern = /\bfrom\s+.+\s+to\s+.+/i.test(lower) || /\bbetween\s+.+\s+and\s+.+/i.test(lower);

  if (!hasMapKeywords && !(hasFromToPattern && mentionedPlaces.length >= 2)) {
    return {
      isMapQuery: false,
      region: 'india',
      mentionedPlaces,
      route: null,
      focusPlace: null,
      visualSpec: null,
    };
  }

  const region = inferBestRegionForPlaces(mentionedPlaces, lower);

  if (mentionedPlaces.length >= 2) {
    const origin = mentionedPlaces[0];
    const destination = mentionedPlaces[1];
    const route = calculateOfflineRoute(origin, destination);
    return {
      isMapQuery: true,
      region,
      mentionedPlaces,
      route,
      focusPlace: destination,
      visualSpec: {
        title: `${origin.name} → ${destination.name} (${route.distanceKm} km)`,
        region,
        routeOriginId: origin.id,
        routeDestinationId: destination.id,
        customPlaces: customPins.length > 0 ? customPins : undefined,
      },
    };
  }

  const focusPlace = mentionedPlaces[0] ?? null;
  return {
    isMapQuery: true,
    region,
    mentionedPlaces,
    route: null,
    focusPlace,
    visualSpec: {
      title: focusPlace
        ? `Offline Local Map — ${focusPlace.name}`
        : `Offline Local Map — ${region.charAt(0).toUpperCase() + region.slice(1)}`,
      region,
      focusPlaceId: focusPlace?.id,
      customPlaces: customPins.length > 0 ? customPins : undefined,
    },
  };
}

export function projectLatLngToSvg(
  lat: number,
  lng: number,
  viewport: LocalMapViewport,
  width: number,
  height: number,
  padding = 24
): { x: number; y: number } {
  const innerW = Math.max(1, width - padding * 2);
  const innerH = Math.max(1, height - padding * 2);
  const lngSpan = Math.max(0.1, viewport.maxLng - viewport.minLng);
  const latSpan = Math.max(0.1, viewport.maxLat - viewport.minLat);

  const x = padding + ((lng - viewport.minLng) / lngSpan) * innerW;
  const y = padding + ((viewport.maxLat - lat) / latSpan) * innerH;
  return {
    x: Math.round(x * 10) / 10,
    y: Math.round(y * 10) / 10,
  };
}

export function buildZoomedViewport(
  base: LocalMapViewport,
  zoom: number,
  centerOverride?: { lat: number; lng: number } | null
): LocalMapViewport {
  const safeZoom = Math.max(1, Math.min(6, zoom));
  const cLat = centerOverride?.lat ?? (base.minLat + base.maxLat) / 2;
  const cLng = centerOverride?.lng ?? (base.minLng + base.maxLng) / 2;
  const halfLat = (base.maxLat - base.minLat) / (2 * safeZoom);
  const halfLng = (base.maxLng - base.minLng) / (2 * safeZoom);

  return {
    minLat: cLat - halfLat,
    maxLat: cLat + halfLat,
    minLng: cLng - halfLng,
    maxLng: cLng + halfLng,
  };
}

export const CUSTOM_LOCAL_PINS_STORAGE_KEY = 'olymgate_local_offline_pins_v1';

export function loadCustomOfflinePins(): LocalMapPlace[] {
  try {
    const raw = localStorage.getItem(CUSTOM_LOCAL_PINS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LocalMapPlace[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p) =>
        p &&
        typeof p.id === 'string' &&
        typeof p.name === 'string' &&
        typeof p.lat === 'number' &&
        typeof p.lng === 'number' &&
        Number.isFinite(p.lat) &&
        Number.isFinite(p.lng)
    );
  } catch {
    return [];
  }
}

export function saveCustomOfflinePins(pins: LocalMapPlace[]): void {
  try {
    localStorage.setItem(CUSTOM_LOCAL_PINS_STORAGE_KEY, JSON.stringify(pins.slice(0, 50)));
  } catch {
    // ignore quota errors
  }
}
