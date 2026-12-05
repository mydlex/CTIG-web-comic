# The Legend of Maleu — Interactive Comic Book Reader

An interactive web comic reader built with Vite and `page-flip` featuring realistic diagonal page-curl animations, single-page closed cover view, two-page interior spreads, a chapter navigation drawer, zoom & pan, and full PDF download.

## Features

- **Realistic Page Curl** — Interactive corner drag, corner hover peel preview, and smooth diagonal paper-curl animations with dynamic shading.
- **Book Layout** — Opens from a centered single-sided Front Cover into two-page spreads (preserving double-page artwork such as *The Realm of Maleu* map spread) and closes cleanly onto the Back Cover.
- **Chapter Menu & Page Grid** — Jump directly to any chapter or individual page with live reading progress tracking.
- **Full PDF Download** — Download the complete original comic (`Comic1.pdf`) directly from the reader.
- **Reader Controls** — Zoom & pan (`100%`–`220%`), fullscreen mode, looping background music (`B`) and page-turn SFX (`M`) with independent mute buttons, and keyboard navigation (`←` / `→`, `Home`, `End`, `C` for chapters, `F` for fullscreen, `+` / `-` / `0` for zoom).
- **Lightweight Static Hosting** — Compiles to static assets served by `nginx:1.27-alpine` (~5–10 MB RAM), suitable for low-power devices including the **Raspberry Pi 2B (`linux/arm/v7`)**.

---

## Local Development

Requires **Node.js 20+**.

```bash
npm install
npm run dev       # Start local dev server at http://127.0.0.1:5173
npm run build     # Build production bundle into dist/
npm run preview   # Preview production build at http://127.0.0.1:4173
```

---

## Automated Multi-Arch Docker Builds (GitHub Actions + GHCR)

This repository includes a GitHub Actions workflow ([`.github/workflows/docker-publish.yml`](.github/workflows/docker-publish.yml)) that automatically builds and publishes a multi-architecture Docker image to **GitHub Container Registry (`ghcr.io`)** on every push to `main` or version tag (`v*.*.*`).

Supported architectures:
- `linux/arm/v7` (e.g., Raspberry Pi 2B / 32-bit Raspberry Pi OS)
- `linux/arm64` (e.g., Raspberry Pi 3/4/5 64-bit, ARM servers)
- `linux/amd64` (standard x86_64 servers and PCs)

### Pushing to a New GitHub Repository

1. Create a new repository on GitHub (e.g., `<your-repo-name>`).
2. In the project folder, initialize Git and push to `main`:
   ```bash
   git init -b main
   git add .
   git commit -m "Initial commit: interactive comic book reader"
   git remote add origin https://github.com/<your-github-username>/<your-repo-name>.git
   git push -u origin main
   ```
3. Open the **Actions** tab on GitHub and wait for the **Build and Publish Docker Image** workflow to succeed.
4. *(Public image pull without login)* Open your GitHub profile → **Packages** → select your package → **Package settings** → verify visibility is **Public** so your server can run `docker compose pull` without credentials.
   - If you keep the package private, authenticate once on your host with a GitHub Personal Access Token (`read:packages` scope):
     ```bash
     echo "<YOUR_GITHUB_PAT>" | docker login ghcr.io -u <your-github-username> --password-stdin
     ```

---

## Self-Hosting with Docker Compose (Raspberry Pi 2B / Linux)

1. Create a directory on your host (e.g., `~/web-comic`) and create a `docker-compose.yml` file (replacing `<your-github-username>/<your-repo-name>` in **all lowercase**):

   ```yaml
   services:
     web-comic:
       image: ghcr.io/<your-github-username>/<your-repo-name>:latest
       container_name: legend-of-maleu-comic
       restart: unless-stopped
       ports:
         - "8080:80"
       mem_limit: 64m
   ```

2. Pull the prebuilt image and start the container:

   ```bash
   docker compose pull
   docker compose up -d
   ```

