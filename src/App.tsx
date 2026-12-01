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
import { AppShell } from './components/AppShell'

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
  if (screen === 'post' && result) return <AppShell><PostMatch /></AppShell>
  switch (screen) {
    case 'dashboard': return <AppShell><Dashboard /></AppShell>
    case 'standings': case 'schedule': return <AppShell><StandingsScreen /></AppShell>
    case 'roster': return <AppShell><Roster /></AppShell>
    case 'meta': return <AppShell><MetaReport /></AppShell>
    default: return <TeamSelect />
  }
}
