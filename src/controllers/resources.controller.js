const fs = require('fs');
const path = require('path');
const prisma = require('../config/prisma');

const RESOURCE_INCLUDE = {
  subject: true,
  uploader: {
    select: {
      id: true,
      student_no: true,
      full_name: true,
      role: true,
      year_level: true,
    },
  },
  verifier: {
    select: {
      id: true,
      full_name: true,
      role: true,
    },
  },
  resource_tags: {
    include: { tag: true },
  },
  _count: {
    select: { upvotes: true, reports: true },
  },
};

function parseTagIds(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0);
      }
    } catch {
      return trimmed
        .split(',')
        .map((v) => Number(v.trim()))
        .filter((n) => Number.isInteger(n) && n > 0);
    }
  }
  return [];
}

async function listApprovedResources(req, res) {
  try {
    const { subject_id, year_level, tag_id, verified_only, search, sort } = req.query;

    const where = { status: 'approved' };

    if (subject_id) {
      where.subject_id = Number(subject_id);
    }
    if (year_level) {
      where.subject = { year_level: Number(year_level) };
    }
    if (tag_id) {
      where.resource_tags = { some: { tag_id: Number(tag_id) } };
    }
    if (verified_only === 'true') {
      where.is_verified_instructor = true;
    }
    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        { subject: { course_code: { contains: q, mode: 'insensitive' } } },
        { subject: { subject_name: { contains: q, mode: 'insensitive' } } },
        {
          resource_tags: {
            some: { tag: { tag_name: { contains: q, mode: 'insensitive' } } },
          },
        },
      ];
    }

    let orderBy = [{ is_verified_instructor: 'desc' }, { created_at: 'desc' }];
    if (sort === 'popular') {
      orderBy = [{ upvotes: { _count: 'desc' } }, { created_at: 'desc' }];
    } else if (sort === 'downloads') {
      orderBy = [{ download_count: 'desc' }, { created_at: 'desc' }];
    } else if (sort === 'newest') {
      orderBy = [{ created_at: 'desc' }];
    }

    const resources = await prisma.resource.findMany({
      where,
      include: RESOURCE_INCLUDE,
      orderBy,
    });

    let upvotedSet = new Set();
    if (req.user?.id && resources.length > 0) {
      const userUpvotes = await prisma.upvote.findMany({
        where: {
          user_id: req.user.id,
          resource_id: { in: resources.map((r) => r.id) },
        },
        select: { resource_id: true },
      });
      upvotedSet = new Set(userUpvotes.map((u) => u.resource_id));
    }

    const enriched = resources.map((r) => ({
      ...r,
      upvote_count: r._count?.upvotes ?? 0,
      user_upvoted: upvotedSet.has(r.id),
    }));

    return res.status(200).json({ resources: enriched });
  } catch (err) {
    console.error('List resources error:', err);
    return res.status(500).json({ error: 'Failed to load resources.' });
  }
}

async function listMyResources(req, res) {
  try {
    const resources = await prisma.resource.findMany({
      where: { uploader_id: req.user.id },
      include: RESOURCE_INCLUDE,
      orderBy: { created_at: 'desc' },
    });

    return res.status(200).json({ resources });
  } catch (err) {
    console.error('List my resources error:', err);
    return res.status(500).json({ error: 'Failed to load your submissions.' });
  }
}

