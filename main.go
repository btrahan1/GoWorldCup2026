package main

import (
	"embed"
	"encoding/json"
	"fmt"
	"io/fs"
	"log"
	"math/rand"
	"net/http"
	"os"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

//go:embed frontend/dist/*
var frontendFS embed.FS

// Models
type Team struct {
	Name string `json:"name"`
	Flag string `json:"flag"`
}

type Match struct {
	ID             int    `json:"id"`
	Round          string `json:"round"` // R32, R16, QF, SF, 3RD, F
	Team1          *Team  `json:"team1"`
	Team2          *Team  `json:"team2"`
	Score1         int    `json:"score1"`
	Score2         int    `json:"score2"`
	PenaltyScore1  int    `json:"penaltyScore1,omitempty"`
	PenaltyScore2  int    `json:"penaltyScore2,omitempty"`
	Status         string `json:"status"` // SCHEDULED, LIVE, FINISHED
	MatchTime      string `json:"matchTime"`
	Location       string `json:"location"`
	Winner         string `json:"winner,omitempty"`
	ElapsedTime    string `json:"elapsedTime,omitempty"`
	SourceMatch1ID int    `json:"sourceMatch1Id,omitempty"`
	SourceMatch2ID int    `json:"sourceMatch2Id,omitempty"`
	TargetMatchID  int    `json:"targetMatchId,omitempty"`
	IsTargetTeam1  bool   `json:"isTargetTeam1,omitempty"`
}

// WebSocket Hub
type Client struct {
	conn *websocket.Conn
	send chan []byte
}

type Hub struct {
	clients    map[*Client]bool
	broadcast  chan []byte
	register   chan *Client
	unregister chan *Client
}

func newHub() *Hub {
	return &Hub{
		clients:    make(map[*Client]bool),
		broadcast:  make(chan []byte),
		register:   make(chan *Client),
		unregister: make(chan *Client),
	}
}

func (h *Hub) run() {
	for {
		select {
		case client := <-h.register:
			h.clients[client] = true
		case client := <-h.unregister:
			if _, ok := h.clients[client]; ok {
				delete(h.clients, client)
				close(client.send)
			}
		case message := <-h.broadcast:
			for client := range h.clients {
				select {
				case client.send <- message:
				default:
					close(client.send)
					delete(h.clients, client)
				}
			}
		}
	}
}

var (
	hub        *Hub
	upgrader   = websocket.Upgrader{CheckOrigin: func(r *http.Request) bool { return true }}
	stateMutex sync.RWMutex
	matches    []Match
)

// Initial Data Setup
const startMatchID = 73

var stadiums = []string{
	"MetLife Stadium, NY/NJ",
	"SoFi Stadium, Los Angeles",
	"AT&T Stadium, Dallas",
	"Mercedes-Benz Stadium, Atlanta",
	"Hard Rock Stadium, Miami",
	"BC Place, Vancouver",
	"Estadio Azteca, Mexico City",
	"Gillette Stadium, Boston",
	"Lumen Field, Seattle",
	"Arrowhead Stadium, Kansas City",
}

func initMatches() {
	matches = make([]Match, 32)
	rand.Seed(time.Now().UnixNano())

	// Teams
	belgium := Team{Name: "Belgium", Flag: "🇧🇪"}
	chile := Team{Name: "Chile", Flag: "🇨🇱"}
	germany := Team{Name: "Germany", Flag: "🇩🇪"}
	paraguay := Team{Name: "Paraguay", Flag: "🇵🇾"}
	southAfrica := Team{Name: "South Africa", Flag: "🇿🇦"}
	canada := Team{Name: "Canada", Flag: "🇨🇦"}
	netherlands := Team{Name: "Netherlands", Flag: "🇳🇱"}
	morocco := Team{Name: "Morocco", Flag: "🇲🇦"}
	france := Team{Name: "France", Flag: "🇫🇷"}
	sweden := Team{Name: "Sweden", Flag: "🇸🇪"}
	brazil := Team{Name: "Brazil", Flag: "🇧🇷"}
	japan := Team{Name: "Japan", Flag: "🇯🇵"}
	spain := Team{Name: "Spain", Flag: "🇪🇸"}
	colombia := Team{Name: "Colombia", Flag: "🇨🇴"}
	italy := Team{Name: "Italy", Flag: "🇮🇹"}
	australia := Team{Name: "Australia", Flag: "🇦🇺"}
	ivoryCoast := Team{Name: "Ivory Coast", Flag: "🇨🇮"}
	norway := Team{Name: "Norway", Flag: "🇳🇴"}
	mexico := Team{Name: "Mexico", Flag: "🇲🇽"}
	ecuador := Team{Name: "Ecuador", Flag: "🇪🇨"}
	portugal := Team{Name: "Portugal", Flag: "🇵🇹"}
	croatia := Team{Name: "Croatia", Flag: "🇭🇷"}
	switzerland := Team{Name: "Switzerland", Flag: "🇨🇭"}
	southKorea := Team{Name: "South Korea", Flag: "🇰🇷"}
	england := Team{Name: "England", Flag: "🏴󠁧󠁢󠁥󠁮󠁧󠁿"}
	congoDR := Team{Name: "Congo DR", Flag: "🇨🇩"}
	uruguay := Team{Name: "Uruguay", Flag: "🇺🇾"}
	turkey := Team{Name: "Turkey", Flag: "🇹🇷"}
	argentina := Team{Name: "Argentina", Flag: "🇦🇷"}
	capeVerde := Team{Name: "Cape Verde", Flag: "🇨🇻"}
	usa := Team{Name: "USA", Flag: "🇺🇸"}
	nigeria := Team{Name: "Nigeria", Flag: "🇳🇬"}

	// R32 (Matches 73-88, Indices 0-15)
	matches[0] = Match{ID: 73, Round: "R32", Team1: &belgium, Team2: &chile, Status: "SCHEDULED", MatchTime: "Jun 28 - 2:00 PM", Location: "AT&T Stadium, Dallas", TargetMatchID: 96, IsTargetTeam1: true}
	matches[1] = Match{ID: 74, Round: "R32", Team1: &germany, Team2: &paraguay, Score1: 0, Score2: 0, Status: "LIVE", ElapsedTime: "36'", MatchTime: "Jun 29 - 4:00 PM", Location: "Estadio Azteca, Mexico City", TargetMatchID: 89, IsTargetTeam1: true}
	matches[2] = Match{ID: 75, Round: "R32", Team1: &southAfrica, Team2: &canada, Score1: 0, Score2: 1, Winner: "Canada", Status: "FINISHED", ElapsedTime: "FT", MatchTime: "Jun 28 - FT", Location: "BC Place, Vancouver", TargetMatchID: 90, IsTargetTeam1: true}
	matches[3] = Match{ID: 76, Round: "R32", Team1: &netherlands, Team2: &morocco, Status: "SCHEDULED", MatchTime: "Jun 29 - 8:00 PM", Location: "Hard Rock Stadium, Miami", TargetMatchID: 90, IsTargetTeam1: false}
	matches[4] = Match{ID: 77, Round: "R32", Team1: &france, Team2: &sweden, Status: "SCHEDULED", MatchTime: "Jun 30 - 4:00 PM", Location: "Gillette Stadium, Boston", TargetMatchID: 89, IsTargetTeam1: false}
	matches[5] = Match{ID: 78, Round: "R32", Team1: &brazil, Team2: &japan, Score1: 2, Score2: 1, Winner: "Brazil", Status: "FINISHED", ElapsedTime: "FT", MatchTime: "Jun 29 - FT", Location: "SoFi Stadium, Los Angeles", TargetMatchID: 91, IsTargetTeam1: true}
	matches[6] = Match{ID: 79, Round: "R32", Team1: &spain, Team2: &colombia, Status: "SCHEDULED", MatchTime: "Jul 1 - 3:00 PM", Location: "MetLife Stadium, NY/NJ", TargetMatchID: 92, IsTargetTeam1: true}
	matches[7] = Match{ID: 80, Round: "R32", Team1: &italy, Team2: &australia, Status: "SCHEDULED", MatchTime: "Jul 1 - 7:00 PM", Location: "Lumen Field, Seattle", TargetMatchID: 92, IsTargetTeam1: false}
	matches[8] = Match{ID: 81, Round: "R32", Team1: &ivoryCoast, Team2: &norway, Status: "SCHEDULED", MatchTime: "Jun 30 - 12:00 PM", Location: "Arrowhead Stadium, Kansas City", TargetMatchID: 91, IsTargetTeam1: false}
	matches[9] = Match{ID: 82, Round: "R32", Team1: &mexico, Team2: &ecuador, Status: "SCHEDULED", MatchTime: "Jun 30 - 8:00 PM", Location: "Estadio Azteca, Mexico City", TargetMatchID: 93, IsTargetTeam1: true}
	matches[10] = Match{ID: 83, Round: "R32", Team1: &portugal, Team2: &croatia, Status: "SCHEDULED", MatchTime: "Jul 2 - 6:00 PM", Location: "Mercedes-Benz Stadium, Atlanta", TargetMatchID: 93, IsTargetTeam1: false}
	matches[11] = Match{ID: 84, Round: "R32", Team1: &switzerland, Team2: &southKorea, Status: "SCHEDULED", MatchTime: "Jul 2 - 3:00 PM", Location: "BC Place, Vancouver", TargetMatchID: 94, IsTargetTeam1: true}
	matches[12] = Match{ID: 85, Round: "R32", Team1: &england, Team2: &congoDR, Status: "SCHEDULED", MatchTime: "Jul 1 - 11:00 AM", Location: "MetLife Stadium, NY/NJ", TargetMatchID: 94, IsTargetTeam1: false}
	matches[13] = Match{ID: 86, Round: "R32", Team1: &uruguay, Team2: &turkey, Status: "SCHEDULED", MatchTime: "Jul 3 - 2:00 PM", Location: "Gillette Stadium, Boston", TargetMatchID: 95, IsTargetTeam1: true}
	matches[14] = Match{ID: 87, Round: "R32", Team1: &argentina, Team2: &capeVerde, Status: "SCHEDULED", MatchTime: "Jul 3 - 5:00 PM", Location: "SoFi Stadium, Los Angeles", TargetMatchID: 95, IsTargetTeam1: false}
	matches[15] = Match{ID: 88, Round: "R32", Team1: &usa, Team2: &nigeria, Status: "SCHEDULED", MatchTime: "Jul 3 - 8:00 PM", Location: "Hard Rock Stadium, Miami", TargetMatchID: 96, IsTargetTeam1: false}

	// R16 (Matches 89-96, Indices 16-23)
	for i := 0; i < 8; i++ {
		matchID := 89 + i
		targetQF := 97 + i/2
		isT1 := i%2 == 0
		matches[16+i] = Match{
			ID:            matchID,
			Round:         "R16",
			Status:        "SCHEDULED",
			MatchTime:     fmt.Sprintf("Jul %d - 4:00 PM", 4+i/2),
			Location:      stadiums[(16+i)%len(stadiums)],
			TargetMatchID: targetQF,
			IsTargetTeam1: isT1,
		}
	}
	matches[16].SourceMatch1ID = 74
	matches[16].SourceMatch2ID = 77
	
	matches[17].SourceMatch1ID = 75
	matches[17].SourceMatch2ID = 76
	matches[17].Team1 = &canada

	matches[18].SourceMatch1ID = 78
	matches[18].SourceMatch2ID = 81
	matches[18].Team1 = &brazil

	matches[19].SourceMatch1ID = 79
	matches[19].SourceMatch2ID = 80

	matches[20].SourceMatch1ID = 82
	matches[20].SourceMatch2ID = 83

	matches[21].SourceMatch1ID = 84
	matches[21].SourceMatch2ID = 85

	matches[22].SourceMatch1ID = 86
	matches[22].SourceMatch2ID = 87

	matches[23].SourceMatch1ID = 73
	matches[23].SourceMatch2ID = 88

	// QF (Matches 97-100, Indices 24-27)
	for i := 0; i < 4; i++ {
		matchID := 97 + i
		targetSF := 101 + i/2
		isT1 := i%2 == 0
		matches[24+i] = Match{
			ID:            matchID,
			Round:         "QF",
			Status:        "SCHEDULED",
			MatchTime:     fmt.Sprintf("Jul %d - 3:00 PM", 9+i/2),
			Location:      stadiums[(24+i)%len(stadiums)],
			TargetMatchID: targetSF,
			IsTargetTeam1: isT1,
		}
	}
	matches[24].SourceMatch1ID = 89
	matches[24].SourceMatch2ID = 90
	matches[25].SourceMatch1ID = 93
	matches[25].SourceMatch2ID = 94
	matches[26].SourceMatch1ID = 91
	matches[26].SourceMatch2ID = 92
	matches[27].SourceMatch1ID = 95
	matches[27].SourceMatch2ID = 96

	// SF (Matches 101-102, Indices 28-29)
	matches[28] = Match{
		ID:             101,
		Round:          "SF",
		Status:         "SCHEDULED",
		MatchTime:      "Jul 14 - 2:00 PM",
		Location:       "SoFi Stadium, Los Angeles",
		SourceMatch1ID: 97,
		SourceMatch2ID: 98,
		TargetMatchID:  104,
		IsTargetTeam1:  true,
	}
	matches[29] = Match{
		ID:             102,
		Round:          "SF",
		Status:         "SCHEDULED",
		MatchTime:      "Jul 15 - 2:00 PM",
		Location:       "Mercedes-Benz Stadium, Atlanta",
		SourceMatch1ID: 99,
		SourceMatch2ID: 100,
		TargetMatchID:  104,
		IsTargetTeam1:  false,
	}

	// 3RD Place (Match 103, Index 30)
	matches[30] = Match{
		ID:             103,
		Round:          "3RD",
		Status:         "SCHEDULED",
		MatchTime:      "Jul 18 - 3:00 PM",
		Location:       "Hard Rock Stadium, Miami",
		SourceMatch1ID: -101,
		SourceMatch2ID: -102,
	}

	// Final (Match 104, Index 31)
	matches[31] = Match{
		ID:             104,
		Round:          "F",
		Status:         "SCHEDULED",
		MatchTime:      "Jul 19 - 2:00 PM",
		Location:       "MetLife Stadium, NY/NJ",
		SourceMatch1ID: 101,
		SourceMatch2ID: 102,
	}
}

// Broadcasting Updates
func broadcastUpdate(updateType string, match *Match, event string, detail interface{}) {
	payload := map[string]interface{}{
		"type":  updateType,
		"event": event,
	}
	if match != nil {
		payload["match"] = match
	}
	if detail != nil {
		payload["detail"] = detail
	}

	data, err := json.Marshal(payload)
	if err == nil {
		hub.broadcast <- data
	}
}

func broadcastFull() {
	payload := map[string]interface{}{
		"type":    "FULL_UPDATE",
		"matches": matches,
	}
	data, err := json.Marshal(payload)
	if err == nil {
		hub.broadcast <- data
	}
}

// Simulation Scorers helper
var scorers = []string{
	"Lionel Messi", "Kylian Mbappé", "Luka Modrić", "Harry Kane", "Neymar Jr",
	"Christian Pulisic", "Santiago Giménez", "Alphonso Davies", "Álvaro Morata",
	"Robert Lewandowski", "Bukayo Saka", "Cristiano Ronaldo", "Vinicius Jr",
	"Erling Haaland", "Jamal Musiala", "Florian Wirtz", "Jude Bellingham",
	"Antoine Griezmann", "Luis Díaz", "Heung-min Son",
}

// Match logic: Advance winners
func advanceTeams(finishedMatch Match) {
	winner := finishedMatch.Winner
	var winningTeam *Team
	var losingTeam *Team

	if finishedMatch.Team1 != nil && finishedMatch.Team1.Name == winner {
		winningTeam = finishedMatch.Team1
		losingTeam = finishedMatch.Team2
	} else if finishedMatch.Team2 != nil && finishedMatch.Team2.Name == winner {
		winningTeam = finishedMatch.Team2
		losingTeam = finishedMatch.Team1
	}

	if winningTeam == nil {
		return
	}

	// Advance winner to target match
	if finishedMatch.TargetMatchID > 0 {
		targetIdx := finishedMatch.TargetMatchID - startMatchID
		if finishedMatch.IsTargetTeam1 {
			matches[targetIdx].Team1 = winningTeam
		} else {
			matches[targetIdx].Team2 = winningTeam
		}
		broadcastUpdate("MATCH_UPDATE", &matches[targetIdx], "team_assigned", nil)
	}

	// Semifinal losers go to 3rd place play-off (Match 103)
	if finishedMatch.Round == "SF" {
		thirdPlaceIdx := 103 - startMatchID
		if finishedMatch.ID == 101 {
			matches[thirdPlaceIdx].Team1 = losingTeam
		} else {
			matches[thirdPlaceIdx].Team2 = losingTeam
		}
		broadcastUpdate("MATCH_UPDATE", &matches[thirdPlaceIdx], "team_assigned", nil)
	}
}

var flags = map[string]string{
	"Argentina": "🇦🇷", "France": "🇫🇷", "Croatia": "🇭🇷", "Morocco": "🇲🇦",
	"Brazil": "🇧🇷", "Netherlands": "🇳🇱", "England": "🏴󠁧󠁢󠁥󠁮󠁧󠁿", "Portugal": "🇵🇹",
	"United States": "🇺🇸", "USA": "🇺🇸", "Mexico": "🇲🇽", "Canada": "🇨🇦",
	"Spain": "🇪🇸", "Japan": "🇯🇵", "Senegal": "🇸🇳", "Germany": "🇩🇪",
	"Belgium": "🇧🇪", "Uruguay": "🇺🇾", "Switzerland": "🇨🇭", "Italy": "🇮🇹",
	"Colombia": "🇨🇴", "Denmark": "🇩🇰", "South Korea": "🇰🇷", "Australia": "🇦🇺",
	"Saudi Arabia": "🇸🇦", "Ecuador": "🇪🇨", "Ukraine": "🇺🇦", "Nigeria": "🇳🇬",
	"Sweden": "🇸🇪", "Chile": "🇨🇱", "Austria": "🇦🇹", "Turkey": "🇹🇷",
	"South Africa": "🇿🇦", "Paraguay": "🇵🇾", "Ivory Coast": "🇨🇮", "Norway": "🇳🇴",
	"Congo DR": "🇨🇩", "Democratic Republic of the Congo": "🇨🇩", "Cape Verde": "🇨🇻",
	"Curaçao": "🇨🇼", "Haiti": "🇭🇹", "Scotland": "🏴󠁧󠁢󠁳󠁣󠁴󠁿", "Algeria": "🇩🇿",
	"Tunisia": "🇹🇳", "Iraq": "🇮🇶", "Panama": "🇵🇦", "Jordan": "🇯🇴",
	"Uzbekistan": "🇺🇿", "New Zealand": "🇳🇿", "Ghana": "🇬🇭", "Egypt": "🇪🇬",
	"Iran": "🇮🇷",
}

func getFlag(name string) string {
	if f, ok := flags[name]; ok {
		return f
	}
	return "🏳️"
}

func fetchLiveScores() {
	resp, err := http.Get("https://worldcup26.ir/get/games")
	if err != nil {
		log.Println("Error polling live scores:", err)
		return
	}
	defer resp.Body.Close()

	var apiResp struct {
		Games []struct {
			ID               string `json:"id"`
			HomeTeamNameEn   string `json:"home_team_name_en"`
			AwayTeamNameEn   string `json:"away_team_name_en"`
			HomeScore        string `json:"home_score"`
			AwayScore        string `json:"away_score"`
			Finished         string `json:"finished"`
			TimeElapsed      string `json:"time_elapsed"`
			HomePenaltyScore string `json:"home_penalty_score"`
			AwayPenaltyScore string `json:"away_penalty_score"`
		} `json:"games"`
	}

	if err := json.NewDecoder(resp.Body).Decode(&apiResp); err != nil {
		log.Println("Error decoding API response:", err)
		return
	}

	stateMutex.Lock()
	defer stateMutex.Unlock()

	updated := false
	for _, game := range apiResp.Games {
		var id int
		if _, err := fmt.Sscan(game.ID, &id); err != nil {
			continue
		}

		if id < startMatchID || id >= startMatchID+32 {
			continue
		}

		idx := id - startMatchID
		match := &matches[idx]

		// Parse scores
		var s1, s2 int
		fmt.Sscan(game.HomeScore, &s1)
		fmt.Sscan(game.AwayScore, &s2)

		// Parse penalties
		var p1, p2 int
		if game.HomePenaltyScore != "null" && game.HomePenaltyScore != "" {
			fmt.Sscan(game.HomePenaltyScore, &p1)
		}
		if game.AwayPenaltyScore != "null" && game.AwayPenaltyScore != "" {
			fmt.Sscan(game.AwayPenaltyScore, &p2)
		}

		// Map status
		status := "SCHEDULED"
		if game.Finished == "TRUE" {
			status = "FINISHED"
		} else if game.TimeElapsed == "live" || (game.TimeElapsed != "notstarted" && game.TimeElapsed != "finished") {
			status = "LIVE"
		}

		// Detect changes
		changed := false

		// Check if teams got assigned
		if game.HomeTeamNameEn != "" && game.HomeTeamNameEn != "null" && (match.Team1 == nil || match.Team1.Name != game.HomeTeamNameEn) {
			match.Team1 = &Team{Name: game.HomeTeamNameEn, Flag: getFlag(game.HomeTeamNameEn)}
			changed = true
		}
		if game.AwayTeamNameEn != "" && game.AwayTeamNameEn != "null" && (match.Team2 == nil || match.Team2.Name != game.AwayTeamNameEn) {
			match.Team2 = &Team{Name: game.AwayTeamNameEn, Flag: getFlag(game.AwayTeamNameEn)}
			changed = true
		}

		// Detect Goals (for Toast alerts)
		if status == "LIVE" || status == "FINISHED" {
			if s1 > match.Score1 {
				goalDetail := map[string]interface{}{
					"scorer": "Goal",
					"team":   match.Team1.Name,
					"score":  fmt.Sprintf("%d - %d", s1, s2),
				}
				broadcastUpdate("MATCH_UPDATE", match, "goal", goalDetail)
			}
			if s2 > match.Score2 {
				goalDetail := map[string]interface{}{
					"scorer": "Goal",
					"team":   match.Team2.Name,
					"score":  fmt.Sprintf("%d - %d", s1, s2),
				}
				broadcastUpdate("MATCH_UPDATE", match, "goal", goalDetail)
			}
		}

		if match.Score1 != s1 || match.Score2 != s2 || match.Status != status || match.ElapsedTime != game.TimeElapsed || match.PenaltyScore1 != p1 || match.PenaltyScore2 != p2 {
			match.Score1 = s1
			match.Score2 = s2
			match.Status = status
			match.ElapsedTime = game.TimeElapsed
			match.PenaltyScore1 = p1
			match.PenaltyScore2 = p2
			changed = true
		}

		if status == "FINISHED" && match.Winner == "" {
			if s1 > s2 {
				match.Winner = match.Team1.Name
			} else if s2 > s1 {
				match.Winner = match.Team2.Name
			} else if p1 > p2 {
				match.Winner = match.Team1.Name
			} else if p2 > p1 {
				match.Winner = match.Team2.Name
			}
			advanceTeams(*match)
			changed = true
		}

		if changed {
			broadcastUpdate("MATCH_UPDATE", match, "status_change", nil)
			updated = true
		}
	}

	if updated {
		broadcastFull()
	}
}

func main() {
	initMatches()
	hub = newHub()
	go hub.run()

	// Start background API score poller every 15 seconds
	go func() {
		fetchLiveScores() // run once immediately
		ticker := time.NewTicker(15 * time.Second)
		for range ticker.C {
			fetchLiveScores()
		}
	}()

	// API Handlers
	http.HandleFunc("/api/refresh", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		go fetchLiveScores()
		w.WriteHeader(http.StatusOK)
	})

	http.HandleFunc("/api/matches", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Access-Control-Allow-Origin", "*")
		stateMutex.RLock()
		defer stateMutex.RUnlock()
		json.NewEncoder(w).Encode(matches)
	})

	http.HandleFunc("/api/simulate/goal", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		if r.Method == "OPTIONS" {
			return
		}

		var req struct {
			MatchID   int `json:"matchId"`
			TeamIndex int `json:"teamIndex"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}

		stateMutex.Lock()
		defer stateMutex.Unlock()

		idx := req.MatchID - startMatchID
		if idx < 0 || idx >= len(matches) {
			http.Error(w, "Invalid Match ID", http.StatusBadRequest)
			return
		}

		match := &matches[idx]
		if match.Team1 == nil || match.Team2 == nil {
			http.Error(w, "Teams not yet decided for this match", http.StatusBadRequest)
			return
		}

		var scoringTeam string
		scorer := scorers[rand.Intn(len(scorers))]

		if match.Status != "LIVE" {
			match.Status = "LIVE"
			match.ElapsedTime = "1'"
			broadcastUpdate("MATCH_UPDATE", match, "status_change", nil)
		}

		if req.TeamIndex == 0 {
			match.Score1++
			scoringTeam = match.Team1.Name
		} else {
			match.Score2++
			scoringTeam = match.Team2.Name
		}

		// Update elapsed time slightly
		elapsed := 15 + rand.Intn(70)
		match.ElapsedTime = fmt.Sprintf("%d'", elapsed)

		goalDetail := map[string]interface{}{
			"scorer": scorer,
			"team":   scoringTeam,
			"score":  fmt.Sprintf("%d - %d", match.Score1, match.Score2),
		}

		broadcastUpdate("MATCH_UPDATE", match, "goal", goalDetail)
		w.WriteHeader(http.StatusOK)
	})

	http.HandleFunc("/api/simulate/advance", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		if r.Method == "OPTIONS" {
			return
		}

		var req struct {
			MatchID int `json:"matchId"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}

		stateMutex.Lock()
		defer stateMutex.Unlock()

		idx := req.MatchID - startMatchID
		if idx < 0 || idx >= len(matches) {
			http.Error(w, "Invalid Match ID", http.StatusBadRequest)
			return
		}

		match := &matches[idx]
		if match.Team1 == nil || match.Team2 == nil {
			http.Error(w, "Teams not yet decided", http.StatusBadRequest)
			return
		}

		match.Status = "FINISHED"
		match.ElapsedTime = "FT"

		// Decide winner (resolve ties via penalty shootout simulation if scores are equal)
		if match.Score1 > match.Score2 {
			match.Winner = match.Team1.Name
		} else if match.Score2 > match.Score1 {
			match.Winner = match.Team2.Name
		} else {
			// Equal score: simulate penalty shootout
			p1 := 3 + rand.Intn(3)
			p2 := p1
			if rand.Float32() > 0.5 {
				p1++
			} else {
				p2++
			}
			match.PenaltyScore1 = p1
			match.PenaltyScore2 = p2
			if p1 > p2 {
				match.Winner = match.Team1.Name
			} else {
				match.Winner = match.Team2.Name
			}
		}

		broadcastUpdate("MATCH_UPDATE", match, "status_change", nil)
		advanceTeams(*match)
		w.WriteHeader(http.StatusOK)
	})

	http.HandleFunc("/api/simulate/trigger-live", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		if r.Method == "OPTIONS" {
			return
		}

		stateMutex.Lock()
		defer stateMutex.Unlock()

		// Find first scheduled match with fully decided teams and make it live
		for i := range matches {
			if matches[i].Status == "SCHEDULED" && matches[i].Team1 != nil && matches[i].Team2 != nil {
				matches[i].Status = "LIVE"
				matches[i].ElapsedTime = "1'"
				broadcastUpdate("MATCH_UPDATE", &matches[i], "status_change", nil)
				break
			}
		}
		w.WriteHeader(http.StatusOK)
	})

	http.HandleFunc("/api/simulate/reset", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		if r.Method == "OPTIONS" {
			return
		}

		stateMutex.Lock()
		defer stateMutex.Unlock()
		initMatches()
		broadcastFull()
		w.WriteHeader(http.StatusOK)
	})

	// WebSocket handler
	http.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
		conn, err := upgrader.Upgrade(w, r, nil)
		if err != nil {
			log.Println("upgrade error:", err)
			return
		}
		client := &Client{conn: conn, send: make(chan []byte, 256)}
		hub.register <- client

		// Send full current state on connection
		stateMutex.RLock()
		payload := map[string]interface{}{
			"type":    "FULL_UPDATE",
			"matches": matches,
		}
		data, _ := json.Marshal(payload)
		stateMutex.RUnlock()
		client.send <- data

		// Reader loop
		go func() {
			defer func() {
				hub.unregister <- client
				conn.Close()
			}()
			for {
				_, _, err := conn.ReadMessage()
				if err != nil {
					break
				}
			}
		}()

		// Writer loop
		go func() {
			for message := range client.send {
				conn.WriteMessage(websocket.TextMessage, message)
			}
		}()
	})

	// Serve Frontend React Static Files via Embedded FS
	subFS, err := fs.Sub(frontendFS, "frontend/dist")
	if err != nil {
		log.Fatal("Sub directory mapping failed:", err)
	}

	http.Handle("/", http.FileServer(http.FS(subFS)))

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	fmt.Printf("Server running on port %s\n", port)
	if err := http.ListenAndServe(":"+port, nil); err != nil {
		log.Fatal("ListenAndServe: ", err)
	}
}
