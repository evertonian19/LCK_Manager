import { DraftScreen } from './screens/Draft'
import { Dashboard } from './screens/Dashboard'
import { MatchScreen } from './screens/Match'
import { MetaReport } from './screens/MetaReport'
import { PostMatch } from './screens/PostMatch'
import { Roster } from './screens/Roster'
import { StandingsScreen } from './screens/Standings'
import { TeamSelect } from './screens/TeamSelect'
import { useGame } from './store/gameStore'

export default function App() {
  const { screen, season, live, result } = useGame()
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
