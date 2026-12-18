# Manual browser smoke test

Run these checks against the hosted branch preview or a local HTTP server. Do not use `file://` URLs for Web Worker testing.

## Core play
- Start a new game as White and as Black against the computer.
- Switch to two-player mode and complete several moves.
- Verify selection, legal-move dots, captures, move notation, captured-piece rows, undo, board flip, and new game.
- Try castling on both sides, en passant, and all four promotion choices.
- Confirm check, checkmate, stalemate, the fifty-move draw, and insufficient-material draw.

## Settings and appearance
- Change every palette and confirm the board updates without layout shifts.
- Try Light, Dark, and System page themes, then reload and confirm settings persist.
- Try Outlined and Solid pieces.
- Try Untimed, preset clocks, and Custom time controls.
- Confirm the first two opening moves are untimed, then verify both clocks, increments, low-time display, timeout, and undo restoration.
- Set Effects to Off, Subtle, and Full. Enable reduced motion in the operating system and confirm decorative motion is disabled.

## Worker and premoves
- Play a Hard game and confirm the page remains responsive while the computer thinks.
- While the computer is thinking, queue a premove, then verify it plays if still legal.
- Queue a premove and have the computer capture its source piece; confirm the queued move is dropped safely.
- Cancel a queued premove with right-click, Escape, and by selecting its source piece again.
- Try premoves on promotion squares and confirm they auto-promote to a queen.

## Responsive and accessibility
- Check widths around 360 px, tablet, and desktop.
- Navigate controls and squares with the keyboard and verify visible focus.
- Use a screen reader to confirm move, check, and result announcements.
