# VideoWeb: 3D Video Relationship Graph

A spatial browsing interface that visualizes YouTube videos as nodes in a 3D force-directed graph, connected by semantic similarity. A server crawls, embeds, and builds the graph offline. A thin client renders the graph and lets users fly through it, loading thumbnails and video players directly from YouTube's CDN.

---

## Core Concept

Videos are nodes floating in 3D space. Edges connect videos based on semantic similarity — stronger connections pull nodes closer. Natural clusters emerge around topics: a dense nebula of math videos here, cooking tutorials there, with bridge videos linking unexpected domains.

The server owns the graph. It crawls YouTube, computes embeddings, runs force simulation, and stores the settled coordinates. The client is a lightweight Three.js viewer that requests chunks of the graph based on the user's camera position and renders them. Thumbnails and video playback come directly from YouTube — the server never touches media.

---

## Architecture

### Overview

```
┌─────────────────────────────────────────────────┐
│                    SERVER                        │
│              (Python / Docker)                   │
│                                                  │
│  ┌──────────────┐  ┌─────────────────────────┐  │
│  │  Crawler      │  │  Embedding Pipeline     │  │
│  │  (YouTube API)│──│  (sentence-transformers) │  │
│  └──────┬───────┘  └──────────┬──────────────┘  │
│         │                     │                  │
│  ┌──────┴─────────────────────┴──────────────┐  │
│  │         Graph Builder                      │  │
│  │  (d3-force-3d or custom force sim)         │  │
│  └──────────────────┬────────────────────────┘  │
│                     │                            │
│  ┌──────────────────┴────────────────────────┐  │
│  │              Storage                       │  │
│  │  SQLite / flat file                        │  │
│  │  video_id, title, embedding, x, y, z       │  │
│  │  edges: source_id, target_id, weight       │  │
│  └──────────────────┬────────────────────────┘  │
│                     │                            │
│  ┌──────────────────┴────────────────────────┐  │
│  │           Serving API (FastAPI)            │  │
│  │  GET /region?x=..&y=..&z=..&radius=..     │  │
│  │  → { nodes: [...], edges: [...] }          │  │
│  └────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────┘
            │
            │  JSON (video IDs, titles, coordinates)
            ▼
┌─────────────────────────────────────────────────┐
│                    CLIENT                        │
│            (Static HTML + JS)                    │
│                                                  │
│  ┌──────────────┐  ┌─────────────────────────┐  │
│  │  Three.js     │  │  Camera / Navigation    │  │
│  │  Renderer     │  │  (orbit, fly-to)        │  │
│  └──────┬───────┘  └─────────────────────────┘  │
│         │                                        │
│  Thumbnails: img.youtube.com/vi/{id}/mqdefault.jpg│
│  Playback:   youtube.com/embed/{id}  (iframe)    │
│  No API keys. No auth. No quota.                 │
└─────────────────────────────────────────────────┘
```

### What the Server Stores Per Video

| Field | Type | Size | Notes |
|-------|------|------|-------|
| `video_id` | string | 11 chars | YouTube video ID |
| `title` | string | ~100 chars | Stored at crawl time, free from API |
| `channel` | string | ~50 chars | Optional, nice for display |
| `x, y, z` | float32 | 12 bytes | Settled graph coordinates |
| `embedding` | float32[384] | 1.5 KB | For recomputing edges if needed |

At ~1.7 KB per video, 100k videos ≈ 170 MB. SQLite handles this trivially.

### What the Client Needs Per Visible Node

```json
{
  "id": "dQw4w9WgXcQ",
  "title": "Rick Astley - Never Gonna Give You Up",
  "channel": "Rick Astley",
  "x": 42.1,
  "y": -8.3,
  "z": 15.7
}
```

Thumbnail URL is derived: `https://img.youtube.com/vi/dQw4w9WgXcQ/mqdefault.jpg`
Embed URL is derived: `https://www.youtube.com/embed/dQw4w9WgXcQ`

No extra lookups needed.

---

## Server: Graph Building Pipeline

### Step 1: Crawl

Seed the graph from one or more starting points, then expand outward.

**Seed sources:**
- Trending videos (`videos?chart=mostPopular`)
- Specific channels (`playlistItems` on uploads playlist)
- Search queries for diversity (`search?q=...`)
- Manual video IDs