async function createResource(req, res) {
  try {
    const {
      title,
      description,
      subject_id,
      resource_type,
      tag_ids,
      copyright_certified,
    } = req.body;

    const isCertified =
      copyright_certified === true ||
      copyright_certified === 'true' ||
      copyright_certified === '1';

    if (!isCertified) {
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(400).json({
        error:
          'You must certify that this upload is your original work or an Open Educational Resource (OER) and does not infringe copyright.',
      });
    }

    if (!title || !description || !subject_id || !resource_type) {
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(400).json({
        error: 'Required fields: title, description, subject_id, and resource_type.',
      });
    }

    if (!req.file) {
      return res.status(400).json({
        error: 'Please attach a study material file (PDF, DOCX, or ZIP, max 15 MB).',
      });
    }

    const parsedSubjectId = Number(subject_id);
    const subject = await prisma.subject.findUnique({ where: { id: parsedSubjectId } });
    if (!subject) {
      fs.unlink(req.file.path, () => {});
      return res.status(404).json({ error: 'Selected BCP BSIT subject does not exist.' });
    }

    const validTypes = ['reviewer', 'cheatsheet', 'code_snippet', 'lab_guide', 'oer_guide'];
    const normalizedType = String(resource_type).trim().toLowerCase();
    if (!validTypes.includes(normalizedType)) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({
        error: `Invalid resource_type. Must be one of: ${validTypes.join(', ')}.`,
      });
    }

    const parsedTagIds = [...new Set(parseTagIds(tag_ids))];

    const isDirectPublish = req.user.role === 'instructor' || req.user.role === 'admin';
    const isInstructor = req.user.role === 'instructor';

    const file_url = `/uploads/resources/${req.file.filename}`;

    const resource = await prisma.resource.create({
      data: {
        uploader_id: req.user.id,
        subject_id: parsedSubjectId,
        title: String(title).trim().slice(0, 180),
        description: String(description).trim(),
        resource_type: normalizedType,
        file_url,
        status: isDirectPublish ? 'approved' : 'pending',
        is_verified_instructor: isInstructor,
        verified_by: isInstructor ? req.user.id : null,
        resource_tags:
          parsedTagIds.length > 0
            ? {
                create: parsedTagIds.map((tag_id) => ({ tag_id })),
              }
            : undefined,
      },
      include: RESOURCE_INCLUDE,
    });

    const message = isDirectPublish
      ? 'Resource published immediately to the EduShare library!'
      : 'Resource submitted! It is now in the Admin Moderation Queue and will appear in the library once approved.';

    return res.status(201).json({ message, resource });
  } catch (err) {
    if (req.file) fs.unlink(req.file.path, () => {});
    console.error('Create resource error:', err);
    return res.status(500).json({ error: 'Failed to upload resource.' });
  }
}

// Sprint 3: Toggle Upvote (Composite PK prevents duplicate upvotes)
async function toggleUpvote(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const resource = await prisma.resource.findUnique({ where: { id } });
    if (!resource || resource.status !== 'approved') {
      return res.status(404).json({ error: 'Approved resource not found.' });
    }

    const compositeKey = { user_id: userId, resource_id: id };
    const existing = await prisma.upvote.findUnique({
      where: { user_id_resource_id: compositeKey },
    });

    let upvoted;
    if (existing) {
      await prisma.upvote.delete({
        where: { user_id_resource_id: compositeKey },
      });
      upvoted = false;
    } else {
      await prisma.upvote.create({
        data: compositeKey,
      });
      upvoted = true;
    }

    const upvote_count = await prisma.upvote.count({
      where: { resource_id: id },
    });

    return res.status(200).json({
      upvoted,
      upvote_count,
      resource_id: id,
    });
  } catch (err) {
    console.error('Toggle upvote error:', err);
    return res.status(500).json({ error: 'Failed to update upvote.' });
  }
}

