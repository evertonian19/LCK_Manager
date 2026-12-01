import { DraftScreen } from './screens/Draft'
import { Dashboard } from './screens/Dashboard'
import { MatchScreen } from './screens/Match'
import { MetaReport } from './screens/MetaReport'
import { PostMatch } from './screens/PostMatch'
import { Roster } from './screens/Roster'
import { StandingsScreen } from './screens/Standings'
import { TeamSelect } from './screens/TeamSelect'
import { useGame } from './store/gameStore'
import { useEffect } from 'react'
import { audio } from './audio/audio'
import { AudioToggle } from './components/AudioToggle'

export default function App() {
  const { screen, season, live, result } = useGame()
  // Browsers only allow audio after a user gesture: unlock on the first interaction.
  useEffect(() => {
    const unlock = () => audio.unlock()
    window.addEventListener('pointerdown', unlock, { once: false })
    window.addEventListener('keydown', unlock)
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock) }
  }, [])
  // Draft music plays on the team-select and draft screens only.
  useEffect(() => {
    if (screen === 'title' || screen === 'draft') audio.playBgm()
    else audio.stopBgm()
  }, [screen])
  return <><Screens screen={screen} season={season} live={live} result={result} /><AudioToggle /></>
}

function Screens({ screen, season, live, result }: { screen: string; season: unknown; live: unknown; result: unknown }) {
  if (screen !== 'title' && !season) return <TeamSelect />
  if (screen === 'draft' && live) return <DraftScreen />
  if (screen === 'match' && result) return <MatchScreen />
  if (screen === 'post' && result) return <PostMatch />
  switch (screen) {
    case 'dashboard': return <Dashboard />
    case 'standings': case 'schedule': return <StandingsScreen />
    case 'roster': return <Roster />
    case 'meta': return <MetaReport />
    default: return <TeamSelect />
  }
}
