const express = require('express');
const { generateReply } = require('../ai/google-ai');

const router = express.Router();
const MAX_MESSAGES = 20;
const MAX_MESSAGE_LENGTH = 4000;
const styles = new Set(['balanced', 'concise', 'detailed']);

router.post('/', async (req, res, next) => {
  const { messages, style = 'balanced' } = req.body || {};
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGES) {
    return res.status(400).json({ error: `Send between 1 and ${MAX_MESSAGES} messages.` });
  }
  if (!styles.has(style)) {
    return res.status(400).json({ error: 'Choose a valid response style.' });
  }
  const validMessages = messages.every((message) =>
    message &&
    (message.role === 'user' || message.role === 'model') &&
    typeof message.text === 'string' &&
    message.text.trim().length > 0 &&
    message.text.length <= MAX_MESSAGE_LENGTH,
  );
  if (!validMessages || messages[messages.length - 1].role !== 'user') {
    return res.status(400).json({ error: 'Messages must contain valid user and assistant text, ending with your message.' });
  }

  try {
    const response = await generateReply(messages, style);
    return res.json({ response });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
