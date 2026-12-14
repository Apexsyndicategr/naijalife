/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface PetSpeciesCatalog {
  id: string;
  name: string;
  species: 'dog' | 'cat' | 'rabbit' | 'parrot' | 'horse';
  priceNGN: number;
  priceCAD: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  trait: string;
  desc: string;
}

export const PET_CATALOG: PetSpeciesCatalog[] = [
  {
    id: 'pet_boerboel',
    name: 'Boerboel Guard Dog',
    species: 'dog',
    priceNGN: 320000,
    priceCAD: 450,
    primaryColor: '#a16207',
    secondaryColor: '#451a03',
    accentColor: '#ef4444',
    trait: 'Loyal Protector',
    desc: 'Muscular tan mastiff built for Ikoyi & Abuja compound security.',
  },
  {
    id: 'pet_gsd',
    name: 'German Shepherd',
    species: 'dog',
    priceNGN: 450000,
    priceCAD: 680,
    primaryColor: '#92400e',
    secondaryColor: '#18181b',
    accentColor: '#10b981',
    trait: 'Sharp Responder',
    desc: 'Black-and-tan working dog with upright ears and athletic posture.',
  },
  {
    id: 'pet_husky',
    name: 'Siberian Husky',
    species: 'dog',
    priceNGN: 520000,
    priceCAD: 750,
    primaryColor: '#64748b',
    secondaryColor: '#f8fafc',
    accentColor: '#38bdf8',
    trait: 'Winter Sprinter',
    desc: 'Wolf-like double-coat companion adapted nicely for Toronto.',
  },
  {
    id: 'pet_siamese',
    name: 'Siamese Cat',
    species: 'cat',
    priceNGN: 165000,
    priceCAD: 280,
    primaryColor: '#e7e5e4',
    secondaryColor: '#44403c',
    accentColor: '#6366f1',
    trait: 'Graceful Companion',
    desc: 'Cream coat feline with chocolate points and sapphire eyes.',
  },
  {
    id: 'pet_rabbit',
    name: 'Lionhead Lop Rabbit',
    species: 'rabbit',
    priceNGN: 75000,
    priceCAD: 140,
    primaryColor: '#f5f5f4',
    secondaryColor: '#fda4af',
    accentColor: '#f43f5e',
    trait: 'Calm Hopper',
    desc: 'Fluffy long-eared bunny ideal for apartment & estate living.',
  },
  {
    id: 'pet_parrot',
    name: 'African Grey Parrot',
    species: 'parrot',
    priceNGN: 240000,
    priceCAD: 520,
    primaryColor: '#71717a',
    secondaryColor: '#dc2626',
    accentColor: '#facc15',
    trait: 'Clever Mimic',
    desc: 'Intelligent silver-grey tropical bird with crimson tail feathers.',
  },
];

export type PetCareActionId = 'feed' | 'play' | 'treat' | 'groom' | 'vet' | 'bed';

export interface PetCareShopItem {
  id: PetCareActionId;
  label: string;
  subtitle: string;
  costNGN: number;
  costCAD: number;
  effects: {
    hunger?: number;
    energy?: number;
    happiness?: number;
    health?: number;
  };
}

export const PET_CARE_SHOP: PetCareShopItem[] = [
  {
    id: 'feed',
    label: 'Premium Feed',
    subtitle: '+30 Hunger · +10 Energy',
    costNGN: 3500,
    costCAD: 8,
    effects: { hunger: 30, energy: 10 },
  },
  {
    id: 'play',
    label: 'Toy & Park Play',
    subtitle: '+28 Joy · -8 Hunger',
    costNGN: 2000,
    costCAD: 5,
    effects: { happiness: 28, hunger: -8, energy: -10 },
  },
  {
    id: 'treat',
    label: 'Gourmet Treats',
    subtitle: '+18 Hunger · +18 Joy',
    costNGN: 4800,
    costCAD: 12,
    effects: { hunger: 18, happiness: 18 },
  },
  {
    id: 'groom',
    label: 'Luxury Grooming',
    subtitle: '+18 Joy · +12 Health',
    costNGN: 8500,
    costCAD: 22,
    effects: { happiness: 18, health: 12 },
  },
  {
    id: 'vet',
    label: 'Vet Wellness',
    subtitle: 'Full Health · +15 Energy',
    costNGN: 15000,
    costCAD: 45,
    effects: { health: 100, energy: 15 },
  },
  {
    id: 'bed',
    label: 'Comfort Bedding',
    subtitle: '+35 Energy · +14 Joy',
    costNGN: 22000,
    costCAD: 55,
    effects: { energy: 35, happiness: 14 },
  },
];
