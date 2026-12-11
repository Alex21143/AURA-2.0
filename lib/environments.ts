/**
 * Playlist environments for the lo-fi city. Every environment re-parameterises the SAME scene
 * (sky, light, weather, window glow), so switching playlists is a smooth parameter blend,
 * never a new scene load.
 */
export interface Environment {
  id: string;
  label: string;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  fog: string;
  /** Moon or low sun. */
  moonColor: string;
  moonSize: number;
  /** 0 = clear night, 1 = warm sunset glow on the horizon. */
  sunset: number;
  stars: number;
  cloudTint: string;
  cloudRim: string;
  cloudOpacity: number;
  windowColor: string;
  /** Fraction of windows lit. */
  windowLit: number;
  facade: string;
  road: string;
  lampColor: string;
  ambient: string;
  rain: number;
  /** Road wetness / reflections. */
  wet: number;
  /** Wind heading in radians (0 = blowing toward +x / screen right) and strength 0–1. */
  windAngle: number;
  windStrength: number;
  /** Shooting stars per minute (only visible while stars are out). */
  shootingStars: number;
  /** Chance of distant lightning flashes (0–1). Only meaningful with rain. */
  lightning: number;
  /** Particle systems, each 0–1. */
  petals: number;
  leaves: number;
  dust: number;
  particleColor: string;
  /** Atmospheric haze toward the horizon (0–1). */
  haze: number;
  /** Key light colour (moonlight at night, warm sun at golden hour). */
  sunColor: string;
  /** Linear fog range in world units (the rooftop view needs a far horizon, the street a close one). */
  fogNear: number;
  fogFar: number;
  /** Water colour (canal + ocean). */
  water: string;
}

const base: Environment = {
  id: "default",
  label: "Lavender night",
  skyTop: "#0b0a2e",
  skyMid: "#2a1f6e",
  skyHorizon: "#8b6fd6",
  fog: "#2a2160",
  moonColor: "#dfe3ff",
  moonSize: 1,
  sunset: 0.05,
  stars: 0.9,
  cloudTint: "#3a2f86",
  cloudRim: "#e6e0ff",
  cloudOpacity: 0.85,
  windowColor: "#c9a8ff",
  windowLit: 0.42,
  facade: "#221d5a",
  road: "#2b2766",
  lampColor: "#d9d2ff",
  ambient: "#6b62c9",
  rain: 0,
  wet: 0.45,
  windAngle: 0.15,
  windStrength: 0.25,
  shootingStars: 1.5,
  lightning: 0,
  petals: 0,
  leaves: 0,
  dust: 0.55,
  particleColor: "#d9c8ff",
  haze: 0.3,
  sunColor: "#dfe3ff",
  fogNear: 30,
  fogFar: 200,
  water: "#14123f",
};

export const BASE_ENVIRONMENT = base;

