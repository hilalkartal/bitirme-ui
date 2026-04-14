# bitirme-ui

React + Vite frontend for the PhotoVault graduation project.

## Tech Stack

- **React 18** + **Vite 5**
- **Tailwind CSS 3** — utility-first styling
- **React Router 6** — client-side routing
- **Leaflet** (CDN) — GPS map in photo detail modal

## Getting Started

```bash
# Install dependencies
npm install

# Start dev server (proxies /photos, /tags, /uploads → localhost:8080)
npm run dev
```

Open http://localhost:3000

> Make sure the Spring Boot backend is running on **port 8080** before starting the UI.

## Project Structure

```
src/
├── api/
│   └── photoApi.js        # Fetch helpers for /photos and /tags endpoints
├── components/
│   ├── Sidebar.jsx         # Left navigation (Photos / Albums / Tags)
│   └── PhotoModal.jsx      # Full-screen modal: image + EXIF + GPS map
├── pages/
│   ├── PhotosPage.jsx      # Grid of all photos + upload button
│   ├── AlbumsPage.jsx      # Auto-grouped by month/year
│   └── TagsPage.jsx        # Tags grouped by type (Face / Place / Camera / Custom)
├── App.jsx                 # Router setup
├── main.jsx
└── index.css               # Tailwind base + leaflet fix
```

## Features

- **Photos** — responsive grid, search by name/tag/city, multi-file upload
- **Albums** — automatic grouping by month & year from EXIF date
- **Tags** — grouped by type (People, Places, Camera, Custom); click a tag to see matching photos
- **Photo Detail Modal** — full image, EXIF metadata panel, interactive Leaflet map, Google Maps link

## Backend API

| Method | Path              | Description          |
|--------|-------------------|----------------------|
| GET    | `/photos`         | Paginated photo list |
| GET    | `/photos/{id}`    | Single photo details |
| POST   | `/photos/upload`  | Upload photo file    |
