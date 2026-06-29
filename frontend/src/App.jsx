import React, { useState, useEffect, useRef } from 'react';
import { 
  Trophy, 
  Tv, 
  Settings, 
  RotateCcw, 
  Play, 
  MapPin, 
  Calendar, 
  Activity,
  Search,
  ChevronRight,
  Volume2,
  VolumeX,
  Plus,
  Sun,
  Moon
} from 'lucide-react';
import confetti from 'canvas-confetti';

// Configurable constants
const isHttps = window.location.protocol === 'https:';
const WS_URL = `${isHttps ? 'wss' : 'ws'}://${window.location.host}/ws`;
const API_URL = `${isHttps ? 'https' : 'http'}://${window.location.host}/api`;

export default function App() {
  const [matches, setMatches] = useState([]);
  const [activeTab, setActiveTab] = useState('bracket'); // 'bracket' | 'schedule' | 'stats'
  const [selectedRound, setSelectedRound] = useState('R32'); // For mobile/desktop filtering
  const [connected, setConnected] = useState(false);
  const [logs, setLogs] = useState([]);
  const [showAdmin, setShowAdmin] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [toast, setToast] = useState(null);
  const [lightMode, setLightMode] = useState(false);
  const [connections, setConnections] = useState([]);
  const [headerCollapsed, setHeaderCollapsed] = useState(false);

  const ws = useRef(null);
  const bracketRef = useRef(null);

  // Sound effects using standard web audio API
  const playSound = (type) => {
    if (!soundEnabled) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === 'goal') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(330, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.3);
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0.01, ctx.currentTime + 0.5);
        osc.start();
        osc.stop(ctx.currentTime + 0.5);
      } else if (type === 'whistle') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1000, ctx.currentTime);
        osc.frequency.linearRampToValueAtTime(1200, ctx.currentTime + 0.15);
        osc.frequency.linearRampToValueAtTime(1000, ctx.currentTime + 0.3);
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0.01, ctx.currentTime + 0.4);
        osc.start();
        osc.stop(ctx.currentTime + 0.4);
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Fetch initial matches
  useEffect(() => {
    fetch(API_URL + '/matches')
      .then(res => res.json())
      .then(data => {
        setMatches(data || []);
      })
      .catch(err => {
        console.error("Failed fetching matches, using fallback/websocket", err);
      });
  }, []);

  // Set up WebSocket
  useEffect(() => {
    const connectWS = () => {
      const socket = new WebSocket(WS_URL);
      ws.current = socket;

      socket.onopen = () => {
        setConnected(true);
        addLog("Connected to live server");
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          
          if (data.type === 'FULL_UPDATE') {
            setMatches(data.matches);
            addLog("Received full tournament update");
          } else if (data.type === 'MATCH_UPDATE') {
            setMatches(prev => prev.map(m => m.id === data.match.id ? data.match : m));
            addLog(`Update: ${data.match.team1?.name || 'TBD'} vs ${data.match.team2?.name || 'TBD'}`);
            
            if (data.event === 'goal') {
              playSound('goal');
              showGoalToast(data.detail);
            } else if (data.event === 'status_change') {
              playSound('whistle');
            }

            if (data.match.round === 'F' && data.match.status === 'FINISHED') {
              triggerConfetti(data.match.winner);
            }
          }
        } catch (e) {
          console.error("WebSocket message parse error", e);
        }
      };

      socket.onclose = () => {
        setConnected(false);
        addLog("Disconnected. Retrying connection...");
        setTimeout(connectWS, 3000);
      };
    };

    connectWS();
    return () => {
      if (ws.current) ws.current.close();
    };
  }, []);

  // Toggle Light Mode Class on body
  useEffect(() => {
    if (lightMode) {
      document.body.classList.add('light-mode');
    } else {
      document.body.classList.remove('light-mode');
    }
    const timer = setTimeout(updateConnections, 150);
    return () => clearTimeout(timer);
  }, [lightMode]);

  const addLog = (msg) => {
    setLogs(prev => [ `[${new Date().toLocaleTimeString()}] ${msg}`, ...prev.slice(0, 19)]);
  };

  const showGoalToast = (detail) => {
    setToast(detail);
    setTimeout(() => setToast(null), 4000);
  };

  const triggerConfetti = (winnerName) => {
    confetti({
      particleCount: 150,
      spread: 80,
      origin: { y: 0.6 }
    });
  };

  const handleSimulate = (action, matchId, teamIndex) => {
    fetch(`${API_URL}/simulate/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ matchId, teamIndex })
    });
  };

  const handleReset = () => {
    if (window.confirm("Are you sure you want to reset the tournament to starting state?")) {
      fetch(`${API_URL}/simulate/reset`, { method: 'POST' });
    }
  };

  const rounds = {
    R32: { name: 'Round of 32', short: 'R32' },
    R16: { name: 'Round of 16', short: 'R16' },
    QF: { name: 'Quarterfinals', short: 'QF' },
    SF: { name: 'Semifinals', short: 'SF' },
    '3RD': { name: 'Third Place', short: '3RD' },
    F: { name: 'Final', short: 'F' }
  };

  const getMatchesByRound = (roundKey) => {
    return matches.filter(m => m.round === roundKey);
  };

  const getMatchesByIds = (ids) => {
    return ids.map(id => matches.find(m => m.id === id)).filter(Boolean);
  };

  // Line connection update logic
  const updateConnections = () => {
    if (!bracketRef.current) return;
    const containerRect = bracketRef.current.getBoundingClientRect();
    const newConns = [];

    const link = (parentId, childId, isLeft) => {
      const parentEl = document.getElementById(`card-${parentId}`);
      const childEl = document.getElementById(`card-${childId}`);
      if (!parentEl || !childEl) return;

      const pRect = parentEl.getBoundingClientRect();
      const cRect = childEl.getBoundingClientRect();

      // Parent center coordinates
      const pX = isLeft ? (pRect.right - containerRect.left) : (pRect.left - containerRect.left);
      const pY = pRect.top + pRect.height / 2 - containerRect.top;

      // Child center coordinates
      const cX = isLeft ? (cRect.left - containerRect.left) : (cRect.right - containerRect.left);
      const cY = cRect.top + cRect.height / 2 - containerRect.top;

      // Elbow points
      const midX = (pX + cX) / 2;
      const path = `M ${pX} ${pY} L ${midX} ${pY} L ${midX} ${cY} L ${cX} ${cY}`;

      // Check if this connection is active (parent completed and winner matches child team)
      const parentMatch = matches.find(m => m.id === parentId);
      const childMatch = matches.find(m => m.id === childId);
      const isActive = parentMatch?.status === 'FINISHED' && 
                       parentMatch?.winner && 
                       (childMatch?.team1?.name === parentMatch.winner || childMatch?.team2?.name === parentMatch.winner);

      newConns.push({ path, isActive });
    };

    // Left Wing
    link(74, 89, true); link(77, 89, true);
    link(75, 90, true); link(76, 90, true);
    link(83, 93, true); link(84, 93, true);
    link(73, 96, true); link(88, 96, true);

    link(89, 97, true); link(90, 97, true);
    link(93, 98, true); link(96, 98, true);

    link(97, 101, true); link(98, 101, true);
    link(101, 104, true);

    // Right Wing
    link(78, 91, false); link(81, 91, false);
    link(79, 92, false); link(80, 92, false);
    link(82, 94, false); link(85, 94, false);
    link(86, 95, false); link(87, 95, false);

    link(91, 99, false); link(92, 99, false);
    link(94, 100, false); link(95, 100, false);

    link(99, 102, false); link(100, 102, false);
    link(102, 104, false);

    setConnections(newConns);
  };

  useEffect(() => {
    if (activeTab === 'bracket' && matches.length > 0) {
      const timer = setTimeout(updateConnections, 100);
      window.addEventListener('resize', updateConnections);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('resize', updateConnections);
      };
    }
  }, [activeTab, matches, selectedRound]);

  const getTeamStats = () => {
    const stats = {};
    matches.forEach(m => {
      const processTeam = (team, score, opponentScore, opponent, isWinner) => {
        if (!team || !team.name) return;
        if (!stats[team.name]) {
          stats[team.name] = { 
            name: team.name, 
            flag: team.flag, 
            goalsScored: 0, 
            goalsConceded: 0, 
            played: 0, 
            eliminated: false,
            wins: 0 
          };
        }
        if (m.status !== 'SCHEDULED') {
          stats[team.name].played += 1;
          stats[team.name].goalsScored += score;
          stats[team.name].goalsConceded += opponentScore;
          if (m.status === 'FINISHED') {
            if (isWinner) {
              stats[team.name].wins += 1;
            } else {
              stats[team.name].eliminated = true;
            }
          }
        }
      };

      const winnerId = m.winner;
      processTeam(m.team1, m.score1, m.score2, m.team2, winnerId === m.team1?.name);
      processTeam(m.team2, m.score2, m.score1, m.team1, winnerId === m.team2?.name);
    });

    return Object.values(stats)
      .filter(t => t.name.toLowerCase().includes(searchTerm.toLowerCase()))
      .sort((a, b) => b.goalsScored - a.goalsScored || b.wins - a.wins);
  };

  const leftR32Ids = [74, 77, 75, 76, 83, 84, 73, 88];
  const leftR16Ids = [89, 90, 93, 96];
  const leftQFIds = [97, 98];
  const leftSFIds = [101];

  const rightSFIds = [102];
  const rightQFIds = [99, 100];
  const rightR16Ids = [91, 92, 94, 95];
  const rightR32Ids = [78, 81, 79, 80, 82, 85, 86, 87];

  return (
    <div className="min-h-screen bg-soccer-dark text-soccer-muted flex flex-col selection:bg-soccer-accent selection:text-white transition-colors duration-300">
      {/* Toast Alert */}
      {toast && (
        <div className="fixed top-6 right-6 z-50 bg-gradient-to-r from-soccer-accent to-emerald-600 border border-emerald-400 text-white px-6 py-4 rounded-xl shadow-2xl flex items-center space-x-4 animate-bounce">
          <div className="w-3 h-3 bg-red-500 rounded-full animate-ping" />
          <div>
            <div className="text-xs uppercase font-extrabold tracking-widest text-emerald-100">GOAL!!!</div>
            <div className="text-lg font-bold">{toast.scorer}</div>
            <div className="text-sm text-emerald-500 bg-white px-2 py-0.5 rounded font-bold inline-block mt-1">
              {toast.team} {toast.score}
            </div>
          </div>
        </div>
      )}

      {headerCollapsed && (
        <button 
          onClick={() => setHeaderCollapsed(false)}
          className="fixed top-3 right-4 z-50 bg-soccer-card border border-soccer-border px-3 py-1.5 rounded-lg text-xs font-bold text-soccer-gold hover:bg-soccer-dark transition flex items-center gap-1 shadow-xl"
          title="Expand Header"
        >
          <span>Expand Header</span>
          <ChevronRight className="w-3.5 h-3.5 rotate-90" />
        </button>
      )}

      {/* Header */}
      {!headerCollapsed && (
        <header className="bg-soccer-card/85 backdrop-blur-md border-b border-soccer-border sticky top-0 z-40 px-4 py-3 md:py-4 transition-colors duration-300">
          <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="flex items-center space-x-3">
              <div className="bg-gradient-to-tr from-soccer-gold to-yellow-500 p-2 rounded-lg text-gray-900 shadow-lg shadow-soccer-gold/20">
                <Trophy className="w-7 h-7" />
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <h1 className="text-xl md:text-2xl font-black tracking-tight text-soccer-muted m-0 !text-soccer-gold">FIFA WORLD CUP 2026</h1>
                  <span className="bg-soccer-live/10 text-soccer-live text-[10px] font-extrabold px-1.5 py-0.5 rounded-full flex items-center space-x-1 animate-pulse border border-soccer-live/20">
                    <span className="w-1.5 h-1.5 bg-soccer-live rounded-full" />
                    <span>LIVE TRACKER</span>
                  </span>
                </div>
                <p className="text-xs text-soccer-muted font-medium">Knockout Phase Standings & Real-Time Scores</p>
              </div>
            </div>

            <div className="flex items-center flex-wrap gap-2 md:gap-3">
              {/* Status indicator */}
              <div className="flex items-center space-x-1.5 bg-soccer-dark/50 border border-soccer-border px-3 py-1.5 rounded-lg text-xs">
                <span className={`w-2 h-2 rounded-full ${connected ? 'bg-soccer-accent' : 'bg-soccer-live'}`} />
                <span className="text-soccer-muted font-medium">{connected ? 'Live Connected' : 'Connecting...'}</span>
              </div>

              {/* Sound Toggle */}
              <button 
                onClick={() => setSoundEnabled(!soundEnabled)}
                className="p-2.5 rounded-lg bg-soccer-dark border border-soccer-border hover:bg-soccer-card transition text-soccer-muted"
                title="Toggle sound effects"
              >
                {soundEnabled ? <Volume2 className="w-4 h-4 text-soccer-accent" /> : <VolumeX className="w-4 h-4" />}
              </button>

              {/* Theme Toggle */}
              <button 
                onClick={() => setLightMode(!lightMode)}
                className="p-2.5 rounded-lg bg-soccer-dark border border-soccer-border hover:bg-soccer-card transition text-soccer-muted"
                title="Toggle Light/Dark Mode"
              >
                {lightMode ? <Moon className="w-4 h-4 text-indigo-500" /> : <Sun className="w-4 h-4 text-soccer-gold" />}
              </button>

              {/* Refresh Button */}
              <button 
                onClick={() => {
                  addLog("Manual refresh triggered...");
                  fetch(API_URL + '/refresh', { method: 'POST' });
                }}
                className="p-2.5 rounded-lg bg-soccer-dark border border-soccer-border hover:bg-soccer-card transition text-soccer-muted"
                title="Refresh scores from server"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              {/* Admin Toggle */}
              <button 
                onClick={() => setShowAdmin(!showAdmin)}
                className={`flex items-center space-x-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition ${showAdmin ? 'bg-soccer-gold text-gray-900 border-soccer-gold' : 'bg-soccer-dark border-soccer-border hover:bg-soccer-card text-soccer-muted'}`}
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Simulate Hub</span>
              </button>

              {/* Collapse Button */}
              <button 
                onClick={() => setHeaderCollapsed(true)}
                className="p-2.5 rounded-lg bg-soccer-dark border border-soccer-border hover:bg-soccer-card transition text-soccer-muted"
                title="Collapse Header"
              >
                <ChevronRight className="w-4 h-4 -rotate-90" />
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Main Container */}
      <main className="flex-grow max-w-7xl w-full mx-auto p-4 flex flex-col gap-4">
        {/* Navigation Tabs */}
        <div className="flex bg-soccer-card p-1 rounded-xl border border-soccer-border self-center md:self-start transition-colors duration-300">
          <button 
            onClick={() => setActiveTab('bracket')}
            className={`px-5 py-2.5 rounded-lg text-sm font-bold transition-all ${activeTab === 'bracket' ? 'bg-gradient-to-tr from-emerald-600 to-soccer-accent text-white shadow-md' : 'text-soccer-muted hover:text-soccer-accent'}`}
          >
            Bracket View
          </button>
          <button 
            onClick={() => setActiveTab('schedule')}
            className={`px-5 py-2.5 rounded-lg text-sm font-bold transition-all ${activeTab === 'schedule' ? 'bg-gradient-to-tr from-emerald-600 to-soccer-accent text-white shadow-md' : 'text-soccer-muted hover:text-soccer-accent'}`}
          >
            Live & Schedule
          </button>
          <button 
            onClick={() => setActiveTab('stats')}
            className={`px-5 py-2.5 rounded-lg text-sm font-bold transition-all ${activeTab === 'stats' ? 'bg-gradient-to-tr from-emerald-600 to-soccer-accent text-white shadow-md' : 'text-soccer-muted hover:text-soccer-accent'}`}
          >
            Team Standings
          </button>
        </div>

        {/* Live Matches Quick Banner */}
        {!headerCollapsed && matches.some(m => m.status === 'LIVE') && (
          <div className="bg-soccer-live/10 border border-soccer-live/25 rounded-xl p-3 flex items-center justify-between animate-pulse">
            <div className="flex items-center space-x-2.5">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-soccer-live opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-soccer-live"></span>
              </span>
              <span className="text-sm font-bold tracking-wide text-soccer-live">LIVE NOW:</span>
              <span className="text-sm text-soccer-muted">
                {matches.filter(m => m.status === 'LIVE').map(m => `${m.team1?.name || 'TBD'} ${m.score1} - ${m.score2} ${m.team2?.name || 'TBD'}`).join(' | ')}
              </span>
            </div>
            <button 
              onClick={() => setActiveTab('schedule')}
              className="text-xs font-bold text-soccer-live hover:underline flex items-center"
            >
              View Matches <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Tabs Content */}
        <div className="flex-grow">
          {activeTab === 'bracket' && (
            <div className="flex flex-col gap-4 animate-fade-in">
              {/* Round Selector for Mobile / Focus mode */}
              <div className="flex overflow-x-auto gap-2 pb-2 md:justify-center scrollbar-none">
                {Object.entries(rounds).map(([key, rd]) => (
                  <button
                    key={key}
                    onClick={() => setSelectedRound(key)}
                    className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap border transition-all ${selectedRound === key ? 'bg-soccer-card text-soccer-accent border-soccer-accent' : 'bg-soccer-dark text-soccer-muted border-soccer-border hover:bg-soccer-card'}`}
                  >
                    {rd.name}
                  </button>
                ))}
              </div>

              {/* Bracket Tree Display */}
              <div className="bg-soccer-card/40 border border-soccer-border rounded-2xl p-4 overflow-x-auto min-h-[500px] transition-colors duration-300">
                <div id="bracket-container" ref={bracketRef} className="min-w-[1400px] relative py-6 px-4">
                  {/* SVG overlay for lines */}
                  <svg className="absolute inset-0 pointer-events-none w-full h-full z-0">
                    {connections.map((conn, idx) => (
                      <path
                        key={idx}
                        d={conn.path}
                        fill="none"
                        stroke={conn.isActive ? '#10B981' : (lightMode ? '#D1D5DB' : '#374151')}
                        strokeWidth={conn.isActive ? 3 : 1.5}
                        className="bracket-connector"
                      />
                    ))}
                  </svg>

                  {/* Symmetrical columns structure */}
                  <div className="flex justify-between items-center relative z-10 gap-4">
                    {/* LEFT WING */}
                    <BracketRound title="Round of 32" matches={getMatchesByIds(leftR32Ids)} focus={selectedRound === 'R32'} />
                    <BracketRound title="Round of 16" matches={getMatchesByIds(leftR16Ids)} focus={selectedRound === 'R16'} />
                    <BracketRound title="Quarterfinals" matches={getMatchesByIds(leftQFIds)} focus={selectedRound === 'QF'} />
                    <BracketRound title="Semifinals" matches={getMatchesByIds(leftSFIds)} focus={selectedRound === 'SF'} />

                    {/* CENTER: CHAMPIONSHIP */}
                    <div className="flex flex-col gap-12 justify-center items-center w-72">
                      {/* Final */}
                      <div className="w-full flex flex-col items-center">
                        <h3 className="text-xs uppercase font-extrabold tracking-widest text-soccer-gold mb-3 flex items-center gap-1">
                          <Trophy className="w-4 h-4 text-soccer-gold" />
                          <span>Championship Final</span>
                        </h3>
                        {getMatchesByIds([104]).map(m => (
                          <BracketCard key={m.id} match={m} />
                        ))}
                      </div>

                      {/* 3rd Place */}
                      <div className="w-full flex flex-col items-center">
                        <h3 className="text-xs uppercase font-bold tracking-widest text-soccer-muted mb-3">Third Place</h3>
                        {getMatchesByIds([103]).map(m => (
                          <BracketCard key={m.id} match={m} />
                        ))}
                      </div>
                    </div>

                    {/* RIGHT WING */}
                    <BracketRound title="Semifinals" matches={getMatchesByIds(rightSFIds)} focus={selectedRound === 'SF'} />
                    <BracketRound title="Quarterfinals" matches={getMatchesByIds(rightQFIds)} focus={selectedRound === 'QF'} />
                    <BracketRound title="Round of 16" matches={getMatchesByIds(rightR16Ids)} focus={selectedRound === 'R16'} />
                    <BracketRound title="Round of 32" matches={getMatchesByIds(rightR32Ids)} focus={selectedRound === 'R32'} />
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'schedule' && (
            <div className="grid md:grid-cols-3 gap-6 animate-fade-in">
              <div className="md:col-span-2 flex flex-col gap-4">
                {Object.entries(rounds).map(([key, rd]) => {
                  const roundMatches = getMatchesByRound(key);
                  if (roundMatches.length === 0) return null;
                  return (
                    <div key={key} className="bg-soccer-card/50 border border-soccer-border rounded-xl p-4 transition-colors duration-300">
                      <h2 className="text-base font-bold text-soccer-gold border-b border-soccer-border pb-2 mb-3 flex justify-between items-center">
                        <span>{rd.name}</span>
                        <span className="text-xs font-semibold text-soccer-muted bg-soccer-dark px-2 py-0.5 rounded-full border border-soccer-border">
                          {roundMatches.length} matches
                        </span>
                      </h2>
                      <div className="flex flex-col gap-3">
                        {roundMatches.map(m => (
                          <MatchRow key={m.id} match={m} onSimulate={handleSimulate} showControl={showAdmin} />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-col gap-4">
                {/* Live Console Logger */}
                <div className="bg-soccer-card border border-soccer-border rounded-xl p-4 transition-colors duration-300">
                  <h3 className="text-sm font-bold text-soccer-gold mb-3 flex items-center space-x-2">
                    <Activity className="w-4 h-4 text-soccer-accent" />
                    <span>Real-time Ticker Feed</span>
                  </h3>
                  <div className="bg-black/20 border border-soccer-border rounded-lg p-3 font-mono text-xs text-soccer-muted h-64 overflow-y-auto flex flex-col gap-2">
                    {logs.length === 0 ? (
                      <span className="text-soccer-muted">Waiting for live match events...</span>
                    ) : (
                      logs.map((log, idx) => (
                        <div key={idx} className="border-l-2 border-soccer-accent pl-2 py-0.5 bg-black/10">
                          {log}
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Tournament Rules / Status Details */}
                <div className="bg-soccer-card border border-soccer-border rounded-xl p-4 text-sm text-soccer-muted flex flex-col gap-3 transition-colors duration-300">
                  <h3 className="font-bold text-soccer-gold flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-soccer-gold" />
                    <span>Tournament Venues</span>
                  </h3>
                  <p className="text-xs">
                    Matches are spread across USA, Canada, and Mexico. Standings update in real-time as goals are simulated.
                  </p>
                  <div className="border-t border-soccer-border my-1" />
                  <div className="flex justify-between text-xs">
                    <span>Active Teams:</span>
                    <span className="font-bold text-soccer-gold">{matches.filter(m => m.round === 'R32').length * 2 - matches.filter(m => m.status === 'FINISHED').length}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span>Matches Played:</span>
                    <span className="font-bold text-soccer-gold">{matches.filter(m => m.status === 'FINISHED').length} / {matches.length}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'stats' && (
            <div className="bg-soccer-card border border-soccer-border rounded-xl p-6 transition-colors duration-300">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                <div>
                  <h2 className="text-lg font-bold text-soccer-gold mb-1">Teams & Stats</h2>
                  <p className="text-xs text-soccer-muted">Search and check goals scored, goals conceded, and status of teams.</p>
                </div>
                <div className="relative max-w-sm w-full">
                  <Search className="w-4 h-4 text-soccer-muted absolute left-3 top-3" />
                  <input
                    type="text"
                    placeholder="Filter by country..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full bg-soccer-dark border border-soccer-border focus:border-soccer-accent rounded-lg pl-9 pr-4 py-2 text-sm text-soccer-muted placeholder-soccer-muted focus:outline-none transition"
                  />
                </div>
              </div>

              {/* Table list */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-soccer-border text-soccer-muted font-semibold">
                      <th className="py-3 px-4">Team</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-center">Played</th>
                      <th className="py-3 px-4 text-center">Wins</th>
                      <th className="py-3 px-4 text-center">Goals For</th>
                      <th className="py-3 px-4 text-center">Goals Against</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-soccer-border">
                    {getTeamStats().map((team, idx) => (
                      <tr key={idx} className="hover:bg-soccer-card/50 transition duration-150">
                        <td className="py-3.5 px-4 font-bold text-soccer-gold flex items-center space-x-2">
                          <span className="text-lg">{team.flag}</span>
                          <span>{team.name}</span>
                        </td>
                        <td className="py-3.5 px-4">
                          {team.eliminated ? (
                            <span className="text-xs font-semibold bg-red-950/20 text-red-500 border border-red-950 px-2 py-0.5 rounded">
                              Eliminated
                            </span>
                          ) : (
                            <span className="text-xs font-semibold bg-emerald-950/20 text-soccer-accent border border-emerald-950 px-2 py-0.5 rounded animate-pulse">
                              Active
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-center font-medium text-soccer-muted">{team.played}</td>
                        <td className="py-3.5 px-4 text-center font-bold text-soccer-gold">{team.wins}</td>
                        <td className="py-3.5 px-4 text-center text-emerald-500 font-semibold">{team.goalsScored}</td>
                        <td className="py-3.5 px-4 text-center text-red-500 font-semibold">{team.goalsConceded}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Admin Simulator Hub Overlay */}
      {showAdmin && (
        <div className="bg-soccer-card border-t border-soccer-gold/40 p-4 fixed bottom-0 left-0 right-0 z-50 shadow-2xl max-h-72 overflow-y-auto transition-colors duration-300">
          <div className="max-w-7xl mx-auto">
            <div className="flex items-center justify-between border-b border-soccer-border pb-2 mb-3">
              <h3 className="font-extrabold text-sm text-soccer-gold flex items-center space-x-2">
                <Settings className="w-4 h-4 animate-spin" style={{ animationDuration: '6s' }} />
                <span>TOURNAMENT SIMULATOR CONTROL CENTER</span>
              </h3>
              <div className="flex items-center space-x-3">
                <button 
                  onClick={() => fetch(API_URL + '/simulate/trigger-live', { method: 'POST' })}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center space-x-1.5 transition"
                >
                  <Play className="w-3 h-3" />
                  <span>Start Live Match</span>
                </button>
                <button 
                  onClick={handleReset}
                  className="bg-red-600 hover:bg-red-500 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center space-x-1.5 transition"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset All</span>
                </button>
                <button onClick={() => setShowAdmin(false)} className="text-soccer-muted hover:text-soccer-gold text-sm font-bold">Close</button>
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {matches.map(m => (
                <div key={m.id} className="bg-soccer-dark border border-soccer-border rounded-lg p-2 text-xs transition-colors duration-300">
                  <div className="flex justify-between font-bold text-soccer-muted mb-1">
                    <span>{m.round} - Match #{m.id}</span>
                    <span className={`text-[10px] ${m.status === 'LIVE' ? 'text-soccer-live animate-pulse' : m.status === 'FINISHED' ? 'text-soccer-muted' : 'text-soccer-muted'}`}>
                      {m.status}
                    </span>
                  </div>
                  {m.team1 && m.team2 ? (
                    <div className="flex flex-col gap-1.5 mt-1">
                      <div className="flex items-center justify-between">
                        <span className="truncate max-w-[80px] font-medium text-soccer-muted">{m.team1.name} ({m.score1})</span>
                        <div className="flex gap-1">
                          <button onClick={() => handleSimulate('goal', m.id, 0)} className="bg-soccer-card border border-soccer-border hover:bg-soccer-accent hover:text-white p-1 rounded font-bold transition"><Plus className="w-2.5 h-2.5" /></button>
                        </div>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="truncate max-w-[80px] font-medium text-soccer-muted">{m.team2.name} ({m.score2})</span>
                        <div className="flex gap-1">
                          <button onClick={() => handleSimulate('goal', m.id, 1)} className="bg-soccer-card border border-soccer-border hover:bg-soccer-accent hover:text-white p-1 rounded font-bold transition"><Plus className="w-2.5 h-2.5" /></button>
                        </div>
                      </div>
                      {m.status !== 'FINISHED' && (
                        <button 
                          onClick={() => handleSimulate('advance', m.id, 0)}
                          className="bg-soccer-accent hover:bg-emerald-500 text-white font-bold text-[10px] py-1 rounded mt-1 transition"
                        >
                          Finish Match
                        </button>
                      )}
                    </div>
                  ) : (
                    <span className="text-soccer-muted italic text-[10px]">TBD vs TBD</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="bg-soccer-card border-t border-soccer-border py-6 px-4 mt-auto transition-colors duration-300">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-soccer-muted">
          <p>© 2026 World Cup Live Knockout Tracker. Created for up-to-date standings & scores.</p>
          <div className="flex space-x-4">
            <span className="hover:text-soccer-gold cursor-pointer">Terms</span>
            <span className="hover:text-soccer-gold cursor-pointer">Privacy Policy</span>
            <span className="hover:text-soccer-gold cursor-pointer">API Docs</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

// Subcomponents

function BracketRound({ title, matches, focus }) {
  return (
    <div className={`flex flex-col gap-4 w-60 md:w-64 transition-all duration-300 ${focus ? 'opacity-100 scale-100' : 'opacity-40 hover:opacity-85'}`}>
      <h3 className="text-xs uppercase font-extrabold tracking-widest text-center text-soccer-gold border-b border-soccer-border pb-2 mb-2">
        {title}
      </h3>
      <div className="flex flex-col justify-around gap-6 h-[540px]">
        {matches.map(m => (
          <BracketCard key={m.id} match={m} />
        ))}
      </div>
    </div>
  );
}

function BracketCard({ match }) {
  const isLive = match.status === 'LIVE';
  const isFinished = match.status === 'FINISHED';

  return (
    <div id={`card-${match.id}`} className="relative group">
      <div className={`bg-soccer-card border rounded-xl overflow-hidden shadow-lg transition duration-200 hover:-translate-y-0.5 hover:shadow-soccer-accent/5 ${isLive ? 'border-soccer-live' : isFinished ? 'border-soccer-border/80' : 'border-soccer-border'} transition-colors duration-300`}>
        {/* Top Info line */}
        <div className="bg-black/10 px-3 py-1 flex items-center justify-between text-[9px] text-soccer-muted border-b border-soccer-border/30">
          <span className="font-semibold">Match #{match.id}</span>
          <span className="truncate max-w-[120px]">{match.location}</span>
        </div>

        {/* Team Cards */}
        <div className="p-2.5 flex flex-col gap-1.5">
          <TeamRow team={match.team1} score={match.score1} penaltyScore={match.penaltyScore1} winner={match.winner === match.team1?.name} isFinished={isFinished} />
          <TeamRow team={match.team2} score={match.score2} penaltyScore={match.penaltyScore2} winner={match.winner === match.team2?.name} isFinished={isFinished} />
        </div>

        {/* Bottom Match Status */}
        <div className="bg-black/5 px-3 py-1 border-t border-soccer-border/40 flex items-center justify-between text-[10px]">
          {isLive ? (
            <span className="text-soccer-live font-bold animate-pulse flex items-center space-x-1">
              <span className="w-1.5 h-1.5 bg-soccer-live rounded-full animate-ping" />
              <span>LIVE{match.elapsedTime && match.elapsedTime !== "live" ? ` - ${match.elapsedTime}` : ""}</span>
            </span>
          ) : isFinished ? (
            <span className="text-soccer-muted font-medium">FT</span>
          ) : (
            <span className="text-soccer-muted font-medium">{match.matchTime}</span>
          )}
          <span className="text-soccer-muted font-semibold">{match.round}</span>
        </div>
      </div>
    </div>
  );
}

function TeamRow({ team, score, penaltyScore, winner, isFinished }) {
  if (!team) {
    return (
      <div className="flex items-center justify-between py-1 text-soccer-muted italic text-xs">
        <span>To Be Decided</span>
        <span>-</span>
      </div>
    );
  }

  const showPenalties = penaltyScore !== undefined && penaltyScore > 0;

  return (
    <div className={`flex items-center justify-between py-0.5 text-xs ${winner ? 'text-soccer-gold font-extrabold' : isFinished ? 'text-soccer-muted/70 font-normal' : 'text-soccer-muted'}`}>
      <div className="flex items-center space-x-2 truncate">
        <span className="text-sm">{team.flag}</span>
        <span className="truncate">{team.name}</span>
      </div>
      <div className="flex items-center space-x-1.5 font-semibold">
        {showPenalties && (
          <span className="text-[10px] text-soccer-gold font-bold">({penaltyScore})</span>
        )}
        <span className={`${winner ? 'text-soccer-gold font-extrabold' : 'text-soccer-muted/80'}`}>
          {score}
        </span>
      </div>
    </div>
  );
}

function MatchRow({ match }) {
  const isLive = match.status === 'LIVE';
  const isFinished = match.status === 'FINISHED';

  return (
    <div className="bg-soccer-card/30 border border-soccer-border rounded-xl p-3 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:border-soccer-border/80 transition-colors duration-200">
      {/* Time & Venue */}
      <div className="flex items-center space-x-3 text-xs text-soccer-muted">
        <Calendar className="w-4 h-4 text-soccer-muted" />
        <div>
          <div className="font-bold text-soccer-gold">{match.matchTime}</div>
          <div className="text-[10px]">{match.location}</div>
        </div>
      </div>

      {/* Teams & Score */}
      <div className="flex items-center justify-center space-x-4 flex-grow md:max-w-md">
        <div className="w-2/5 text-right flex items-center justify-end space-x-2 font-bold text-sm text-soccer-muted">
          <span>{match.team1?.name || 'TBD'}</span>
          <span className="text-lg">{match.team1?.flag}</span>
        </div>
        <div className="flex items-center justify-center bg-soccer-dark border border-soccer-border rounded-lg px-4 py-1.5 font-mono font-bold text-base min-w-[70px]">
          <span className="text-soccer-gold">{match.score1}</span>
          <span className="text-soccer-border mx-1">:</span>
          <span className="text-soccer-gold">{match.score2}</span>
        </div>
        <div className="w-2/5 text-left flex items-center justify-start space-x-2 font-bold text-sm text-soccer-muted">
          <span className="text-lg">{match.team2?.flag}</span>
          <span>{match.team2?.name || 'TBD'}</span>
        </div>
      </div>

      {/* Live / Status details */}
      <div className="flex items-center justify-end space-x-3 text-xs">
        {isLive ? (
          <span className="bg-soccer-live/15 border border-soccer-live/30 text-soccer-live font-extrabold px-2.5 py-1 rounded-full animate-pulse flex items-center space-x-1">
            <span className="w-1.5 h-1.5 bg-soccer-live rounded-full" />
            <span>LIVE{match.elapsedTime && match.elapsedTime !== "live" ? ` - ${match.elapsedTime}` : ""}</span>
          </span>
        ) : isFinished ? (
          <span className="bg-soccer-dark text-soccer-muted px-2 py-0.5 border border-soccer-border rounded font-medium">FT</span>
        ) : (
          <span className="text-soccer-muted">Scheduled</span>
        )}
      </div>
    </div>
  );
}