export const ENVIRONMENTS: Record<string, Environment> = {
  default: base,
  "midnight-thoughts": {
    ...base, id: "midnight-thoughts", label: "Rainy midnight street",
    windAngle: -0.35, windStrength: 0.7, shootingStars: 2.5, lightning: 0.65, dust: 0.25, haze: 0.55, particleColor: "#b9c4ff",
    skyTop: "#070822", skyMid: "#1b1a55", skyHorizon: "#5b4fb8", fog: "#1d1b4f",
    cloudTint: "#272463", cloudRim: "#b9b6ff", cloudOpacity: 0.95, stars: 0.25,
    windowColor: "#a9b4ff", windowLit: 0.36, rain: 1, wet: 1, ambient: "#4f57b8",
  },
  "the-nostalgia-room": {
    ...base, id: "the-nostalgia-room", label: "Warm sunset",
    windAngle: 0.25, windStrength: 0.5, leaves: 0.9, dust: 0.45, particleColor: "#ffc98a", haze: 0.45, sunColor: "#ffc690", shootingStars: 0,
    skyTop: "#2b2569", skyMid: "#a9629b", skyHorizon: "#ffb38a", fog: "#7a4d86",
    moonColor: "#ffe2bd", moonSize: 1.25, sunset: 1, stars: 0.1,
    cloudTint: "#8c5a9a", cloudRim: "#ffd7b0", windowColor: "#ffcf9a", windowLit: 0.3,
    facade: "#3a2b66", road: "#4a3570", lampColor: "#ffd9a8", ambient: "#b07aa8", wet: 0.2,
  },
  "heartbreak-season": {
    ...base, id: "heartbreak-season", label: "Rose dusk drizzle",
    windAngle: -0.2, windStrength: 0.45, lightning: 0.2, petals: 0.3, particleColor: "#ffc4e0", haze: 0.45,
    skyTop: "#160d33", skyMid: "#4a2466", skyHorizon: "#d07fb0", fog: "#3d2158",
    cloudTint: "#4a2a6e", cloudRim: "#ffc8e4", windowColor: "#ffb3d6", rain: 0.45, wet: 0.8, ambient: "#8a5aa8",
  },
  "soft-hours": {
    ...base, id: "soft-hours", label: "Pastel rooftop sky",
    windAngle: 0.1, windStrength: 0.15, petals: 1, dust: 0.35, particleColor: "#ffd1e6", haze: 0.35, sunColor: "#fff0d6", shootingStars: 0,
    skyTop: "#3d4a9a", skyMid: "#8fa4e6", skyHorizon: "#f5c9de", fog: "#8e8ccc",
    moonColor: "#ffffff", moonSize: 0.85, sunset: 0.55, stars: 0.05,
    cloudTint: "#b8b5ec", cloudRim: "#ffffff", cloudOpacity: 0.95, windowColor: "#ffe6f2", windowLit: 0.18,
    facade: "#4b4d9a", road: "#5a5aa6", lampColor: "#fff0f6", ambient: "#b9b8ee", wet: 0.1,
  },
  "rnb-therapy": {
    ...base, id: "rnb-therapy", label: "Purple city night",
    windStrength: 0.3, shootingStars: 3, dust: 1, particleColor: "#c58cff", haze: 0.35,
    skyTop: "#0d0628", skyMid: "#3a1670", skyHorizon: "#a45be0", fog: "#2c1260",
    cloudTint: "#3b1d7a", cloudRim: "#e3c4ff", windowColor: "#d59bff", windowLit: 0.55, ambient: "#7a45c9", wet: 0.6,
  },
  "the-script-collection": {
    ...base, id: "the-script-collection", label: "Blue harbour night",
    windAngle: -0.25, windStrength: 0.5, lightning: 0.15, particleColor: "#bcd2ff",
    skyTop: "#060d2a", skyMid: "#16307a", skyHorizon: "#5f8fe0", fog: "#152a66",
    cloudTint: "#1e3480", cloudRim: "#cfe0ff", windowColor: "#a9c8ff", ambient: "#4a6ac9", rain: 0.2, wet: 0.6,
  },
  "lany-after-dark": {
    ...base, id: "lany-after-dark", label: "Pink neon after dark",
    dust: 0.7, particleColor: "#ffb3d6", shootingStars: 2,
    skyTop: "#12062a", skyMid: "#3d1557", skyHorizon: "#e27aa8", fog: "#3a1450",
    cloudTint: "#3f1a5e", cloudRim: "#ffc2dc", windowColor: "#ff9fc9", windowLit: 0.5, ambient: "#9a4f9c", wet: 0.7,
  },
  "mariahs-classics": {
    ...base, id: "mariahs-classics", label: "Golden twilight",
    dust: 0.7, particleColor: "#ffe2a8", shootingStars: 2, sunColor: "#ffe2b0",
    skyTop: "#1a1240", skyMid: "#5b3f8f", skyHorizon: "#f0c27a", fog: "#4a3672",
    moonColor: "#fff1cc", sunset: 0.7, cloudTint: "#5a3f88", cloudRim: "#ffe3a8", windowColor: "#ffd98f", ambient: "#a786c4", wet: 0.3,
  },
  "opm-after-hours": {
    ...base, id: "opm-after-hours", label: "Warm Manila evening",
    windStrength: 0.2, dust: 0.8, particleColor: "#ffcf9e", haze: 0.45, sunColor: "#ffd6b0",
    skyTop: "#151036", skyMid: "#4c2f78", skyHorizon: "#ff9f7a", fog: "#47306c",
    moonColor: "#ffe4c8", sunset: 0.6, cloudTint: "#4f3478", cloudRim: "#ffd0b0", windowColor: "#ffc48a", windowLit: 0.55,
    lampColor: "#ffd2a0", ambient: "#a77fb0", wet: 0.35,
  },
  "main-character-energy": {
    ...base, id: "main-character-energy", label: "Golden-hour pastel",
    windStrength: 0.3, petals: 0.7, particleColor: "#ffe0ec", sunColor: "#fff0cf", shootingStars: 0,
    skyTop: "#33408f", skyMid: "#a68ad8", skyHorizon: "#ffd29a", fog: "#9d86c8",
    moonColor: "#fff4dc", moonSize: 1.3, sunset: 0.9, stars: 0, cloudTint: "#a891d6", cloudRim: "#fff1d6",
    windowColor: "#fff0c8", windowLit: 0.2, facade: "#4a428f", road: "#5b4d99", ambient: "#c3a8e0", wet: 0.1,
  },
  "aura-originals": {
    ...base, id: "aura-originals", label: "Starlit stillness",
    windStrength: 0.1, shootingStars: 5, dust: 0.6, particleColor: "#c6ccff", haze: 0.2,
    skyTop: "#05061c", skyMid: "#141a52", skyHorizon: "#4f5fc4", fog: "#151a4a",
    stars: 1, cloudOpacity: 0.55, windowLit: 0.22, windowColor: "#b6c0ff", ambient: "#4b55a8", wet: 0.5,
  },
  "start-here": {
    ...base, id: "start-here", label: "Starlit stillness",
    windStrength: 0.1, shootingStars: 5, dust: 0.6, particleColor: "#c6ccff", haze: 0.2,
    skyTop: "#05061c", skyMid: "#141a52", skyHorizon: "#4f5fc4", fog: "#151a4a",
    stars: 1, cloudOpacity: 0.55, windowLit: 0.22, windowColor: "#b6c0ff", ambient: "#4b55a8", wet: 0.5,
  },
};

export function environmentFor(id: string | null | undefined): Environment {
  return (id && ENVIRONMENTS[id]) || ENVIRONMENTS.default;
}