// Sprint 3: Single-click Offline File Download with Content-Disposition: attachment
async function downloadResource(req, res) {
  try {
    const { id } = req.params;
    const resource = await prisma.resource.findUnique({
      where: { id },
      include: { subject: true },
    });

    if (!resource) {
      return res.status(404).json({ error: 'Resource not found.' });
    }

    if (
      resource.status !== 'approved' &&
      req.user?.role !== 'admin' &&
      req.user?.id !== resource.uploader_id
    ) {
      return res.status(403).json({ error: 'This resource is not publicly available.' });
    }

    if (!resource.file_url || !resource.file_url.startsWith('/uploads/')) {
      return res.status(404).json({ error: 'No local file attached to this resource.' });
    }

    const bundledPath = path.join(__dirname, '../..', resource.file_url);
    const tmpPath = path.join('/tmp/edushare-uploads', resource.file_url.replace(/^\/uploads\//, ''));
    const fullPath = fs.existsSync(tmpPath) ? tmpPath : bundledPath;

    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'File no longer exists on server.' });
    }

    await prisma.resource.update({
      where: { id },
      data: { download_count: { increment: 1 } },
    });

    const ext = path.extname(fullPath);
    const safeTitle = `${resource.subject?.course_code || 'EduShare'}-${resource.title}`
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 80);
    const downloadName = `${safeTitle}${ext}`;

    return res.download(fullPath, downloadName);
  } catch (err) {
    console.error('Download resource error:', err);
    return res.status(500).json({ error: 'Failed to download file.' });
  }
}

async function deleteLocalFile(fileUrl) {
  if (!fileUrl || !fileUrl.startsWith('/uploads/')) return;
  const fullPath = path.join(__dirname, '../..', fileUrl);
  fs.unlink(fullPath, () => {});
}

// Sprint 4: Instructor Verification Badge Toggle (Instructor role only)
async function toggleInstructorVerify(req, res) {
  try {
    const { id } = req.params;
    const resource = await prisma.resource.findUnique({ where: { id } });

    if (!resource) {
      return res.status(404).json({ error: 'Resource not found.' });
    }
    if (resource.status !== 'approved') {
      return res.status(400).json({
        error: 'Only approved resources can be granted the Verified by Instructor badge.',
      });
    }

    const nextVerified = !resource.is_verified_instructor;
    const updated = await prisma.resource.update({
      where: { id },
      data: {
        is_verified_instructor: nextVerified,
        verified_by: nextVerified ? req.user.id : null,
      },
      include: RESOURCE_INCLUDE,
    });

    return res.status(200).json({
      message: nextVerified
        ? `Granted "Verified by Instructor" badge to "${updated.title}".`
        : `Revoked "Verified by Instructor" badge from "${updated.title}".`,
      resource: {
        ...updated,
        upvote_count: updated._count?.upvotes ?? 0,
      },
    });
  } catch (err) {
    console.error('Toggle instructor verify error:', err);
    return res.status(500).json({ error: 'Failed to update instructor verification badge.' });
  }
}

// Sprint 4: Flag / Report Content (copyright, inaccurate, spam)
async function reportResource(req, res) {
  try {
    const { id } = req.params;
    const { reason, details } = req.body;

    if (!['copyright', 'inaccurate', 'spam'].includes(reason)) {
      return res.status(400).json({
        error: 'Invalid reason. Must be one of: copyright, inaccurate, spam.',
      });
    }

    if (!details || String(details).trim().length < 5) {
      return res.status(400).json({
        error: 'Please provide brief details (at least 5 characters) explaining the issue.',
      });
    }

    const resource = await prisma.resource.findUnique({ where: { id } });
    if (!resource) {
      return res.status(404).json({ error: 'Resource not found.' });
    }

    const report = await prisma.report.create({
      data: {
        resource_id: id,
        reporter_id: req.user.id,
        reason,
        details: String(details).trim(),
        status: 'open',
      },
    });

    return res.status(201).json({
      message: 'Report submitted. Our BSIT moderators will review this resource shortly.',
      report,
    });
  } catch (err) {
    console.error('Report resource error:', err);
    return res.status(500).json({ error: 'Failed to submit report.' });
  }
}

module.exports = {
  RESOURCE_INCLUDE,
  listApprovedResources,
  listMyResources,
  createResource,
  toggleUpvote,
  downloadResource,
  toggleInstructorVerify,
  reportResource,
  deleteLocalFile,
};
