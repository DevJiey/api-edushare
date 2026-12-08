const prisma = require('../config/prisma');
const { RESOURCE_INCLUDE, deleteLocalFile } = require('./resources.controller');

const USER_SELECT = {
  id: true,
  student_no: true,
  full_name: true,
  email: true,
  role: true,
  year_level: true,
  proof_image_url: true,
  status: true,
  created_at: true,
};

async function listUsers(req, res) {
  try {
    const { status, role, search } = req.query;

    const where = {};
    if (status && ['pending', 'active', 'rejected'].includes(status)) {
      where.status = status;
    }
    if (role && ['student', 'instructor', 'admin'].includes(role)) {
      where.role = role;
    }
    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { full_name: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { student_no: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [users, pendingCount, activeCount, rejectedCount] = await Promise.all([
      prisma.user.findMany({
        where,
        select: USER_SELECT,
        orderBy: { created_at: 'desc' },
      }),
      prisma.user.count({ where: { status: 'pending' } }),
      prisma.user.count({ where: { status: 'active' } }),
      prisma.user.count({ where: { status: 'rejected' } }),
    ]);

    return res.status(200).json({
      users,
      counts: {
        pending: pendingCount,
        active: activeCount,
        rejected: rejectedCount,
        total: pendingCount + activeCount + rejectedCount,
      },
    });
  } catch (err) {
    console.error('Admin listUsers error:', err);
    return res.status(500).json({ error: 'Failed to retrieve users.' });
  }
}

async function updateUserStatus(req, res) {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!['active', 'rejected', 'pending'].includes(status)) {
      return res.status(400).json({
        error: 'Invalid status. Must be one of: active, rejected, pending.',
      });
    }

    if (id === req.user.id && status !== 'active') {
      return res.status(400).json({
        error: 'You cannot deactivate or reject your own administrator account.',
      });
    }

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const updated = await prisma.user.update({
      where: { id },
      data: { status },
      select: USER_SELECT,
    });

    return res.status(200).json({
      message: `User ${updated.full_name} status updated to ${status}.`,
      user: updated,
    });
  } catch (err) {
    console.error('Admin updateUserStatus error:', err);
    return res.status(500).json({ error: 'Failed to update user status.' });
  }
}

async function getAdminStats(_req, res) {
  try {
    const [
      pendingUsers,
      activeStudents,
      instructors,
      subjects,
      tags,
      approvedResources,
      verifiedResources,
      pendingResources,
      openReports,
      totalUpvotes,
      downloadAgg,
      allApprovedWithYear,
      topResources,
    ] = await Promise.all([
      prisma.user.count({ where: { status: 'pending' } }),
      prisma.user.count({ where: { role: 'student', status: 'active' } }),
      prisma.user.count({ where: { role: 'instructor', status: 'active' } }),
      prisma.subject.count(),
      prisma.tag.count(),
      prisma.resource.count({ where: { status: 'approved' } }),
      prisma.resource.count({ where: { status: 'approved', is_verified_instructor: true } }),
      prisma.resource.count({ where: { status: 'pending' } }),
      prisma.report.count({ where: { status: 'open' } }),
      prisma.upvote.count(),
      prisma.resource.aggregate({
        where: { status: 'approved' },
        _sum: { download_count: true },
      }),
      prisma.resource.findMany({
        where: { status: 'approved' },
        select: { subject: { select: { year_level: true } } },
      }),
      prisma.resource.findMany({
        where: { status: 'approved' },
        include: RESOURCE_INCLUDE,
        orderBy: [{ download_count: 'desc' }, { upvotes: { _count: 'desc' } }],
        take: 5,
      }),
    ]);

    const yearCounts = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (const r of allApprovedWithYear) {
      const yl = r.subject?.year_level;
      if (yl && yearCounts[yl] !== undefined) yearCounts[yl] += 1;
    }

    const totalDownloads = downloadAgg._sum.download_count || 0;
    const verifiedRatePercent =
      approvedResources > 0 ? Math.round((verifiedResources / approvedResources) * 100) : 0;

    return res.status(200).json({
      stats: {
        pendingUsers,
        activeStudents,
        instructors,
        subjects,
        tags,
        approvedResources,
        verifiedResources,
        verifiedRatePercent,
        pendingResources,
        openReports,
        totalDownloads,
        totalUpvotes,
        byYearLevel: [1, 2, 3, 4].map((year) => ({ year, count: yearCounts[year] })),
        topResources: topResources.map((r) => ({
          id: r.id,
          title: r.title,
          course_code: r.subject?.course_code,
          is_verified_instructor: r.is_verified_instructor,
          download_count: r.download_count,
          upvote_count: r._count?.upvotes ?? 0,
        })),
      },
    });
  } catch (err) {
    console.error('Admin stats error:', err);
    return res.status(500).json({ error: 'Failed to load admin statistics.' });
  }
}

