const express = require('express');
const prisma = require('../config/prisma');
const { authenticate, requireActive, requireRole } = require('../middleware/auth');

const router = express.Router();

// Public/authenticated list of BCP BSIT subjects
router.get('/', async (req, res) => {
  try {
    const { year_level, semester } = req.query;
    const where = {};
    if (year_level) where.year_level = Number(year_level);
    if (semester) where.semester = Number(semester);

    const subjects = await prisma.subject.findMany({
      where,
      orderBy: [{ year_level: 'asc' }, { semester: 'asc' }, { course_code: 'asc' }],
    });

    return res.status(200).json({ subjects });
  } catch (err) {
    console.error('List subjects error:', err);
    return res.status(500).json({ error: 'Failed to load subjects.' });
  }
});

// Admin-only create subject
router.post('/', authenticate, requireActive, requireRole('admin'), async (req, res) => {
  try {
    const { course_code, subject_name, year_level, semester } = req.body;
    if (!course_code || !subject_name || !year_level || !semester) {
      return res.status(400).json({
        error: 'course_code, subject_name, year_level, and semester are required.',
      });
    }

    const subject = await prisma.subject.create({
      data: {
        course_code: String(course_code).trim().toUpperCase(),
        subject_name: String(subject_name).trim(),
        year_level: Number(year_level),
        semester: Number(semester),
      },
    });

    return res.status(201).json({ subject });
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'Course code already exists.' });
    }
    console.error('Create subject error:', err);
    return res.status(500).json({ error: 'Failed to create subject.' });
  }
});

module.exports = router;
