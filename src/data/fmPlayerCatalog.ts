/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  FMClub,
  FMFormation,
  FMGKStats,
  FMPlayer,
  FMPlayerStats,
  FMPosition,
} from '../types/footballManager';

interface CuratedPlayerSeed {
  clubId: string;
  name: string;
  age: number;
  nationality: string;
  position: FMPosition;
  overall: number;
  potential: number;
  preferredFoot?: 'Right' | 'Left' | 'Both';
}

const cp = (
  clubId: string,
  name: string,
  age: number,
  nationality: string,
  position: FMPosition,
  overall: number,
  potential: number,
  preferredFoot: 'Right' | 'Left' | 'Both' = 'Right'
): CuratedPlayerSeed => ({
  clubId,
  name,
  age,
  nationality,
  position,
  overall,
  potential,
  preferredFoot,
});

// Verifiable long-term & established key players (non-speculative)
export const CURATED_PLAYERS: CuratedPlayerSeed[] = [
  // Arsenal
  cp('arsenal', 'David Raya', 30, 'Spain', 'GK', 87, 88),
  cp('arsenal', 'William Saliba', 25, 'France', 'CB', 89, 92),
  cp('arsenal', 'Gabriel Magalhaes', 28, 'Brazil', 'CB', 87, 88, 'Left'),
  cp('arsenal', 'Jurrien Timber', 25, 'Netherlands', 'RB', 84, 87),
  cp('arsenal', 'Myles Lewis-Skelly', 19, 'England', 'LB', 80, 88, 'Left'),
  cp('arsenal', 'Declan Rice', 27, 'England', 'CDM', 88, 90),
  cp('arsenal', 'Martin Odegaard', 27, 'Norway', 'CAM', 89, 90, 'Left'),
  cp('arsenal', 'Bukayo Saka', 24, 'England', 'RW', 89, 92, 'Left'),
  cp('arsenal', 'Gabriel Martinelli', 25, 'Brazil', 'LW', 84, 87),
  cp('arsenal', 'Kai Havertz', 27, 'Germany', 'CF', 84, 86, 'Left'),
  cp('arsenal', 'Ethan Nwaneri', 19, 'England', 'CAM', 79, 89, 'Left'),

  // Manchester City
  cp('man_city', 'Ederson', 32, 'Brazil', 'GK', 87, 87, 'Left'),
  cp('man_city', 'Ruben Dias', 29, 'Portugal', 'CB', 88, 89),
  cp('man_city', 'Josko Gvardiol', 24, 'Croatia', 'LB', 86, 90, 'Left'),
  cp('man_city', 'John Stones', 32, 'England', 'CB', 84, 84),
  cp('man_city', 'Rodri', 30, 'Spain', 'CDM', 91, 91),
  cp('man_city', 'Phil Foden', 26, 'England', 'CAM', 88, 90, 'Left'),
  cp('man_city', 'Bernardo Silva', 31, 'Portugal', 'CM', 86, 86, 'Left'),
  cp('man_city', 'Savinho', 22, 'Brazil', 'RW', 83, 89, 'Left'),
  cp('man_city', 'Jeremy Doku', 24, 'Belgium', 'LW', 82, 87),
  cp('man_city', 'Erling Haaland', 26, 'Norway', 'ST', 91, 93, 'Left'),

  // Liverpool
  cp('liverpool', 'Alisson Becker', 33, 'Brazil', 'GK', 89, 89),
  cp('liverpool', 'Virgil van Dijk', 35, 'Netherlands', 'CB', 88, 88),
  cp('liverpool', 'Ibrahima Konate', 27, 'France', 'CB', 85, 87),
  cp('liverpool', 'Andy Robertson', 32, 'Scotland', 'LB', 83, 83, 'Left'),
  cp('liverpool', 'Alexis Mac Allister', 27, 'Argentina', 'CM', 87, 88),
  cp('liverpool', 'Ryan Gravenberch', 24, 'Netherlands', 'CDM', 85, 89),
  cp('liverpool', 'Dominik Szoboszlai', 25, 'Hungary', 'CAM', 85, 88),
  cp('liverpool', 'Mohamed Salah', 34, 'Egypt', 'RW', 89, 89, 'Left'),
  cp('liverpool', 'Cody Gakpo', 27, 'Netherlands', 'LW', 84, 86),
  cp('liverpool', 'Luis Diaz', 29, 'Colombia', 'LW', 85, 85),

  // Chelsea
  cp('chelsea', 'Robert Sanchez', 28, 'Spain', 'GK', 80, 82),
  cp('chelsea', 'Levi Colwill', 23, 'England', 'CB', 82, 87, 'Left'),
  cp('chelsea', 'Reece James', 26, 'England', 'RB', 84, 86),
  cp('chelsea', 'Marc Cucurella', 28, 'Spain', 'LB', 83, 84, 'Left'),
  cp('chelsea', 'Moises Caicedo', 24, 'Ecuador', 'CDM', 86, 89),
  cp('chelsea', 'Enzo Fernandez', 25, 'Argentina', 'CM', 84, 87),
  cp('chelsea', 'Cole Palmer', 24, 'England', 'CAM', 88, 91, 'Left'),
  cp('chelsea', 'Pedro Neto', 26, 'Portugal', 'RW', 83, 85, 'Left'),
  cp('chelsea', 'Nicolas Jackson', 25, 'Senegal', 'ST', 82, 85),
  cp('chelsea', 'Estevao Willian', 19, 'Brazil', 'RW', 79, 90, 'Left'),

  // Manchester United
  cp('man_utd', 'Andre Onana', 30, 'Cameroon', 'GK', 82, 83),
  cp('man_utd', 'Lisandro Martinez', 28, 'Argentina', 'CB', 84, 85, 'Left'),
  cp('man_utd', 'Leny Yoro', 20, 'France', 'CB', 81, 89),
  cp('man_utd', 'Diogo Dalot', 27, 'Portugal', 'RB', 82, 84),
  cp('man_utd', 'Kobbie Mainoo', 21, 'England', 'CM', 82, 89),
  cp('man_utd', 'Manuel Ugarte', 25, 'Uruguay', 'CDM', 82, 85),
  cp('man_utd', 'Bruno Fernandes', 31, 'Portugal', 'CAM', 87, 87),
  cp('man_utd', 'Amad Diallo', 24, 'Ivory Coast', 'RW', 82, 87, 'Left'),
  cp('man_utd', 'Rasmus Hojlund', 23, 'Denmark', 'ST', 81, 87, 'Left'),

  // Newcastle & Aston Villa & Spurs
  cp('newcastle', 'Nick Pope', 34, 'England', 'GK', 82, 82),
  cp('newcastle', 'Sven Botman', 26, 'Netherlands', 'CB', 83, 86, 'Left'),
  cp('newcastle', 'Bruno Guimaraes', 28, 'Brazil', 'CM', 86, 87),
  cp('newcastle', 'Sandro Tonali', 26, 'Italy', 'CDM', 85, 87),
  cp('newcastle', 'Anthony Gordon', 25, 'England', 'LW', 84, 87),
  cp('newcastle', 'Alexander Isak', 26, 'Sweden', 'ST', 87, 89),
  cp('aston_villa', 'Emiliano Martinez', 33, 'Argentina', 'GK', 87, 87),
  cp('aston_villa', 'Ezri Konsa', 28, 'England', 'CB', 83, 84),
  cp('aston_villa', 'Youri Tielemans', 29, 'Belgium', 'CM', 83, 84),
  cp('aston_villa', 'Morgan Rogers', 24, 'England', 'CAM', 82, 87),
  cp('aston_villa', 'Ollie Watkins', 30, 'England', 'ST', 84, 84),
  cp('tottenham', 'Guglielmo Vicario', 29, 'Italy', 'GK', 83, 85),
  cp('tottenham', 'Micky van de Ven', 25, 'Netherlands', 'CB', 84, 87, 'Left'),
  cp('tottenham', 'Cristian Romero', 28, 'Argentina', 'CB', 85, 86),
  cp('tottenham', 'Pedro Porro', 26, 'Spain', 'RB', 83, 85),
  cp('tottenham', 'James Maddison', 29, 'England', 'CAM', 84, 84),
  cp('tottenham', 'Dejan Kulusevski', 26, 'Sweden', 'RW', 84, 86, 'Left'),
  cp('tottenham', 'Dominic Solanke', 28, 'England', 'ST', 82, 83),

  // Real Madrid
  cp('real_madrid', 'Thibaut Courtois', 34, 'Belgium', 'GK', 89, 89),
  cp('real_madrid', 'Antonio Rudiger', 33, 'Germany', 'CB', 86, 86),
  cp('real_madrid', 'Eder Militao', 28, 'Brazil', 'CB', 85, 87),
  cp('real_madrid', 'Federico Valverde', 28, 'Uruguay', 'CM', 89, 90),
  cp('real_madrid', 'Aurelien Tchouameni', 26, 'France', 'CDM', 86, 88),
  cp('real_madrid', 'Eduardo Camavinga', 23, 'France', 'CM', 85, 90, 'Left'),
  cp('real_madrid', 'Jude Bellingham', 23, 'England', 'CAM', 91, 94),
  cp('real_madrid', 'Vinicius Junior', 26, 'Brazil', 'LW', 91, 93),
  cp('real_madrid', 'Rodrygo', 25, 'Brazil', 'RW', 86, 89),
  cp('real_madrid', 'Kylian Mbappe', 27, 'France', 'ST', 92, 94),
  cp('real_madrid', 'Arda Guler', 21, 'Turkey', 'CAM', 82, 90, 'Left'),

  // FC Barcelona
  cp('barcelona', 'Marc-Andre ter Stegen', 34, 'Germany', 'GK', 86, 86),
  cp('barcelona', 'Pau Cubarsi', 19, 'Spain', 'CB', 84, 92),
  cp('barcelona', 'Ronald Araujo', 27, 'Uruguay', 'CB', 85, 88),
  cp('barcelona', 'Jules Kounde', 27, 'France', 'RB', 86, 87),
  cp('barcelona', 'Alejandro Balde', 22, 'Spain', 'LB', 83, 89, 'Left'),
  cp('barcelona', 'Pedri', 23, 'Spain', 'CM', 88, 92),
  cp('barcelona', 'Gavi', 22, 'Spain', 'CM', 84, 90),
  cp('barcelona', 'Dani Olmo', 28, 'Spain', 'CAM', 85, 86),
  cp('barcelona', 'Lamine Yamal', 19, 'Spain', 'RW', 88, 95, 'Left'),
  cp('barcelona', 'Raphinha', 29, 'Brazil', 'LW', 87, 87, 'Left'),
  cp('barcelona', 'Robert Lewandowski', 37, 'Poland', 'ST', 86, 86),

  // Atletico Madrid & Athletic Bilbao
  cp('atletico_madrid', 'Jan Oblak', 33, 'Slovenia', 'GK', 88, 88),
  cp('atletico_madrid', 'Robin Le Normand', 29, 'Spain', 'CB', 83, 84),
  cp('atletico_madrid', 'Pablo Barrios', 23, 'Spain', 'CM', 82, 88),
  cp('atletico_madrid', 'Conor Gallagher', 26, 'England', 'CM', 82, 84),
  cp('atletico_madrid', 'Julian Alvarez', 26, 'Argentina', 'ST', 87, 90),
  cp('atletico_madrid', 'Antoine Griezmann', 35, 'France', 'CF', 85, 85, 'Left'),
  cp('athletic_bilbao', 'Unai Simon', 29, 'Spain', 'GK', 84, 85),
  cp('athletic_bilbao', 'Dani Vivian', 27, 'Spain', 'CB', 83, 85),
  cp('athletic_bilbao', 'Oihan Sancet', 26, 'Spain', 'CAM', 83, 86),
  cp('athletic_bilbao', 'Nico Williams', 24, 'Spain', 'LW', 86, 90),
  cp('athletic_bilbao', 'Inaki Williams', 32, 'Ghana', 'RW', 82, 82),

  // Serie A Giants
  cp('inter', 'Yann Sommer', 37, 'Switzerland', 'GK', 84, 84),
  cp('inter', 'Alessandro Bastoni', 27, 'Italy', 'CB', 88, 90, 'Left'),
  cp('inter', 'Nicolo Barella', 29, 'Italy', 'CM', 88, 89),
  cp('inter', 'Hakan Calhanoglu', 32, 'Turkey', 'CDM', 86, 86),
  cp('inter', 'Federico Dimarco', 28, 'Italy', 'LWB', 86, 86, 'Left'),
  cp('inter', 'Marcus Thuram', 29, 'France', 'ST', 85, 86),
  cp('inter', 'Lautaro Martinez', 29, 'Argentina', 'ST', 89, 90),
  cp('napoli', 'Alessandro Buongiorno', 27, 'Italy', 'CB', 84, 87, 'Left'),
  cp('napoli', 'Stanislav Lobotka', 31, 'Slovakia', 'CDM', 84, 84),
  cp('napoli', 'Scott McTominay', 29, 'Scotland', 'CM', 84, 85),
  cp('napoli', 'Romelu Lukaku', 33, 'Belgium', 'ST', 83, 83, 'Left'),
  cp('juventus', 'Gleison Bremer', 29, 'Brazil', 'CB', 86, 87),
  cp('juventus', 'Andrea Cambiaso', 26, 'Italy', 'LB', 83, 86, 'Both'),
  cp('juventus', 'Kenan Yildiz', 21, 'Turkey', 'LW', 82, 90),
  cp('juventus', 'Dusan Vlahovic', 26, 'Serbia', 'ST', 84, 87, 'Left'),
  cp('ac_milan', 'Mike Maignan', 31, 'France', 'GK', 87, 87),
  cp('ac_milan', 'Tijjani Reijnders', 28, 'Netherlands', 'CM', 85, 87),
  cp('ac_milan', 'Christian Pulisic', 27, 'USA', 'RW', 85, 86),
  cp('ac_milan', 'Rafael Leao', 27, 'Portugal', 'LW', 86, 88),
  cp('atalanta', 'Ederson Silva', 27, 'Brazil', 'CDM', 85, 87),
  cp('atalanta', 'Ademola Lookman', 28, 'Nigeria', 'LW', 86, 87),
  cp('atalanta', 'Mateo Retegui', 27, 'Italy', 'ST', 83, 85),

  // Bundesliga Giants
  cp('bayern', 'Manuel Neuer', 40, 'Germany', 'GK', 84, 84),
  cp('bayern', 'Dayot Upamecano', 27, 'France', 'CB', 85, 87),
  cp('bayern', 'Min-Jae Kim', 29, 'South Korea', 'CB', 84, 85),
  cp('bayern', 'Alphonso Davies', 25, 'Canada', 'LB', 85, 88, 'Left'),
  cp('bayern', 'Joshua Kimmich', 31, 'Germany', 'CDM', 88, 88),
  cp('bayern', 'Aleksandar Pavlovic', 22, 'Germany', 'CDM', 82, 88),
  cp('bayern', 'Jamal Musiala', 23, 'Germany', 'CAM', 89, 93),
  cp('bayern', 'Michael Olise', 24, 'France', 'RW', 86, 90, 'Left'),
  cp('bayern', 'Harry Kane', 33, 'England', 'ST', 89, 89),
  cp('leverkusen', 'Jonathan Tah', 30, 'Germany', 'CB', 85, 85),
  cp('leverkusen', 'Alejandro Grimaldo', 30, 'Spain', 'LWB', 86, 86, 'Left'),
  cp('leverkusen', 'Granit Xhaka', 33, 'Switzerland', 'CDM', 85, 85, 'Left'),
  cp('leverkusen', 'Florian Wirtz', 23, 'Germany', 'CAM', 90, 94),
  cp('dortmund', 'Gregor Kobel', 28, 'Switzerland', 'GK', 86, 87),
  cp('dortmund', 'Nico Schlotterbeck', 26, 'Germany', 'CB', 85, 87, 'Left'),
  cp('dortmund', 'Karim Adeyemi', 24, 'Germany', 'LW', 81, 86, 'Left'),
  cp('dortmund', 'Serhou Guirassy', 30, 'Guinea', 'ST', 85, 85),
  cp('rb_leipzig', 'Castello Lukeba', 23, 'France', 'CB', 82, 88, 'Left'),
  cp('rb_leipzig', 'Xavi Simons', 23, 'Netherlands', 'CAM', 85, 90),
  cp('rb_leipzig', 'Benjamin Sesko', 23, 'Slovenia', 'ST', 84, 90),

  // Ligue 1 Giants
  cp('psg', 'Gianluigi Donnarumma', 27, 'Italy', 'GK', 88, 90),
  cp('psg', 'Achraf Hakimi', 27, 'Morocco', 'RB', 87, 88),
  cp('psg', 'Marquinhos', 32, 'Brazil', 'CB', 86, 86),
  cp('psg', 'Nuno Mendes', 24, 'Portugal', 'LB', 85, 89, 'Left'),
  cp('psg', 'Vitinha', 26, 'Portugal', 'CM', 87, 90),
  cp('psg', 'Joao Neves', 21, 'Portugal', 'CDM', 85, 92),
  cp('psg', 'Warren Zaire-Emery', 20, 'France', 'CM', 83, 91),
  cp('psg', 'Ousmane Dembele', 29, 'France', 'RW', 87, 88, 'Both'),
  cp('psg', 'Bradley Barcola', 23, 'France', 'LW', 85, 90),
  cp('psg', 'Khvicha Kvaratskhelia', 25, 'Georgia', 'LW', 87, 90),
  cp('marseille', 'Mason Greenwood', 24, 'England', 'RW', 83, 86, 'Both'),
  cp('marseille', 'Adrien Rabiot', 31, 'France', 'CM', 83, 83, 'Left'),
  cp('monaco', 'Maghnes Akliouche', 24, 'France', 'RW', 81, 87, 'Left'),
  cp('lille', 'Lucas Chevalier', 24, 'France', 'GK', 83, 88),

  // Portugal & Netherlands Top Clubs
  cp('sporting_cp', 'Goncalo Inacio', 25, 'Portugal', 'CB', 83, 87, 'Left'),
  cp('sporting_cp', 'Morten Hjulmand', 27, 'Denmark', 'CDM', 83, 86),
  cp('sporting_cp', 'Geovany Quenda', 19, 'Portugal', 'RW', 79, 89, 'Left'),
  cp('benfica', 'Anatoliy Trubin', 25, 'Ukraine', 'GK', 83, 87),
  cp('benfica', 'Antonio Silva', 22, 'Portugal', 'CB', 82, 88),
  cp('benfica', 'Vangelis Pavlidis', 27, 'Greece', 'ST', 81, 83),
  cp('porto', 'Diogo Costa', 26, 'Portugal', 'GK', 85, 88),
  cp('porto', 'Samu Aghehowa', 22, 'Spain', 'ST', 82, 89),
  cp('psv', 'Joey Veerman', 27, 'Netherlands', 'CM', 82, 83),
  cp('psv', 'Malik Tillman', 24, 'USA', 'CAM', 82, 86),
  cp('ajax', 'Jorrel Hato', 20, 'Netherlands', 'CB', 81, 89, 'Left'),
  cp('ajax', 'Kenneth Taylor', 24, 'Netherlands', 'CM', 79, 83, 'Left'),
  cp('feyenoord', 'David Hancko', 28, 'Slovakia', 'CB', 83, 84, 'Left'),
  cp('feyenoord', 'Quinten Timber', 25, 'Netherlands', 'CM', 81, 84),
];