3. Verify the container is healthy:

   ```bash
   docker compose ps
   curl http://127.0.0.1:8080/healthz
   ```

### Updating to a New Version

Whenever you push changes to `main` and GitHub Actions finishes building:

```bash
docker compose pull
docker compose up -d
```

---

## Reverse Proxy with Caddy + Cloudflare Tunnel (`cloudflared`)

If you expose services through **Cloudflare Tunnel (`cloudflared`)** into **Caddy** as your reverse proxy, you can serve the comic at a subdomain such as `comic.example.com`.

### Option A: Caddy on Host (or Proxying via Published Port `8080`)

Add the following block to your `Caddyfile`:

```caddyfile
http://comic.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

> **Note:** Prefixing with `http://` tells Caddy to accept plain HTTP traffic from `cloudflared` for this hostname without attempting a Let's Encrypt certificate challenge (Cloudflare already terminates HTTPS at the edge). If you manage TLS internally in Caddy (e.g., DNS-01 challenge), omit `http://`.

### Option B: Caddy & Comic Container on a Shared Docker Network

If Caddy runs in Docker on a shared external network (e.g., `proxy`), you don't need to publish port `8080` to the host:

```yaml
services:
  web-comic:
    image: ghcr.io/<your-github-username>/<your-repo-name>:latest
    container_name: legend-of-maleu-comic
    restart: unless-stopped
    mem_limit: 64m
    networks:
      - proxy

networks:
  proxy:
    external: true
```

Then in your `Caddyfile`:

```caddyfile
http://comic.example.com {
    reverse_proxy legend-of-maleu-comic:80
}
```

Reload Caddy after updating your `Caddyfile`:

```bash
# If Caddy runs via systemd:
sudo systemctl reload caddy

# Or if Caddy runs in Docker:
docker exec -w /etc/caddy <caddy-container-name> caddy reload
```

### Cloudflare Tunnel (`cloudflared`) Route

In **Cloudflare Zero Trust → Networks → Tunnels → Your Tunnel → Public Hostname**:

1. Click **Add a public hostname**.
2. **Subdomain**: `comic` · **Domain**: `example.com`
3. **Service Type**: `HTTP`
4. **URL**:
   - `127.0.0.1:80` (if `cloudflared` and Caddy run on the same host)
   - `<caddy-container-name>:80` (if `cloudflared` and Caddy share a Docker network)
5. Save — Cloudflare automatically creates the DNS `CNAME` record and routes `https://comic.example.com` → `cloudflared` → Caddy → `legend-of-maleu-comic`.

> **Tip:** If your Caddy listens on HTTPS internally instead of HTTP, set Service Type to `HTTPS` and configure **Additional application settings → TLS → Origin Server Name** to `comic.example.com` (or enable *No TLS Verify* if using internal self-signed certs).

---

## Project Structure

```text
├── .github/workflows/
│   └── docker-publish.yml   # Multi-arch GHCR Docker build workflow
├── public/
│   ├── pages/               # Optimized high-resolution comic pages
│   └── thumbs/              # Page & chapter menu thumbnails
├── src/
│   ├── assets/
│   │   ├── Comic1.pdf       # Original downloadable PDF
│   │   └── *.mp3            # Looping background soundtrack (OST)
│   ├── audio.js             # Looping OST player & Web Audio page-turn SFX
│   ├── chapters.js          # Spread mapping & chapter metadata
│   ├── main.js              # PageFlip controller, zoom/pan, keyboard shortcuts
│   └── styles.css           # Theme, book layout, and responsive styles
├── Dockerfile               # Multi-stage BuildKit + nginx:alpine image
├── nginx.conf               # Static hosting & caching configuration
├── docker-compose.yml       # Ready-to-run Compose service
├── index.html               # Application shell
└── vite.config.js           # Vite config with root PDF bundling
```
