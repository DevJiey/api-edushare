const express = require('express');
const prisma = require('../config/prisma');
const { authenticate, requireActive, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', async (_req, res) => {
  try {
    const tags = await prisma.tag.findMany({
      orderBy: { tag_name: 'asc' },
    });
    return res.status(200).json({ tags });
  } catch (err) {
    console.error('List tags error:', err);
    return res.status(500).json({ error: 'Failed to load tags.' });
  }
});

router.post('/', authenticate, requireActive, requireRole('admin'), async (req, res) => {
  try {
    const { tag_name } = req.body;
    if (!tag_name || !String(tag_name).trim()) {
      return res.status(400).json({ error: 'tag_name is required.' });
    }

    const tag = await prisma.tag.create({
      data: { tag_name: String(tag_name).trim() },
    });

    return res.status(201).json({ tag });
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'Tag already exists.' });
    }
    console.error('Create tag error:', err);
    return res.status(500).json({ error: 'Failed to create tag.' });
  }
});

module.exports = router;