**Expansion strategy:**
- For each video, fetch the channel's other uploads
- Optionally use search with the video title to find topically similar content from other channels
- Breadth-first up to a configurable depth/count limit

**Crawl output:** A table of `(video_id, title, channel, description)`.

### Step 2: Embed

Run all `title + description` strings through a sentence embedding model.

```python
from sentence_transformers import SentenceTransformer

model = SentenceTransformer("all-MiniLM-L6-v2")  # 384-dim, fast
texts = [f"{v['title']} {v['description']}" for v in videos]
embeddings = model.encode(texts, batch_size=64, show_progress_bar=True)
```

~23MB model, runs on CPU fine for 100k videos (a few minutes). Store embeddings alongside video records.

### Step 3: Compute Edges

Pairwise cosine similarity, thresholded:

```python
from sklearn.metrics.pairwise import cosine_similarity
import numpy as np

sim_matrix = cosine_similarity(embeddings)
threshold = 0.4

# Extract edges above threshold (excluding self-loops)
edges = []
for i in range(len(sim_matrix)):
    for j in range(i + 1, len(sim_matrix)):
        if sim_matrix[i][j] > threshold:
            edges.append((video_ids[i], video_ids[j], float(sim_matrix[i][j])))
```

**Optimization for large graphs:** Full pairwise is O(n²). For 100k+ videos, use approximate nearest neighbors (FAISS or Annoy) to find top-k neighbors per video instead of computing all pairs.

```python
import faiss

index = faiss.IndexFlatIP(384)  # inner product (cosine on normalized vectors)
faiss.normalize_L2(embeddings)
index.add(embeddings)

k = 20  # max neighbors per video
distances, indices = index.search(embeddings, k)
```

### Step 4: Force Simulation

Run a 3D force-directed layout to compute stable (x, y, z) coordinates.

```python
# Option A: networkx + custom force sim
# Option B: python-igraph (has built-in 3D layouts)
# Option C: shell out to d3-force-3d via Node subprocess
# Option D: write a simple spring simulation in numpy

import igraph as ig

g = ig.Graph()
g.add_vertices(len(videos))
g.add_edges([(e[0], e[1]) for e in edges])
g.es["weight"] = [e[2] for e in edges]

layout = g.layout_fruchterman_reingold_3d(weights="weight", niter=500)
coords = layout.coords  # list of (x, y, z) tuples
```

Store final coordinates back to the database. This only needs to run when the graph changes (new crawl), not on every request.

### Step 5: Store

```sql
CREATE TABLE videos (
    video_id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    channel TEXT,
    x REAL NOT NULL,
    y REAL NOT NULL,
    z REAL NOT NULL,
    embedding BLOB  -- float32 array, for re-computation
);

CREATE TABLE edges (
    source_id TEXT NOT NULL,
    target_id TEXT NOT NULL,
    weight REAL NOT NULL,
    PRIMARY KEY (source_id, target_id),
    FOREIGN KEY (source_id) REFERENCES videos(video_id),
    FOREIGN KEY (target_id) REFERENCES videos(video_id)
);

-- Spatial query index (approximate, using axis-aligned ranges)
CREATE INDEX idx_videos_x ON videos(x);
CREATE INDEX idx_videos_y ON videos(y);
CREATE INDEX idx_videos_z ON videos(z);
```

For a more efficient spatial index, use an R-tree (SQLite supports it via `rtree` module):

```sql
CREATE VIRTUAL TABLE video_positions USING rtree(
    id,
    min_x, max_x,
    min_y, max_y,
    min_z, max_z
);
-- Insert with point geometry: min = max for each axis
```

---

## Server: Serving API

Minimal FastAPI app. Serves the pre-computed graph.

### Endpoints

**GET /region**
Return nodes and edges within a spatial region.

```
GET /region?x=10&y=5&z=-3&radius=30&limit=200

Response:
{
  "nodes": [
    { "id": "dQw4w9WgXcQ", "title": "...", "channel": "...", "x": 10.2, "y": 5.1, "z": -2.8 },
    ...
  ],
  "edges": [
    { "source": "dQw4w9WgXcQ", "target": "abc123", "weight": 0.72 },
    ...
  ]
}
```

Only returns edges where both endpoints are in the result set.

**GET /neighbors/{video_id}**
Return a specific video's nearest neighbors (for "expand this node" interactions).

