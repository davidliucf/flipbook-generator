interface Env {
  AI: Ai; // Cloudflare Workers AI binding
}

interface FlipbookRequest {
  prompt: string;
  frames: number;
  width?: number;
  height?: number;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Serve the main HTML page
    if (url.pathname === '/' && request.method === 'GET') {
      return new Response(getHTML(), {
        headers: { 'Content-Type': 'text/html' },
      });
    }

    // API endpoint to generate flipbook
    if (url.pathname === '/api/generate' && request.method === 'POST') {
      try {
        const body = await request.json() as FlipbookRequest;
        const { prompt, frames = 8, width = 512, height = 512 } = body;

        if (!prompt) {
          return new Response(JSON.stringify({ error: 'Prompt is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        if (!env.AI) {
          return new Response(JSON.stringify({ error: 'AI binding not configured' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        // Generate prompts for each frame
        const framePrompts = generateFramePrompts(prompt, frames);

        // Generate images for each frame sequentially, using previous frame as input
        console.log(`Starting generation of ${frames} frames sequentially...`);
        const images = [];
        let previousImageBase64: string | undefined = undefined;

        for (let i = 0; i < framePrompts.length; i++) {
          console.log(`\n=== Generating frame ${i + 1}/${frames} ===`);
          const image = await generateImage(
            framePrompts[i],
            width,
            height,
            env,
            i,
            frames,
            previousImageBase64
          );
          images.push(image);

          // Extract base64 from data URL for next iteration
          previousImageBase64 = image.url.replace(/^data:image\/jpeg;base64,/, '');

          console.log(`Frame ${i + 1}/${frames} completed successfully`);
        }

        console.log(`All ${frames} frames generated successfully!`);

        return new Response(JSON.stringify({ images }), {
          headers: { 'Content-Type': 'application/json' },
        });
      } catch (error) {
        console.error('Error generating flipbook:', error);
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        return new Response(
          JSON.stringify({ error: 'Failed to generate flipbook', details: errorMessage }),
          { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
      }
    }

    return new Response('Not Found', { status: 404 });
  },
};

function generateFramePrompts(basePrompt: string, frames: number): string[] {
  const prompts: string[] = [];

  // Add consistency instructions to the base prompt
  const consistencyInstructions = "Maintain exact same composition, camera angle, lighting, color palette, art style, and visual elements throughout. Only animate the subject's motion smoothly.";

  for (let i = 0; i < frames; i++) {
    const progress = i / (frames - 1);

    // Add temporal progression to each frame
    const timeDescription = getTimeDescription(progress);

    // Build the frame prompt with strong consistency emphasis
    let framePrompt = `${basePrompt}. ${consistencyInstructions} ${timeDescription}. Animation frame ${i + 1} of ${frames}. Smooth motion transition, keep all visual elements consistent.`;

    prompts.push(framePrompt);
  }

  return prompts;
}

function getTimeDescription(progress: number): string {
  if (progress < 0.2) return 'beginning of motion, starting position';
  if (progress < 0.4) return 'early motion, gaining momentum';
  if (progress < 0.6) return 'mid motion, peak action';
  if (progress < 0.8) return 'late motion, decelerating';
  return 'end of motion, final position';
}

async function generateImage(
  prompt: string,
  width: number,
  height: number,
  env: Env,
  frameIndex: number,
  totalFrames: number,
  previousImageBase64?: string
): Promise<{ url: string; prompt: string; index: number }> {
  try {
    console.log(`Generating frame ${frameIndex + 1}/${totalFrames} with Workers AI`);
    console.log(`Prompt: ${prompt.substring(0, 50)}...`);

    // Create FormData with the image generation parameters
    const form = new FormData();
    form.append('prompt', prompt);
    form.append('width', width.toString());
    form.append('height', height.toString());

    // If we have a previous image, use it as input for consistency
    if (previousImageBase64) {
      console.log('Using previous frame as input image for consistency');
      form.append('input_image', previousImageBase64);
    }

    // Create a dummy request to get the multipart form stream
    // This is a temporary hack required by Workers AI
    const formRequest = new Request('http://dummy', {
      method: 'POST',
      body: form
    });
    const formStream = formRequest.body;
    const formContentType = formRequest.headers.get('content-type') || 'multipart/form-data';

    // Use Cloudflare Workers AI to generate the image
    const response = await env.AI.run("@cf/black-forest-labs/flux-2-dev", {
      multipart: {
        body: formStream,
        contentType: formContentType
      }
    });

    console.log('Workers AI response received');

    // Workers AI returns an object with an 'image' property containing base64 data
    const imageData = (response as any).image;

    if (!imageData) {
      throw new Error('No image data in response');
    }

    // The image data is already base64 encoded
    const dataUrl = `data:image/jpeg;base64,${imageData}`;
    console.log('Image received, base64 length:', imageData.length);

    console.log(`Frame ${frameIndex + 1}/${totalFrames} generated successfully`);

    return {
      url: dataUrl,
      prompt,
      index: frameIndex,
    };
  } catch (error) {
    console.error(`Error generating frame ${frameIndex}:`, error);

    // Check if it's a content moderation error
    if (error instanceof Error && error.message.includes('3030')) {
      throw new Error('Prompt was flagged by content moderation. Please try a different description.');
    }

    throw error;
  }
}

function getHTML(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AI Flipbook Generator</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      min-height: 100vh;
      display: flex;
      justify-content: center;
      align-items: center;
      padding: 20px;
    }

    .container {
      background: white;
      border-radius: 20px;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
      padding: 40px;
      max-width: 800px;
      width: 100%;
    }

    h1 {
      color: #333;
      margin-bottom: 10px;
      font-size: 2.5em;
      text-align: center;
    }

    .subtitle {
      color: #666;
      text-align: center;
      margin-bottom: 30px;
      font-size: 1.1em;
    }

    .form-group {
      margin-bottom: 20px;
    }

    label {
      display: block;
      margin-bottom: 8px;
      color: #333;
      font-weight: 600;
    }

    input[type="text"],
    input[type="number"] {
      width: 100%;
      padding: 12px;
      border: 2px solid #e0e0e0;
      border-radius: 8px;
      font-size: 16px;
      transition: border-color 0.3s;
    }

    input[type="text"]:focus,
    input[type="number"]:focus {
      outline: none;
      border-color: #667eea;
    }

    .controls {
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 15px;
      margin-bottom: 20px;
    }

    button {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      border: none;
      padding: 15px 30px;
      border-radius: 8px;
      font-size: 16px;
      font-weight: 600;
      cursor: pointer;
      transition: transform 0.2s, box-shadow 0.2s;
      width: 100%;
    }

    button:hover {
      transform: translateY(-2px);
      box-shadow: 0 5px 15px rgba(102, 126, 234, 0.4);
    }

    button:active {
      transform: translateY(0);
    }

    button:disabled {
      background: #ccc;
      cursor: not-allowed;
      transform: none;
    }

    .loading {
      text-align: center;
      margin: 20px 0;
      color: #667eea;
      font-weight: 600;
    }

    .spinner {
      border: 3px solid #f3f3f3;
      border-top: 3px solid #667eea;
      border-radius: 50%;
      width: 40px;
      height: 40px;
      animation: spin 1s linear infinite;
      margin: 20px auto;
    }

    @keyframes spin {
      0% { transform: rotate(0deg); }
      100% { transform: rotate(360deg); }
    }

    .flipbook-container {
      margin-top: 30px;
      text-align: center;
    }

    .flipbook-display {
      background: #f5f5f5;
      border-radius: 12px;
      padding: 20px;
      min-height: 400px;
      display: flex;
      justify-content: center;
      align-items: center;
      position: relative;
    }

    .flipbook-display img {
      max-width: 100%;
      max-height: 500px;
      border-radius: 8px;
      box-shadow: 0 5px 15px rgba(0, 0, 0, 0.2);
    }

    .flipbook-controls {
      margin-top: 20px;
      display: flex;
      gap: 10px;
      justify-content: center;
      align-items: center;
    }

    .flipbook-controls button {
      width: auto;
      padding: 10px 20px;
    }

    .frame-info {
      color: #666;
      margin-top: 10px;
      font-weight: 600;
    }

    .speed-control {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .speed-control input[type="range"] {
      width: 150px;
    }

    .error {
      background: #fee;
      border: 2px solid #fcc;
      color: #c33;
      padding: 15px;
      border-radius: 8px;
      margin: 20px 0;
    }

    .hidden {
      display: none;
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>🎬 AI Flipbook Generator</h1>
    <p class="subtitle">Create animated flipbooks with AI-generated images</p>

    <form id="generateForm">
      <div class="form-group">
        <label for="prompt">Describe your flipbook animation:</label>
        <input
          type="text"
          id="prompt"
          placeholder="e.g., A cat jumping through the air, a flower blooming, a paper airplane flying"
          required
        />
      </div>

      <div class="controls">
        <div class="form-group">
          <label for="frames">Frames:</label>
          <input type="number" id="frames" value="8" min="4" max="16" />
        </div>

        <div class="form-group">
          <label for="width">Width:</label>
          <input type="number" id="width" value="512" min="256" max="1024" step="64" />
        </div>

        <div class="form-group">
          <label for="height">Height:</label>
          <input type="number" id="height" value="512" min="256" max="1024" step="64" />
        </div>
      </div>

      <button type="submit" id="generateBtn">Generate Flipbook</button>
    </form>

    <div id="loading" class="loading hidden">
      <div class="spinner"></div>
      <p>Generating your flipbook... This may take a minute.</p>
    </div>

    <div id="error" class="error hidden"></div>

    <div id="flipbookContainer" class="flipbook-container hidden">
      <div class="flipbook-display">
        <img id="flipbookImage" src="" alt="Flipbook frame" />
      </div>

      <div class="frame-info" id="frameInfo">Frame 1 of 8</div>

      <div class="flipbook-controls">
        <button id="playBtn">▶️ Play</button>
        <button id="pauseBtn" class="hidden">⏸️ Pause</button>
        <button id="prevBtn">⏮️ Previous</button>
        <button id="nextBtn">⏭️ Next</button>

        <div class="speed-control">
          <label for="speed">Speed:</label>
          <input type="range" id="speed" min="50" max="1000" value="200" step="50" />
          <span id="speedValue">200ms</span>
        </div>
      </div>
    </div>
  </div>

  <script>
    let flipbookImages = [];
    let currentFrame = 0;
    let isPlaying = false;
    let playInterval = null;
    let playSpeed = 200;

    const form = document.getElementById('generateForm');
    const loading = document.getElementById('loading');
    const error = document.getElementById('error');
    const flipbookContainer = document.getElementById('flipbookContainer');
    const flipbookImage = document.getElementById('flipbookImage');
    const frameInfo = document.getElementById('frameInfo');
    const playBtn = document.getElementById('playBtn');
    const pauseBtn = document.getElementById('pauseBtn');
    const prevBtn = document.getElementById('prevBtn');
    const nextBtn = document.getElementById('nextBtn');
    const speedInput = document.getElementById('speed');
    const speedValue = document.getElementById('speedValue');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();

      const prompt = document.getElementById('prompt').value;
      const frames = parseInt(document.getElementById('frames').value);
      const width = parseInt(document.getElementById('width').value);
      const height = parseInt(document.getElementById('height').value);

      loading.classList.remove('hidden');
      error.classList.add('hidden');
      flipbookContainer.classList.add('hidden');
      document.getElementById('generateBtn').disabled = true;

      try {
        const response = await fetch('/api/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, frames, width, height }),
        });

        if (!response.ok) {
          throw new Error('Failed to generate flipbook');
        }

        const data = await response.json();
        flipbookImages = data.images.sort((a, b) => a.index - b.index);
        currentFrame = 0;

        displayFrame(currentFrame);
        flipbookContainer.classList.remove('hidden');
      } catch (err) {
        error.textContent = 'Error: ' + err.message;
        error.classList.remove('hidden');
      } finally {
        loading.classList.add('hidden');
        document.getElementById('generateBtn').disabled = false;
      }
    });

    function displayFrame(index) {
      if (flipbookImages.length === 0) return;

      flipbookImage.src = flipbookImages[index].url;
      frameInfo.textContent = \`Frame \${index + 1} of \${flipbookImages.length}\`;
    }

    playBtn.addEventListener('click', () => {
      if (flipbookImages.length === 0) return;

      isPlaying = true;
      playBtn.classList.add('hidden');
      pauseBtn.classList.remove('hidden');

      playInterval = setInterval(() => {
        currentFrame = (currentFrame + 1) % flipbookImages.length;
        displayFrame(currentFrame);
      }, playSpeed);
    });

    pauseBtn.addEventListener('click', () => {
      isPlaying = false;
      pauseBtn.classList.add('hidden');
      playBtn.classList.remove('hidden');
      clearInterval(playInterval);
    });

    prevBtn.addEventListener('click', () => {
      if (flipbookImages.length === 0) return;
      currentFrame = (currentFrame - 1 + flipbookImages.length) % flipbookImages.length;
      displayFrame(currentFrame);
    });

    nextBtn.addEventListener('click', () => {
      if (flipbookImages.length === 0) return;
      currentFrame = (currentFrame + 1) % flipbookImages.length;
      displayFrame(currentFrame);
    });

    speedInput.addEventListener('input', (e) => {
      playSpeed = parseInt(e.target.value);
      speedValue.textContent = playSpeed + 'ms';

      if (isPlaying) {
        clearInterval(playInterval);
        playInterval = setInterval(() => {
          currentFrame = (currentFrame + 1) % flipbookImages.length;
          displayFrame(currentFrame);
        }, playSpeed);
      }
    });
  </script>
</body>
</html>`;
}