async function listAdminResources(req, res) {
  try {
    const { status, subject_id, search } = req.query;
    const where = {};

    if (status && ['pending', 'approved', 'rejected'].includes(status)) {
      where.status = status;
    }
    if (subject_id) {
      where.subject_id = Number(subject_id);
    }
    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        { uploader: { full_name: { contains: q, mode: 'insensitive' } } },
        { subject: { course_code: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const [resources, pendingCount, approvedCount, rejectedCount] = await Promise.all([
      prisma.resource.findMany({
        where,
        include: RESOURCE_INCLUDE,
        orderBy: { created_at: 'desc' },
      }),
      prisma.resource.count({ where: { status: 'pending' } }),
      prisma.resource.count({ where: { status: 'approved' } }),
      prisma.resource.count({ where: { status: 'rejected' } }),
    ]);

    return res.status(200).json({
      resources,
      counts: {
        pending: pendingCount,
        approved: approvedCount,
        rejected: rejectedCount,
        total: pendingCount + approvedCount + rejectedCount,
      },
    });
  } catch (err) {
    console.error('Admin listAdminResources error:', err);
    return res.status(500).json({ error: 'Failed to load moderation queue.' });
  }
}

async function updateResourceStatus(req, res) {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!['approved', 'rejected', 'pending'].includes(status)) {
      return res.status(400).json({
        error: 'Invalid status. Must be one of: approved, rejected, pending.',
      });
    }

    const existing = await prisma.resource.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Resource not found.' });
    }

    const updated = await prisma.resource.update({
      where: { id },
      data: { status },
      include: RESOURCE_INCLUDE,
    });

    return res.status(200).json({
      message: `Resource "${updated.title}" has been ${status}.`,
      resource: updated,
    });
  } catch (err) {
    console.error('Admin updateResourceStatus error:', err);
    return res.status(500).json({ error: 'Failed to update resource status.' });
  }
}

async function deleteAdminResource(req, res) {
  try {
    const { id } = req.params;
    const existing = await prisma.resource.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Resource not found.' });
    }

    await prisma.resource.delete({ where: { id } });
    await deleteLocalFile(existing.file_url);

    return res.status(200).json({
      message: `Resource "${existing.title}" permanently removed.`,
    });
  } catch (err) {
    console.error('Admin deleteAdminResource error:', err);
    return res.status(500).json({ error: 'Failed to remove resource.' });
  }
}

async function listAdminReports(req, res) {
  try {
    const { status } = req.query;
    const where = {};
    if (status && ['open', 'resolved', 'dismissed'].includes(status)) {
      where.status = status;
    }

    const [reports, openCount, resolvedCount, dismissedCount] = await Promise.all([
      prisma.report.findMany({
        where,
        include: {
          resource: {
            include: {
              subject: true,
              uploader: { select: { id: true, full_name: true, role: true } },
            },
          },
          reporter: {
            select: { id: true, student_no: true, full_name: true, role: true },
          },
        },
        orderBy: { created_at: 'desc' },
      }),
      prisma.report.count({ where: { status: 'open' } }),
      prisma.report.count({ where: { status: 'resolved' } }),
      prisma.report.count({ where: { status: 'dismissed' } }),
    ]);

    return res.status(200).json({
      reports,
      counts: {
        open: openCount,
        resolved: resolvedCount,
        dismissed: dismissedCount,
        total: openCount + resolvedCount + dismissedCount,
      },
    });
  } catch (err) {
    console.error('Admin listAdminReports error:', err);
    return res.status(500).json({ error: 'Failed to load reports.' });
  }
}

async function resolveAdminReport(req, res) {
  try {
    const { id } = req.params;
    const { status, takedown_resource } = req.body;

    if (!['open', 'resolved', 'dismissed'].includes(status)) {
      return res.status(400).json({
        error: 'Invalid report status. Must be one of: open, resolved, dismissed.',
      });
    }

    const existing = await prisma.report.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Report not found.' });
    }

    const updatedReport = await prisma.report.update({
      where: { id },
      data: { status },
    });

    if (takedown_resource && status === 'resolved') {
      await prisma.resource.update({
        where: { id: existing.resource_id },
        data: { status: 'rejected' },
      });
    }

    return res.status(200).json({
      message:
        takedown_resource && status === 'resolved'
          ? 'Report resolved and flagged resource taken down from public library.'
          : `Report marked as ${status}.`,
      report: updatedReport,
    });
  } catch (err) {
    console.error('Admin resolveAdminReport error:', err);
    return res.status(500).json({ error: 'Failed to update report.' });
  }
}

module.exports = {
  listUsers,
  updateUserStatus,
  getAdminStats,
  listAdminResources,
  updateResourceStatus,
  deleteAdminResource,
  listAdminReports,
  resolveAdminReport,
};
