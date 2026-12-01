import championsJson from './champions.json'
import teamsJson from './teams.json'
import playersJson from './players.json'
import patchesJson from './patches.json'
import type { Champion, Player, Team, Patch } from '../types'

export const DDRAGON_VERSION: string = championsJson.version
export const CHAMPIONS = championsJson.champions as unknown as Champion[]
export const CHAMP_BY_ID: Record<string, Champion> = Object.fromEntries(CHAMPIONS.map((c) => [c.id, c]))
export const TEAMS = teamsJson.teams as Team[]
export const TEAM_BY_ID: Record<string, Team> = Object.fromEntries(TEAMS.map((t) => [t.id, t]))
export const PLAYERS = playersJson.players as unknown as Player[]
export const PLAYER_BY_ID: Record<string, Player> = Object.fromEntries(PLAYERS.map((p) => [p.id, p]))
export const PATCHES = patchesJson.patches as unknown as Patch[]
export const SEASON = teamsJson.season
import profilesJson from './profiles.json'
import type { PlayerProfileData } from '../types'
export const PROFILES = profilesJson as unknown as Record<string, PlayerProfileData>

/** Broadcast-style name: official team tag + IGN, e.g. "T1 Faker". */
export const proName = (p: Pick<Player, 'team' | 'ign'>) => `${TEAM_BY_ID[p.team]?.short ?? p.team} ${p.ign}`