const FIRST_NAMES_BY_COUNTRY: Record<string, string[]> = {
  England: ['Oliver', 'Harry', 'George', 'Jack', 'Charlie', 'Alfie', 'Jude', 'Liam', 'Mason', 'Ethan', 'Callan', 'Harvey', 'Reece', 'Ben', 'Tyler', 'Finley'],
  Spain: ['Pablo', 'Diego', 'Mateo', 'Hugo', 'Lucas', 'Adrian', 'Alvaro', 'Carlos', 'Sergio', 'Iker', 'Javier', 'Unai', 'Gorka', 'Marc', 'Daniel', 'Raul'],
  Italy: ['Lorenzo', 'Matteo', 'Alessandro', 'Federico', 'Nicolo', 'Marco', 'Andrea', 'Davide', 'Luca', 'Tommaso', 'Riccardo', 'Simone', 'Edoardo', 'Filippo'],
  Germany: ['Lukas', 'Jonas', 'Felix', 'Leon', 'Tim', 'Maximilian', 'Niklas', 'Jan', 'Tobias', 'Florian', 'Moritz', 'Noah', 'Paul', 'Finn', 'Julian'],
  France: ['Lucas', 'Theo', 'Hugo', 'Antoine', 'Enzo', 'Raphael', 'Yanis', 'Kylian', 'Ibrahima', 'Moussa', 'Maxime', 'Clément', 'Sacha', 'Rayan'],
  Portugal: ['Joao', 'Diogo', 'Goncalo', 'Rafael', 'Tiago', 'Pedro', 'Bernardo', 'Andre', 'Tomas', 'Martim', 'Ruben', 'Nuno', 'Francisco', 'Duarte'],
  Netherlands: ['Daan', 'Sem', 'Bram', 'Luuk', 'Tijmen', 'Koen', 'Mees', 'Sven', 'Thijs', 'Jordy', 'Niels', 'Bas', 'Wout', 'Stijn'],
  International: ['Mateus', 'Koji', 'Chinedu', 'Tarek', 'Emir', 'Sander', 'Luka', 'Tomas', 'Kofi', 'Youssef', 'Victor', 'Nikola', 'Stefan', 'Dario'],
};

