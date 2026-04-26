# YouTube Integration Design & Implementation

## Overview

Transform the cube wall interface into a YouTube browser where:
- **Horizontal cubes** = YouTube channels/playlists
- **Vertical faces** = Videos within that channel
- **Cube order**: Recommended → Trending → Subscribed channels (sorted by most recent upload)

---

## YouTube API Setup

### 1. Google Cloud Console Setup
1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create new project: "InteractiveMediaScrolling"
3. Enable **YouTube Data API v3**
4. Create credentials:
   - **API Key** (for public content - channels, videos, trending)
   - **OAuth 2.0 Client ID** (for user subscriptions)
     - Application type: Web application
     - Authorized redirect URI: `http://localhost:3000/auth/callback` (dev)

### 2. Configuration File
Create `config.js` (gitignored):
```javascript
const CONFIG_YT = {
  API_KEY: 'your-api-key-here',
  CLIENT_ID: 'your-client-id.apps.googleusercontent.com',
  SCOPES: 'https://www.googleapis.com/auth/youtube.readonly'
};
```

### 3. Quota Considerations
| Operation | Cost | Daily Budget (10k) |
|-----------|------|-------------------|
| Search | 100 units | ~100 searches |
| Videos list | 1 unit | ~10,000 |
| Channels list | 1 unit | ~10,000 |
| PlaylistItems | 1 unit | ~10,000 |
| CommentThreads | 1 unit | ~10,000 |
| Subscriptions | 1 unit | ~10,000 |

**Strategy**: Minimize search, maximize playlist/channel fetches. Cache aggressively.

---

## Data Model Mapping

### Cube Structure
```javascript
{
  id: 'channel-UCxxxx' | 'playlist-PLxxxx' | 'recommended' | 'trending',
  type: 'channel' | 'playlist' | 'special',
  title: 'Channel Name',
  thumbnail: 'url',
  videos: [
    {
      id: 'video-id',
      title: 'Video Title',
      thumbnail: 'url',
      channelTitle: 'Channel Name',
      publishedAt: 'ISO date',
      viewCount: '1.2M',
      duration: 'PT4M32S'
    }
  ],
  nextPageToken: 'token-for-infinite-scroll'
}
```

### Cube Order (Horizontal)
1. **Index 0**: Recommended (personalized if signed in, popular if not)
2. **Index 1**: Trending (regional trending videos)
3. **Index 2+**: Subscribed channels, sorted by most recent upload date

---

## API Endpoints Required

### Public (API Key only)
```
GET /youtube/v3/videos?chart=mostPopular&regionCode=US
  → Trending videos

GET /youtube/v3/search?type=video&order=relevance&q={query}
  → Search results (100 units - use sparingly)

GET /youtube/v3/channels?id={channelId}
  → Channel info

GET /youtube/v3/playlistItems?playlistId={uploadsPlaylistId}
  → Videos from channel (channel's "uploads" playlist)

GET /youtube/v3/commentThreads?videoId={videoId}
  → Video comments
```

### Authenticated (OAuth)
```
GET /youtube/v3/subscriptions?mine=true
  → User's subscribed channels

GET /youtube/v3/videos?myRating=like
  → User's liked videos (for Recommended)
```

---

## UI Changes

### Icon Bar Updates

| Icon | Status | Behavior |
|------|--------|----------|
| Like | **Keep** | Opens like confirmation window (requires auth) |
| Search | **Keep** | Opens search window popup |
| Comment | **Add (new)** | Opens comments window for current video |
| Share | **Keep** | Opens share window with video URL |
| Bookmark | **Keep** | Saves to local "Watch Later" list |
| ~~Report~~ | **Remove** | Greyed out in inventory, disabled |

### New Default Icon Order (left stack)
1. Like (red)
2. Comment (blue) - NEW
3. Share (green)
4. Bookmark (yellow)
5. Search (purple) - moved down

### Disabled Icon Styling
```css
.inventory-item.disabled {
  opacity: 0.4;
  pointer-events: none;
  position: relative;
}

.inventory-item.disabled::after {
  content: '';
  position: absolute;
  top: 50%;
  left: 20%;
  width: 60%;
  height: 2px;
  background: var(--text-muted);
  transform: rotate(-45deg);
}
```

---

## New Window Components

### 1. Search Window
**Trigger**: Search icon click
**Position**: Smart positioning relative to parent (if applicable) or center screen

```html
<div class="window window-search hidden">
  <div class="window-titlebar">
    <span class="window-title">SEARCH</span>
    <button class="window-close">&times;</button>
  </div>
  <div class="window-content">
    <div class="search-input-container">
      <input type="text" class="search-input" placeholder="Search YouTube...">
      <button class="search-submit">Search</button>
    </div>
    <div class="search-results"></div>
    <p class="search-quota-warning">Limited to ~100 searches per day</p>
  </div>
</div>
```

**Behavior**:
- Enter or button click triggers search
- Results displayed as clickable list
- Clicking result navigates to that channel/video as new cube
- Show remaining quota estimate

### 2. Comments Window
**Trigger**: Comment icon click (only active when viewing a video)
**Position**: Bottom of screen, slides up