```
GET /neighbors/dQw4w9WgXcQ?limit=20

Response:
{
  "center": { "id": "dQw4w9WgXcQ", "title": "...", "x": 10.2, "y": 5.1, "z": -2.8 },
  "neighbors": [ ... ],
  "edges": [ ... ]
}
```

**GET /search?q=...**
Find videos by title text, return their graph positions so the client can fly there.

```
GET /search?q=machine+learning&limit=10

Response:
{
  "results": [
    { "id": "...", "title": "...", "x": ..., "y": ..., "z": ... },
    ...
  ]
}
```

**GET /stats**
Graph metadata for UI display.

```json
{
  "total_videos": 47832,
  "total_edges": 218403,
  "clusters": [
    { "label": "machine learning", "center": { "x": 42, "y": -8, "z": 15 }, "count": 312 },
    ...
  ]
}
```

### Performance Notes
- All queries are reads against pre-computed data — no computation at request time
- SQLite with R-tree spatial index handles region queries in microseconds
- Easily cacheable — graph only changes when a new crawl runs
- Could serve the entire graph as a static JSON file if it's small enough (<50MB)

---

## Client: Three.js Viewer

### Responsibilities
The client does exactly three things:
1. Fetch graph chunks from the server based on camera position
2. Render nodes as billboarded thumbnail quads
3. Handle camera navigation (orbit, fly-to, zoom)

### Node Rendering

Each node is a `THREE.Sprite` or billboarded `THREE.Mesh`:
- Texture: loaded from `https://img.youtube.com/vi/{id}/mqdefault.jpg`
- Title text: rendered to a small canvas, applied as secondary texture below thumbnail
- LOD by distance from camera:

| Distance | Rendering |
|----------|-----------|
| Near (< 5 units) | Full thumbnail + title |
| Mid (5–20 units) | Thumbnail only, smaller |
| Far (20–50 units) | Colored dot |
| Beyond view | Not rendered |

### Edge Rendering
- `THREE.LineSegments` with a single `BufferGeometry` for all visible edges (batched)
- Opacity mapped to edge weight
- Fade out with distance from camera

### Camera & Navigation

| Input | Action |
|-------|--------|
| Click node | Smooth fly-to, load neighbors if not loaded |
| Hover node | Highlight, show title tooltip |
| Scroll | Zoom in/out |
| Drag empty space | Orbit around current focus |
| Right-click / double-click node | Open iframe video player |
| Search bar | Query server, fly to first result |
| Escape | Close video player |

### Region Loading

The client maintains a "loaded region" centered on the camera and fetches new chunks as the camera moves:

```
1. Camera moves
2. If camera position is > threshold from last fetch center:
   a. Fetch /region?x=...&y=...&z=...&radius=viewDistance
   b. Add new nodes to scene
   c. Remove nodes that are now too far
   d. Update edges
3. Lazy-load thumbnail textures for nearby nodes
```

This is essentially infinite scrolling but in 3D.

### Video Playback

When a user activates a video, overlay a YouTube iframe embed on top of the Three.js canvas:

```html
<iframe
  src="https://www.youtube.com/embed/{VIDEO_ID}?autoplay=1"
  frameborder="0"
  allow="autoplay; encrypted-media"
  allowfullscreen>
</iframe>
```

Styled as a centered modal or picture-in-picture panel. No API quota, no auth, works everywhere.

### Client File Estimate

| File | Purpose | Est. Lines |
|------|---------|-----------|
| `index.html` | Canvas + minimal UI overlay | ~50 |
| `main.js` | Three.js setup, render loop, camera | ~200 |
| `graph.js` | Fetch regions, manage loaded nodes/edges | ~150 |
| `ui.js` | Search bar, info tooltip, video player modal | ~100 |
| `style.css` | Overlay styling | ~80 |

Total: ~580 lines. Genuinely small.

---

## Docker Setup

Minimal Python image for the server.

```dockerfile
FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000

# Run the API server
CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8000"]
```

```txt
# requirements.txt
fastapi
uvicorn
sentence-transformers
faiss-cpu
igraph
yt-dlp           # for metadata extraction (no download needed)
google-api-python-client  # YouTube Data API (crawl only)
```

Image size: ~1.5 GB (mostly sentence-transformers + PyTorch). Could slim down with ONNX runtime instead of full PyTorch if size matters.

### Running