const LAST_NAMES_BY_COUNTRY: Record<string, string[]> = {
  England: ['Bennett', 'Harrison', 'Fletcher', 'Ward', 'Hughes', 'Carter', 'Mitchell', 'Pearce', 'Barker', 'Dawson', 'Walker', 'Green', 'Taylor', 'Palmer', 'Grant', 'Clarke'],
  Spain: ['Navarro', 'Serrano', 'Molina', 'Castro', 'Vega', 'Ruiz', 'Blanco', 'Morales', 'Dominguez', 'Gil', 'Ortega', 'Ramos', 'Alonso', 'Delgado', 'Herrera'],
  Italy: ['Rossi', 'Conti', 'Ricci', 'Marino', 'Greco', 'Rinaldi', 'Lombardi', 'Moretti', 'Bellini', 'Ferretti', 'Galli', 'Serra', 'Coppola', 'Pellegrini'],
  Germany: ['Weber', 'Hoffmann', 'Becker', 'Schafer', 'Bauer', 'Richter', 'Klein', 'Krueger', 'Vogel', 'Hartmann', 'Lange', 'Lehmann', 'Schmitt', 'Keller'],
  France: ['Laurent', 'Moreau', 'Lefebvre', 'Mercier', 'Fournier', 'Girard', 'Benoit', 'Chevalier', 'Gauthier', 'Perrot', 'Diallo', 'Traore', 'Cisse', 'Bernard'],
  Portugal: ['Ferreira', 'Pereira', 'Oliveira', 'Costa', 'Martins', 'Sousa', 'Carvalho', 'Ribeiro', 'Teixeira', 'Mendes', 'Rocha', 'Cardoso', 'Pinto', 'Nunes'],
  Netherlands: ['De Vries', 'Bakker', 'Jansen', 'Van Dijk', 'Visser', 'Smit', 'Meijer', 'De Boer', 'Mulder', 'Bos', 'Vos', 'Dekker', 'Hendriks', 'Koster'],
  International: ['Silva', 'Bjelica', 'Okafor', 'Benali', 'Kaya', 'Lindqvist', 'Novak', 'Diaz', 'Mansour', 'Sato', 'Kovacs', 'Petrovic'],
};

