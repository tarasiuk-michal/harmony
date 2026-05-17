# Harmony

Browser-based drone harmony synthesizer. Eight continuous oscillator lines — drag them to tune pitches, build chord progressions on a loop timeline, and watch harmonic connections evolve in real time.

## Quick start

```bash
npm install
npm start
# open http://localhost:3000
```

Dev mode with auto-restart (Node 18+):

```bash
npm run dev
```

## Usage

| Action | Result |
|--------|--------|
| Drag a line (right half of canvas) | Coarse pitch change |
| `«` `▼` `▲` `»` buttons on line | Precise ±semitone / ±octave |
| `◉` / `M` button | Unmute / mute voice |
| Click empty area in timeline row | Add pitch event at that beat |
| Click an event block | Edit pitch & duration |
| LOOP / TEMPO inputs | Change loop length and speed |
| RESET | Restore default C major spread |

## Structure

```
harmony/
├── server.js        # Express static server
├── package.json
├── public/
│   ├── index.html   # App shell
│   ├── style.css    # Styles
│   └── app.js       # Web Audio API, canvas, sequencer
└── README.md
```