```bash
# Build the graph (run once, or on a cron)
docker run videoweb python crawl.py --seed "machine learning" --depth 3
docker run videoweb python embed.py
docker run videoweb python build_graph.py

# Serve
docker run -p 8000:8000 videoweb
```

Or combine crawl + build into a single `build_graph.py` pipeline and serve in the same container.

---

## Graph Building Strategy

### Seeding for Interesting Topology

The graph is only as interesting as its content diversity. A few strategies:

**Topic poles:** Seed from 5-10 wildly different search terms ("quantum physics", "street food", "speedrunning", "jazz improvisation", "woodworking"). This creates distinct clusters with interesting bridges between them.

**Channel hopping:** Start from a video, crawl that channel's uploads, then jump to channels that appear in the "related" results. Creates organic topic drift.

**Trending injection:** Periodically add trending videos. These tend to be high-connectivity nodes that bridge clusters.

### Incremental Updates

When adding new videos to an existing graph:
1. Embed the new videos
2. Use FAISS to find their nearest neighbors in the existing graph
3. Add edges above threshold
4. Run a local force simulation (freeze existing nodes, only move new ones) to find placement
5. Optionally re-run full simulation periodically to let the graph re-settle

---

## Edge Strength Mapping

```
similarity ∈ [0.0, 1.0]

0.0 - 0.3  →  no edge (unrelated)
0.3 - 0.5  →  weak edge (tangentially related)
0.5 - 0.7  →  medium edge (same broad topic)
0.7 - 0.9  →  strong edge (closely related)
0.9 - 1.0  →  very strong (near-duplicate / same series)
```

Tunable via the similarity threshold setting. Lower threshold = denser graph with more cross-topic connections. Higher = tighter, more distinct clusters.

---

## Visual Design

### Aesthetic
- Dark background (near-black or deep space blue)
- Thumbnails are the primary color source — they pop against the dark
- Edges rendered as thin translucent lines, brighter = stronger
- Soft bloom or glow on the focused node
- Optional: subtle particle field for depth perception

### Cluster Visualization
After layout, run a community detection algorithm (Louvain, Leiden) to identify clusters. Assign each cluster a label from the most common words in member titles. Optionally render translucent convex hulls or soft ambient glow around clusters.

---

## Implementation Phases

### Phase 1: Graph Pipeline
- YouTube API crawler (seed → expand → store metadata)
- Embedding pipeline (sentence-transformers)
- Edge computation (FAISS nearest neighbors + threshold)
- Force-directed layout (igraph)
- SQLite storage with R-tree index
- **Goal**: A database of ~5k videos with settled coordinates

### Phase 2: Serving API
- FastAPI with /region, /neighbors, /search, /stats endpoints
- Docker container
- **Goal**: Query the graph over HTTP

### Phase 3: Client MVP
- Three.js scene with sprites for nodes
- Fetch /region on camera move
- Thumbnail textures from YouTube CDN
- Basic orbit camera + click-to-fly-to
- **Goal**: Fly through the video constellation

### Phase 4: Playback & UI
- iframe video player overlay
- Search bar → fly to results
- Hover tooltips with title + channel
- Edge rendering with weight-based opacity
- LOD system

### Phase 5: Polish
- Cluster labels and boundaries
- Smooth region loading (fade in/out)
- Mobile touch support
- Loading indicators
- Error handling for dead videos

---

## Open Questions

- **Embedding model choice**: `all-MiniLM-L6-v2` is fast and small (384-dim). Worth benchmarking against `bge-small-en-v1.5` or `gte-small` for cluster quality. Could even try a larger model since embedding is a one-time batch cost.
- **3D vs 2D layout**: 3D allows more spatial separation and looks cooler, but depth perception in a browser is tricky. Could default to 2D (z=0) and offer a toggle, or use a 2.5D approach where clusters spread horizontally and depth encodes within-cluster structure.
- **Graph staleness**: YouTube videos get deleted, channels go private. Periodic re-validation of video IDs (a HEAD request to the thumbnail URL returns 404 for dead videos) would keep the graph clean.
- **Scale ceiling**: At what point does SQLite + R-tree stop being fast enough? Probably somewhere around 1M+ videos. Not a concern for a side project, but if it gets there, PostGIS or a dedicated spatial database would be the next step.
- **Transcript enrichment**: Auto-captions via `yt-dlp --write-auto-sub` would give much richer embeddings. Could be a Phase 5 enhancement — re-embed with `title + description + transcript_summary` for higher quality clustering.