const SQUAD_TEMPLATE_POSITIONS: FMPosition[] = [
  'GK',
  'GK',
  'CB',
  'CB',
  'CB',
  'CB',
  'LB',
  'LB',
  'RB',
  'RB',
  'CDM',
  'CDM',
  'CM',
  'CM',
  'CM',
  'CAM',
  'LW',
  'RW',
  'ST',
  'ST',
  'CF',
  'LM',
];

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function buildPositionStats(
  pos: FMPosition,
  overall: number,
  seedVal: number
): { stats: FMPlayerStats; gkStats: FMGKStats } {
  const jitter = (offset: number) => ((seedVal >> offset) % 7) - 3;
  const clamp = (n: number) => Math.max(25, Math.min(97, Math.round(n)));

  const isGK = pos === 'GK';
  const isDef = ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(pos);
  const isCDM = pos === 'CDM';
  const isMid = ['CM', 'CAM', 'LM', 'RM'].includes(pos);
  const isWing = ['LW', 'RW', 'LM', 'RM'].includes(pos);
  const isFwd = ['CF', 'ST'].includes(pos);

  const stats: FMPlayerStats = {
    pace: clamp(overall + (isWing || isFwd ? 5 : pos === 'LB' || pos === 'RB' ? 3 : isGK ? -32 : -4) + jitter(1)),
    shooting: clamp(overall + (isFwd ? 4 : isWing || pos === 'CAM' ? 1 : isDef ? -24 : isGK ? -45 : -8) + jitter(3)),
    passing: clamp(overall + (isMid || isCDM ? 4 : isWing ? 0 : isGK ? -16 : -6) + jitter(5)),
    dribbling: clamp(overall + (isWing || pos === 'CAM' ? 5 : isMid ? 2 : isDef ? -14 : isGK ? -42 : -1) + jitter(7)),
    defending: clamp(overall + (isDef ? 4 : isCDM ? 3 : isMid ? -12 : isGK ? -35 : -36) + jitter(9)),
    physicality: clamp(overall + (pos === 'CB' || pos === 'CDM' || pos === 'ST' ? 2 : -4) + jitter(11)),
  };

  const gkStats: FMGKStats = isGK
    ? {
        diving: clamp(overall + 1 + jitter(2)),
        handling: clamp(overall - 1 + jitter(4)),
        kicking: clamp(overall - 4 + jitter(6)),
        reflexes: clamp(overall + 2 + jitter(8)),
        positioning: clamp(overall + jitter(10)),
      }
    : {
        diving: 18,
        handling: 18,
        kicking: 22,
        reflexes: 18,
        positioning: 20,
      };

  return { stats, gkStats };
}

