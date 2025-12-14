# AI Flipbook Generator

Generate animated flipbooks using Black Forest Labs' image generation API on Cloudflare Workers.

## Features

- 🎨 AI-powered image generation using Black Forest Labs models
- 🎬 Automatic frame sequence generation with temporal progression
- ⚡ Serverless deployment on Cloudflare Workers
- 🎮 Interactive flipbook player with speed control
- 📱 Responsive design

## Prerequisites

- Node.js 18+
- Cloudflare account
- Black Forest Labs API key ([Get one here](https://docs.bfl.ml/))

## Setup

1. Install dependencies:

```bash
npm install
```

2. Configure your Black Forest Labs API key:

```bash
npx wrangler secret put BFL_API_KEY
```

When prompted, paste your API key.

3. Update the API endpoint in `wrangler.toml` if needed (default is set to `https://api.bfl.ml`).

## Development

Run the development server:

```bash
npm run dev
```

Visit `http://localhost:8787` to test the application locally.

## Deployment

Deploy to Cloudflare Workers:

```bash
npm run deploy
```

After deployment, your app will be available at `https://flipbook-generator.<your-subdomain>.workers.dev`

## Usage

1. Enter a description of the animation you want to create (e.g., "A butterfly flying through a garden")
2. Configure the number of frames (4-16, default 8)
3. Set image dimensions (default 512x512)
4. Click "Generate Flipbook"
5. Wait for the images to generate (typically 30-60 seconds)
6. Use the player controls to view your flipbook:
   - Play/Pause: Start or stop the animation
   - Previous/Next: Navigate frames manually
   - Speed: Adjust animation speed (50-1000ms per frame)

## How It Works

1. **Prompt Enhancement**: The base prompt is enhanced for each frame with temporal descriptions (beginning, mid, end of motion)
2. **Parallel Generation**: All frames are generated simultaneously using Promise.all for faster results
3. **Frame Sequencing**: Images are ordered and displayed in sequence to create the animation effect
4. **Interactive Playback**: Built-in player allows control over playback speed and frame navigation

## API Integration

The worker integrates with Black Forest Labs API using the following flow:

1. POST request to `/v1/flux-pro-1.1` with prompt and parameters
2. Receive task ID or direct image URL
3. Poll `/v1/get_result` endpoint if needed until image is ready
4. Return image URLs to frontend for display

## Configuration

### Environment Variables

Set in `wrangler.toml`:

- `BFL_API_ENDPOINT`: Black Forest Labs API endpoint (default: `https://api.bfl.ml`)

### Secrets

Set using wrangler CLI:

- `BFL_API_KEY`: Your Black Forest Labs API key

### Customization

Edit `src/index.ts` to customize:

- Frame generation logic (`generateFramePrompts`)
- Temporal descriptions (`getTimeDescription`)
- Image generation parameters (width, height, safety_tolerance)
- Polling timeout and interval

## Troubleshooting

### "API key not configured" error

Make sure you've set your API key:

```bash
npx wrangler secret put BFL_API_KEY
```

### Images not generating

1. Verify your API key is valid
2. Check the API endpoint in `wrangler.toml`
3. Ensure you have API credits remaining
4. Check the browser console and worker logs for errors

### Timeout errors

Increase the polling timeout in `pollForImage()` function if your images take longer to generate.

## License

MIT
