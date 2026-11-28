const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

async function generateReply(messages, style) {
  // Add GOOGLE_AI_API_KEY as a server environment variable (Render Dashboard > Environment).
  // For local development, set it in .env; never put the key in client-side code.
  const apiKey = process.env.GOOGLE_AI_API_KEY;
  if (!apiKey) {
    const error = new Error('The AI service is not configured. Add GOOGLE_AI_API_KEY to the server environment.');
    error.status = 503;
    throw error;
  }

  const styleInstructions = {
    balanced: 'Be clear, warm, and useful. Explain enough to make the answer actionable.',
    concise: 'Be concise and direct. Prefer short answers unless detail is essential.',
    detailed: 'Be thoughtful and thorough. Use structure and examples when they improve clarity.',
  };
  const contents = messages.map(({ role, text }) => ({
    role,
    parts: [{ text }],
  }));
  const url = new URL(`${API_BASE}/${encodeURIComponent(MODEL)}:generateContent`);
  url.searchParams.set('key', apiKey);

  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: `You are Noir, a thoughtful and helpful AI assistant. ${styleInstructions[style]}` }],
        },
        contents,
        generationConfig: { maxOutputTokens: 2048, temperature: 0.7 },
      }),
    });
  } catch (cause) {
    const error = new Error(cause?.name === 'TimeoutError'
      ? 'The AI service took too long to respond. Please try again.'
      : 'Could not reach the AI service. Please try again shortly.');
    error.status = 504;
    throw error;
  }

  if (!response.ok) {
    const messages = {
      400: 'Gemini rejected the request. Check that the API key and model configuration are correct.',
      401: 'Gemini rejected the API key. Verify GOOGLE_AI_API_KEY in your server environment.',
      403: 'Gemini denied access. Check the API key restrictions and Generative Language API access.',
      404: 'The configured Gemini model was not found. Check GEMINI_MODEL in your server environment.',
      429: 'The AI service is busy right now. Please try again shortly.',
    };
    const error = new Error(messages[response.status] || `Gemini returned HTTP ${response.status}. Please try again later.`);
    error.status = response.status === 429 ? 429 : 502;
    console.error(`Gemini API request failed with HTTP ${response.status}.`);
    throw error;
  }

  const data = await response.json();
  const answer = data?.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || '')
    .join('')
    .trim();
  if (!answer) {
    const error = new Error('The AI service returned no answer. Please try again.');
    error.status = 502;
    throw error;
  }
  return answer;
}

module.exports = { generateReply };
