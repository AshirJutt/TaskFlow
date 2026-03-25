# TaskFlow

TaskFlow is a polished Flask task manager focused on clean UI, accessibility, smooth animations, and responsive design.

## Features

- Smooth page, card, button, and modal animations
- Dark and light mode with localStorage and system preference support
- Accessible semantic structure and keyboard-friendly controls
- Loading skeletons, empty states, and toast feedback
- Responsive layout for mobile, tablet, and desktop

## Run locally

1. Create a virtual environment:
   - `python3 -m venv .venv`
2. Activate it:
   - macOS/Linux: `source .venv/bin/activate`
3. Install packages:
   - `pip install -r requirements.txt`
4. Start the server:
   - `python app.py`
5. Open:
   - `http://127.0.0.1:5000`

## Deploy later on Render

- Push this project to GitHub
- Create a new Render Web Service and connect the repo
- Render can use [render.yaml](/Users/jutt/Documents/Playground/render.yaml) automatically, or you can enter the values manually
- Build command: `pip install -r requirements.txt`
- Start command: `gunicorn app:app`

Note: this project currently stores tasks in a local JSON file. On Render's free web service, local file changes are not permanent after redeploys or spin-downs, so task data is best for demo use unless you later move to a real database.
