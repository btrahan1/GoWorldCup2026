# ⚽ FIFA World Cup 2026 Knockout Stage Live Tracker

A modern, high-performance, completely self-contained real-time web application to track the knockout stage of the 2026 World Cup.

Built with **Go**, **React**, **Tailwind CSS**, and **WebSockets**. The entire application (frontend + backend) compiles into a **single, portable Go binary** with zero external runtime dependencies.

## Features

- **🏆 Full 2026 Knockout Bracket**: Tracks the new 48-team tournament structure starting from the Round of 32 down to the Finals.
- **⚡ Real-Time WebSocket Updates**: Scores, goals, penalty shootouts, and bracket advancements broadcast instantly to all connected users.
- **📱 Fully Responsive Design**: Stunning glassmorphism UI styled with a dark soccer theme, custom animations, and optimized touch layout for mobile viewing.
- **🎛️ Local Tournament Simulator**: Includes an admin dashboard to start matches, add goals, trigger penalty shootouts, and simulate the bracket live.
- **🎶 Audio/Visual Triggers**: Embedded web synthesizer audio whistle and goal alerts + confetti animations when the tournament champions are crowned.

---

## Getting Started

### Prerequisites

- [Go](https://go.dev/doc/install) (v1.20+)
- [Node.js](https://nodejs.org/) (for compiling the frontend)

---

## 🛠️ Build and Run Instructions

### 1. Build the Frontend
Compile the React/Tailwind application to static assets:
```bash
cd frontend
npm install
npm run build
cd ..
```

### 2. Run the Server
Run the Go backend (it will automatically embed the frontend assets):
```bash
go run main.go
```
The server will start on **`http://localhost:8080`**. Open this URL in one or more browser tabs to see the app!

### 3. Build Single Executable Binary
To package everything into a single distribution-ready binary:
```bash
go build -o worldcup-tracker
```
This binary (`worldcup-tracker` or `worldcup-tracker.exe` on Windows) is completely self-contained and ready to deploy or share!

---

## 💻 Local Development

During development, you can run the backend and frontend separately for hot-reloading:

1. **Start backend API:**
   ```bash
   go run main.go
   ```
2. **Start Vite development server:**
   ```bash
   cd frontend
   npm run dev
   ```
   *Vite will hot-reload frontend code instantly on change.*

---

## 📄 License
MIT License. Feel free to use and publish on GitHub!