export function calculateMarketValueEur(overall: number, potential: number, age: number): number {
  const base = Math.pow(Math.max(50, overall) - 46, 2.55) * 1400;
  const ageFactor = age <= 21 ? 1.38 : age <= 25 ? 1.24 : age <= 28 ? 1.05 : age <= 31 ? 0.65 : age <= 34 ? 0.35 : 0.16;
  const potBonus = 1 + Math.max(0, potential - overall) * 0.045;
  const raw = Math.round((base * ageFactor * potBonus) / 50_000) * 50_000;
  return Math.max(150_000, Math.min(185_000_000, raw));
}

export function calculateWeeklyWageEur(overall: number, tier: 1 | 2): number {
  const base = Math.pow(Math.max(52, overall) - 48, 2.38) * (tier === 1 ? 30 : 18);
  return Math.max(2_500, Math.round(base / 500) * 500);
}

export function getPositionGroup(pos: FMPosition): 'GK' | 'DEF' | 'MID' | 'ATT' {
  if (pos === 'GK') return 'GK';
  if (['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(pos)) return 'DEF';
  if (['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(pos)) return 'MID';
  return 'ATT';
}

export const FORMATION_SLOTS: Record<FMFormation, { label: string; group: 'GK' | 'DEF' | 'MID' | 'ATT'; x: number; y: number }[]> = {
  '4-3-3': [
    { label: 'GK', group: 'GK', x: 8, y: 50 },
    { label: 'LB', group: 'DEF', x: 25, y: 16 },
    { label: 'CB', group: 'DEF', x: 23, y: 38 },
    { label: 'CB', group: 'DEF', x: 23, y: 62 },
    { label: 'RB', group: 'DEF', x: 25, y: 84 },
    { label: 'CDM', group: 'MID', x: 46, y: 50 },
    { label: 'CM', group: 'MID', x: 54, y: 28 },
    { label: 'CM', group: 'MID', x: 54, y: 72 },
    { label: 'LW', group: 'ATT', x: 77, y: 18 },
    { label: 'ST', group: 'ATT', x: 82, y: 50 },
    { label: 'RW', group: 'ATT', x: 77, y: 82 },
  ],
  '4-2-3-1': [
    { label: 'GK', group: 'GK', x: 8, y: 50 },
    { label: 'LB', group: 'DEF', x: 25, y: 16 },
    { label: 'CB', group: 'DEF', x: 23, y: 38 },
    { label: 'CB', group: 'DEF', x: 23, y: 62 },
    { label: 'RB', group: 'DEF', x: 25, y: 84 },
    { label: 'CDM', group: 'MID', x: 43, y: 36 },
    { label: 'CDM', group: 'MID', x: 43, y: 64 },
    { label: 'LW', group: 'MID', x: 64, y: 18 },
    { label: 'CAM', group: 'MID', x: 65, y: 50 },
    { label: 'RW', group: 'MID', x: 64, y: 82 },
    { label: 'ST', group: 'ATT', x: 84, y: 50 },
  ],
  '4-4-2': [
    { label: 'GK', group: 'GK', x: 8, y: 50 },
    { label: 'LB', group: 'DEF', x: 25, y: 16 },
    { label: 'CB', group: 'DEF', x: 23, y: 38 },
    { label: 'CB', group: 'DEF', x: 23, y: 62 },
    { label: 'RB', group: 'DEF', x: 25, y: 84 },
    { label: 'LM', group: 'MID', x: 52, y: 16 },
    { label: 'CM', group: 'MID', x: 50, y: 38 },
    { label: 'CM', group: 'MID', x: 50, y: 62 },
    { label: 'RM', group: 'MID', x: 52, y: 84 },
    { label: 'ST', group: 'ATT', x: 79, y: 37 },
    { label: 'ST', group: 'ATT', x: 79, y: 63 },
  ],
  '3-5-2': [
    { label: 'GK', group: 'GK', x: 8, y: 50 },
    { label: 'CB', group: 'DEF', x: 24, y: 26 },
    { label: 'CB', group: 'DEF', x: 22, y: 50 },
    { label: 'CB', group: 'DEF', x: 24, y: 74 },
    { label: 'LWB', group: 'MID', x: 48, y: 13 },
    { label: 'CDM', group: 'MID', x: 45, y: 36 },
    { label: 'CAM', group: 'MID', x: 60, y: 50 },
    { label: 'CM', group: 'MID', x: 45, y: 64 },
    { label: 'RWB', group: 'MID', x: 48, y: 87 },
    { label: 'ST', group: 'ATT', x: 80, y: 37 },
    { label: 'ST', group: 'ATT', x: 80, y: 63 },
  ],
  '3-4-3': [
    { label: 'GK', group: 'GK', x: 8, y: 50 },
    { label: 'CB', group: 'DEF', x: 24, y: 26 },
    { label: 'CB', group: 'DEF', x: 22, y: 50 },
    { label: 'CB', group: 'DEF', x: 24, y: 74 },
    { label: 'LWB', group: 'MID', x: 50, y: 15 },
    { label: 'CM', group: 'MID', x: 49, y: 39 },
    { label: 'CM', group: 'MID', x: 49, y: 61 },
    { label: 'RWB', group: 'MID', x: 50, y: 85 },
    { label: 'LW', group: 'ATT', x: 77, y: 20 },
    { label: 'ST', group: 'ATT', x: 82, y: 50 },
    { label: 'RW', group: 'ATT', x: 77, y: 80 },
  ],
  '4-1-4-1': [
    { label: 'GK', group: 'GK', x: 8, y: 50 },
    { label: 'LB', group: 'DEF', x: 25, y: 16 },
    { label: 'CB', group: 'DEF', x: 23, y: 38 },
    { label: 'CB', group: 'DEF', x: 23, y: 62 },
    { label: 'RB', group: 'DEF', x: 25, y: 84 },
    { label: 'CDM', group: 'MID', x: 41, y: 50 },
    { label: 'LM', group: 'MID', x: 60, y: 16 },
    { label: 'CM', group: 'MID', x: 58, y: 38 },
    { label: 'CM', group: 'MID', x: 58, y: 62 },
    { label: 'RM', group: 'MID', x: 60, y: 84 },
    { label: 'ST', group: 'ATT', x: 83, y: 50 },
  ],
  '5-3-2': [
    { label: 'GK', group: 'GK', x: 8, y: 50 },
    { label: 'LWB', group: 'DEF', x: 29, y: 13 },
    { label: 'CB', group: 'DEF', x: 22, y: 32 },
    { label: 'CB', group: 'DEF', x: 20, y: 50 },
    { label: 'CB', group: 'DEF', x: 22, y: 68 },
    { label: 'RWB', group: 'DEF', x: 29, y: 87 },
    { label: 'CM', group: 'MID', x: 49, y: 30 },
    { label: 'CDM', group: 'MID', x: 45, y: 50 },
    { label: 'CM', group: 'MID', x: 49, y: 70 },
    { label: 'ST', group: 'ATT', x: 79, y: 38 },
    { label: 'ST', group: 'ATT', x: 79, y: 62 },
  ],
};

export function autoPickClubLineup(
  club: FMClub,
  clubPlayers: FMPlayer[]
): {
  startingXI: string[];
  bench: string[];
  captainId: string | null;
  viceCaptainId: string | null;
  penaltyTakerId: string | null;
  freeKickTakerId: string | null;
  cornerTakerId: string | null;
} {
  const available = clubPlayers
    .filter((p) => !p.injury)
    .sort((a, b) => b.overall - a.overall);
  const pool = available.length >= 11 ? available : [...clubPlayers].sort((a, b) => b.overall - a.overall);
  const slots = FORMATION_SLOTS[club.tactics.formation];
  const picked = new Set<string>();
  const startingXI: string[] = [];

  for (const slot of slots) {
    const exact = pool.find((p) => !picked.has(p.id) && p.position === slot.label);
    const sameGroup = exact || pool.find((p) => !picked.has(p.id) && getPositionGroup(p.position) === slot.group);
    const anyOutfield =
      sameGroup ||
      pool.find((p) => !picked.has(p.id) && (slot.group === 'GK' ? p.position === 'GK' : p.position !== 'GK')) ||
      pool.find((p) => !picked.has(p.id));
    if (anyOutfield) {
      picked.add(anyOutfield.id);
      startingXI.push(anyOutfield.id);
    }
  }

  const remaining = clubPlayers
    .filter((p) => !picked.has(p.id) && !p.injury)
    .sort((a, b) => b.overall - a.overall);

  const bench: string[] = [];
  const subGK = remaining.find((p) => p.position === 'GK');
  if (subGK) bench.push(subGK.id);
  for (const p of remaining) {
    if (bench.length >= 7) break;
    if (!bench.includes(p.id)) bench.push(p.id);
  }

  const xiPlayers = startingXI.map((id) => clubPlayers.find((p) => p.id === id)).filter(Boolean) as FMPlayer[];
  const leaders = [...xiPlayers].sort((a, b) => b.age * 0.4 + b.overall - (a.age * 0.4 + a.overall));
  const attackers = [...xiPlayers]
    .filter((p) => p.position !== 'GK')
    .sort((a, b) => b.stats.shooting + b.overall - (a.stats.shooting + a.overall));
  const passers = [...xiPlayers]
    .filter((p) => p.position !== 'GK')
    .sort((a, b) => b.stats.passing + b.overall - (a.stats.passing + a.overall));

  return {
    startingXI,
    bench,
    captainId: leaders[0]?.id ?? null,
    viceCaptainId: leaders[1]?.id ?? leaders[0]?.id ?? null,
    penaltyTakerId: attackers[0]?.id ?? null,
    freeKickTakerId: passers[0]?.id ?? null,
    cornerTakerId: passers[1]?.id ?? passers[0]?.id ?? null,
  };
}

export function generateInitialPlayersForClubs(clubs: Record<string, FMClub>): Record<string, FMPlayer> {
  const players: Record<string, FMPlayer> = {};
  const clubPlayersMap: Record<string, FMPlayer[]> = {};

  for (const clubId of Object.keys(clubs)) {
    clubPlayersMap[clubId] = [];
  }

  // 1. Add curated stars
  CURATED_PLAYERS.forEach((seed, idx) => {
    const club = clubs[seed.clubId];
    if (!club) return;
    const h = hashSeed(`${seed.clubId}_${seed.name}_${idx}`);
    const { stats, gkStats } = buildPositionStats(seed.position, seed.overall, h);
    const id = `pl_real_${seed.clubId}_${idx}`;
    const contractYears = 2 + (h % 4);
    const player: FMPlayer = {
      id,
      name: seed.name,
      age: seed.age,
      nationality: seed.nationality,
      position: seed.position,
      preferredFoot: seed.preferredFoot || 'Right',
      overall: seed.overall,
      potential: seed.potential,
      stats,
      gkStats,
      clubId: seed.clubId,
      contractYears,
      contractExpiryYear: 2026 + contractYears,
      marketValueEur: calculateMarketValueEur(seed.overall, seed.potential, seed.age),
      weeklyWageEur: calculateWeeklyWageEur(seed.overall, club.tier),
      fitness: 95 + (h % 6),
      sharpness: 90 + (h % 10),
      morale: 78 + (h % 18),
      form: 'Average',
      injury: null,
      loan: null,
      isTransferListed: false,
      isLoanListed: false,
      isFictionalFallback: false,
      roleStatus: seed.overall >= club.reputation - 3 ? 'Key' : 'First Team',
      seasonStats: {
        apps: 0,
        goals: 0,
        assists: 0,
        cleanSheets: 0,
        yellowCards: 0,
        redCards: 0,
        ratingSum: 0,
        ratedApps: 0,
        motmCount: 0,
      },
      careerStats: {
        apps: 45 + (h % 180),
        goals: seed.position === 'GK' ? 0 : (h % 45),
        assists: seed.position === 'GK' ? 0 : (h % 35),
      },
    };
    players[id] = player;
    clubPlayersMap[seed.clubId].push(player);
  });

  // 2. Supplement each club cleanly to 22 players with realistic club-calibrated depth
  for (const club of Object.values(clubs)) {
    const existing = clubPlayersMap[club.id] || [];
    const neededPositions = [...SQUAD_TEMPLATE_POSITIONS];

    for (const p of existing) {
      const idx = neededPositions.findIndex((pos) => pos === p.position);
      if (idx >= 0) neededPositions.splice(idx, 1);
      else {
        const grp = getPositionGroup(p.position);
        const grpIdx = neededPositions.findIndex((pos) => getPositionGroup(pos) === grp);
        if (grpIdx >= 0) neededPositions.splice(grpIdx, 1);
      }
    }

    const firstNames = FIRST_NAMES_BY_COUNTRY[club.country] || FIRST_NAMES_BY_COUNTRY.International;
    const lastNames = LAST_NAMES_BY_COUNTRY[club.country] || LAST_NAMES_BY_COUNTRY.International;
    const intlFirsts = FIRST_NAMES_BY_COUNTRY.International;
    const intlLasts = LAST_NAMES_BY_COUNTRY.International;

    let synthSeq = 0;
    while (existing.length < 22) {
      const pos = neededPositions.shift() || SQUAD_TEMPLATE_POSITIONS[existing.length % SQUAD_TEMPLATE_POSITIONS.length];
      const sHash = hashSeed(`${club.id}_synth_${synthSeq}_${pos}`);
      const isInternational = sHash % 10 < 3;
      const fPool = isInternational ? intlFirsts : firstNames;
      const lPool = isInternational ? intlLasts : lastNames;
      const firstName = fPool[(sHash + synthSeq * 3) % fPool.length];
      const lastName = lPool[(Math.floor(sHash / 7) + synthSeq * 5) % lPool.length];
      const fullName = `${firstName} ${lastName}`;

      // Keep top-tier ratings realistic relative to club reputation
      const squadRankDrop = Math.min(11, Math.floor(synthSeq * 0.65));
      const baseOvr = Math.max(58, Math.min(84, club.reputation - 4 - squadRankDrop + ((sHash % 5) - 2)));
      const age = 18 + (sHash % 15);
      const pot = age <= 22 ? Math.min(91, baseOvr + 4 + (sHash % 8)) : Math.min(88, baseOvr + (sHash % 3));
      const { stats, gkStats } = buildPositionStats(pos, baseOvr, sHash);
      const contractYears = 1 + (sHash % 4);
      const id = `pl_fb_${club.id}_${synthSeq}`;

      const fbPlayer: FMPlayer = {
        id,
        name: fullName,
        age,
        nationality: isInternational
          ? ['Brazil', 'France', 'Argentina', 'Nigeria', 'Portugal', 'Japan', 'Morocco'][sHash % 7]
          : club.country,
        position: pos,
        preferredFoot: pos === 'LB' || pos === 'LWB' || pos === 'LW' || sHash % 6 === 0 ? 'Left' : 'Right',
        overall: baseOvr,
        potential: pot,
        stats,
        gkStats,
        clubId: club.id,
        contractYears,
        contractExpiryYear: 2026 + contractYears,
        marketValueEur: calculateMarketValueEur(baseOvr, pot, age),
        weeklyWageEur: calculateWeeklyWageEur(baseOvr, club.tier),
        fitness: 93 + (sHash % 7),
        sharpness: 88 + (sHash % 12),
        morale: 74 + (sHash % 18),
        form: 'Average',
        injury: null,
        loan: null,
        isTransferListed: false,
        isLoanListed: age <= 20 && baseOvr < club.reputation - 8,
        isFictionalFallback: true,
        roleStatus: synthSeq < 4 ? 'First Team' : age <= 20 ? 'Prospect' : 'Rotation',
        seasonStats: {
          apps: 0,
          goals: 0,
          assists: 0,
          cleanSheets: 0,
          yellowCards: 0,
          redCards: 0,
          ratingSum: 0,
          ratedApps: 0,
          motmCount: 0,
        },
        careerStats: {
          apps: Math.max(2, (age - 17) * 14 + (sHash % 20)),
          goals: pos === 'GK' ? 0 : Math.max(0, (sHash % 18) - 3),
          assists: pos === 'GK' ? 0 : Math.max(0, (sHash % 14) - 2),
        },
      };

      players[id] = fbPlayer;
      existing.push(fbPlayer);
      synthSeq++;
    }

    // Assign default lineup, bench, captain & set-piece takers + weekly wage total
    const lineup = autoPickClubLineup(club, existing);
    club.startingXI = lineup.startingXI;
    club.bench = lineup.bench;
    club.captainId = lineup.captainId;
    club.viceCaptainId = lineup.viceCaptainId;
    club.penaltyTakerId = lineup.penaltyTakerId;
    club.freeKickTakerId = lineup.freeKickTakerId;
    club.cornerTakerId = lineup.cornerTakerId;
    club.currentWageBillEur = existing.reduce((sum, p) => sum + p.weeklyWageEur, 0);
  }

  return players;
}