```html
<div class="window window-comments hidden">
  <div class="window-titlebar">
    <span class="window-title">COMMENTS</span>
    <span class="comment-count">0 comments</span>
    <button class="window-close">&times;</button>
  </div>
  <div class="window-content">
    <div class="comments-list"></div>
    <div class="comments-loading hidden">Loading...</div>
  </div>
</div>
```

**Behavior**:
- Fetches commentThreads for current video
- Displays top-level comments with author, text, like count
- Lazy loads more on scroll
- Shows "No comments" or "Comments disabled" states

### 3. Sign In Section (Settings Window)
Add to existing settings window:

```html
<div class="settings-section">
  <div class="settings-section-title">ACCOUNT</div>
  <button class="sign-in-btn hidden-when-signed-in">
    <svg><!-- Google icon --></svg>
    <span>Sign in with Google</span>
  </button>
  <div class="signed-in-info hidden-when-signed-out">
    <img class="user-avatar" src="">
    <span class="user-name"></span>
    <button class="sign-out-btn">Sign Out</button>
  </div>
</div>
```

### 4. Share Window
**Trigger**: Share icon click

```html
<div class="window window-share hidden">
  <div class="window-titlebar">
    <span class="window-title">SHARE</span>
    <button class="window-close">&times;</button>
  </div>
  <div class="window-content">
    <input type="text" class="share-url" readonly>
    <button class="share-copy">Copy Link</button>
  </div>
</div>
```

---

## Implementation Steps

### Phase 1: Core API Integration
1. **Create API service module** (`youtube-api.js`)
   - Initialize with API key
   - Fetch trending videos
   - Fetch channel videos (via uploads playlist)
   - Fetch video comments
   - Handle pagination tokens

2. **Modify cube data source**
   - Replace procedural generation with API data
   - Implement cube type detection (special vs channel)
   - Cache fetched data in memory

3. **Update texture generation**
   - Load video thumbnails as textures
   - Display video title, channel, view count
   - Show duration overlay

### Phase 2: Authentication
1. **Implement Google OAuth flow**
   - Sign-in button triggers OAuth popup
   - Handle callback and token storage
   - Refresh tokens automatically

2. **Fetch user subscriptions**
   - Get subscribed channels on sign-in
   - Sort by most recent upload
   - Populate cubes index 2+

3. **Implement Recommended cube**
   - Use liked videos + watch history (if available)
   - Fall back to mostPopular if not signed in

### Phase 3: UI Windows
1. **Search window**
   - Input handling and debouncing
   - API search call
   - Results rendering
   - Navigation to result

2. **Comments window**
   - Fetch on icon click
   - Render comment threads
   - Handle loading/empty states

3. **Settings auth section**
   - Sign in/out UI
   - Display user info when signed in

4. **Share window**
   - Generate YouTube URL for current video
   - Copy to clipboard functionality

### Phase 4: Icon System Updates
1. **Add comment icon** to HTML and default state
2. **Remove report icon** from HTML
3. **Add disabled state** for inventory items
4. **Update icon order** in default positions

### Phase 5: Polish
1. **Loading states** for cube faces while fetching
2. **Error handling** for API failures
3. **Offline detection** and graceful degradation
4. **Quota tracking** and user warnings

---

## File Changes Summary

| File | Changes |
|------|---------|
| `index.html` | Add comment icon, remove report, add new windows (search, comments, share), add auth section to settings |
| `styles.css` | Window styles for new components, disabled inventory item style, comments list styling |
| `cuboid.js` | Replace procedural content with API data, add window logic for new components, auth state management |
| `youtube-api.js` | NEW - API service module |
| `config.js` | NEW - API keys (gitignored) |
| `.gitignore` | Add config.js |

---

## Cube Face Content Layout

### Video Face Design
```
┌─────────────────────────────┐
│                             │
│      VIDEO THUMBNAIL        │
│         (large)             │
│                             │
├─────────────────────────────┤
│ VIDEO TITLE                 │
│ Channel Name • 1.2M views   │
│ ┌─────┐                     │
│ │4:32 │ 2 days ago          │
│ └─────┘                     │
└─────────────────────────────┘
```

### Channel Cube Header (top face)
```
┌─────────────────────────────┐
│    CHANNEL THUMBNAIL        │
│         (avatar)            │
│                             │
│    CHANNEL NAME             │
│    1.2M subscribers         │
└─────────────────────────────┘
```

---

## State Management

### Global State Additions
```javascript
state.youtube = {
  signedIn: false,
  user: null,
  accessToken: null,

  cubes: {}, // Cached cube data by index
  currentVideoId: null,

  subscriptions: [], // User's subscribed channels
  trending: [], // Cached trending
  recommended: [] // Cached recommended
};
```

---

## Error Handling

| Error | User Feedback |
|-------|---------------|
| API quota exceeded | "Daily limit reached. Try again tomorrow." |
| Network error | "Connection lost. Showing cached content." |
| Auth expired | "Session expired. Please sign in again." |
| Video unavailable | Skip to next video, show toast |
| Comments disabled | "Comments are disabled for this video." |

---

## Future Considerations

- **Video playback**: Embed YouTube player for actual viewing
- **Playlists**: Allow browsing user playlists as cubes
- **Watch history**: Track locally, show "continue watching"
- **Keyboard shortcuts**: Arrow keys + Enter to play
- **Picture-in-picture**: Mini player while browsing
