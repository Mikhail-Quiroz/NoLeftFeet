# Dance Technique Analysis Platform

## About this project
This project analyzes dance videos and provides targeted feedback to dancers on how to improve their technique. As a dancer and teacher, I love to share my passion for dance. But at my local dance studio, only certain kids can take private classes because they're so expensive. I wanted to create a tool that allowed any kid to receive the same one-on-one feedback that private classes provide, inspiring me to build it.

## How it works
The app uses MediaPipe to track the dancer's body, letting the computer measure the angles their joints form throughout the video. It detects technique moves (jumps, leaps, turns, kicks, and balances), scores each one against technique-based thresholds, and returns matching coaching corrections including what to fix, why it matters, and a drill to practice it. These critiques, alongside a compliment highlighting the dancer's strongest area, are shown around the MediaPipe-annotated video.

## What it does and does not critique
The app critiques **technique-based movements** — turns, leaps, jumps, flips, arabesques, battements.
These have a correct answer: a pirouette has a defined retiré, a vertical axis and a spot; a jeté has
a defined split, leg extension and landing. The geometry *is* the technique, so measuring it is real
coaching that a dancer can act on.

## Screenshots
<p align="center">
  <img src="docs/screenshots.png" width="90%" alt="Screenshots of NoLeftFeet: the home page, where you upload a video or dance live, and a past session with its score and corrections" />
</p>

## Tech stack
- **Frontend:** Next.js, React, Tailwind CSS
- **Backend:** Python, FastAPI
- **Pose estimation & analysis:** MediaPipe, OpenCV, NumPy
- **Database, auth & storage:** Supabase (Postgres)
- **Video encoding:** ffmpeg

## Status
Just published it at noleftfeet.com!! I'm working to get more users :) Check it out!!
