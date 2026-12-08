const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const { generateReviewerPdf } = require('./pdfGenerator');
const { INITIAL_BSIT_RESOURCES } = require('./reviewerData');

const prisma = new PrismaClient();
const RESOURCES_DIR = path.join(__dirname, '../uploads/resources');

const BCP_BSIT_SUBJECTS = [
  // 1st Year
  { course_code: 'CC101', subject_name: 'Introduction to Computing', year_level: 1, semester: 1 },
  { course_code: 'CC102', subject_name: 'Computer Programming 1 (C / C++)', year_level: 1, semester: 1 },
  { course_code: 'CC103', subject_name: 'Computer Programming 2 (Java / OOP)', year_level: 1, semester: 2 },
  { course_code: 'WS101', subject_name: 'Web Systems and Technologies 1', year_level: 1, semester: 2 },
  { course_code: 'NET101', subject_name: 'Networking 1 (Fundamentals)', year_level: 1, semester: 2 },

  // 2nd Year
  { course_code: 'CC104', subject_name: 'Data Structures and Algorithms', year_level: 2, semester: 1 },
  { course_code: 'IM101', subject_name: 'Fundamentals of Database Systems', year_level: 2, semester: 1 },
  { course_code: 'PF101', subject_name: 'Object-Oriented Programming', year_level: 2, semester: 1 },
  { course_code: 'CC105', subject_name: 'Information Management', year_level: 2, semester: 2 },
  { course_code: 'HCI101', subject_name: 'Introduction to Human Computer Interaction', year_level: 2, semester: 2 },
  { course_code: 'IPT101', subject_name: 'Integrative Programming and Technologies 1', year_level: 2, semester: 2 },
  { course_code: 'NET102', subject_name: 'Networking 2 (Routing & Switching)', year_level: 2, semester: 2 },

  // 3rd Year
  { course_code: 'CC106', subject_name: 'Application Development and Emerging Technologies', year_level: 3, semester: 1 },
  { course_code: 'IAS101', subject_name: 'Information Assurance and Security 1', year_level: 3, semester: 1 },
  { course_code: 'SIA101', subject_name: 'Systems Integration and Architecture 1', year_level: 3, semester: 1 },
  { course_code: 'TEC101', subject_name: 'Technopreneurship & IT Project Planning', year_level: 3, semester: 1 },
  { course_code: 'IAS102', subject_name: 'Information Assurance and Security 2', year_level: 3, semester: 2 },
  { course_code: 'CAP101', subject_name: 'Capstone Project and Research 1', year_level: 3, semester: 2 },

  // 4th Year
  { course_code: 'CAP102', subject_name: 'Capstone Project and Research 2', year_level: 4, semester: 1 },
  { course_code: 'SA101', subject_name: 'System Administration and Maintenance', year_level: 4, semester: 1 },
  { course_code: 'SP101', subject_name: 'Social and Professional Issues in IT', year_level: 4, semester: 1 },
  { course_code: 'PRAC101', subject_name: 'IT Practicum / On-the-Job Training', year_level: 4, semester: 2 },
];

const IT_TOPIC_TAGS = [
  'PostgreSQL',
  'SQL & Normalization',
  'JavaScript',
  'React',
  'Node.js & Express',
  'HTML & CSS',
  'Java',
  'Python',
  'C / C++',
  'Data Structures',
  'Algorithms',
  'Networking & Subnetting',
  'Cybersecurity',
  'UI/UX Design',
  'Git & GitHub',
  'REST API',
  'ERD & System Analysis',
  'Exam Reviewer',
  'Cheatsheet',
  'Code Template',
];

async function main() {
  console.log('Seeding EduShare BCP BSIT database...');
  fs.mkdirSync(RESOURCES_DIR, { recursive: true });

  // 1. Seed BCP BSIT Subjects
  const subjectMap = new Map();
  for (const subj of BCP_BSIT_SUBJECTS) {
    const record = await prisma.subject.upsert({
      where: { course_code: subj.course_code },
      update: {
        subject_name: subj.subject_name,
        year_level: subj.year_level,
        semester: subj.semester,
      },
      create: subj,
    });
    subjectMap.set(record.course_code, record);
  }
  console.log(`Seeded ${BCP_BSIT_SUBJECTS.length} BCP BSIT subjects.`);

  // 2. Seed General IT Topic Tags
  const tagMap = new Map();
  for (const tag_name of IT_TOPIC_TAGS) {
    const record = await prisma.tag.upsert({
      where: { tag_name },
      update: {},
      create: { tag_name },
    });
    tagMap.set(record.tag_name, record);
  }
  console.log(`Seeded ${IT_TOPIC_TAGS.length} IT topic tags.`);

  // 3. Pre-seed RBAC Role Accounts
  const adminHash = await bcrypt.hash('Admin@123', 10);
  const instructorHash = await bcrypt.hash('Instructor@123', 10);
  const studentHash = await bcrypt.hash('Student@123', 10);

  const seedUsers = [
    {
      student_no: 'ADMIN-001',
      full_name: 'BSIT Department Moderator',
      email: 'admin@bcp.edu.ph',
      password_hash: adminHash,
      role: 'admin',
      year_level: null,
      proof_image_url: null,
      status: 'active',
    },
    {
      student_no: 'FAC-001',
      full_name: 'Prof. Maria Santos (BSIT Faculty)',
      email: 'instructor@bcp.edu.ph',
      password_hash: instructorHash,
      role: 'instructor',
      year_level: null,
      proof_image_url: null,
      status: 'active',
    },
    {
      student_no: '2024-10001',
      full_name: 'Juan Dela Cruz',
      email: 'student@bcp.edu.ph',
      password_hash: studentHash,
      role: 'student',
      year_level: 3,
      proof_image_url: null,
      status: 'active',
    },
    {
      student_no: '2025-20418',
      full_name: 'Ana Reyes (Pending Verification)',
      email: 'pending.student@bcp.edu.ph',
      password_hash: studentHash,
      role: 'student',
      year_level: 1,
      proof_image_url: null,
      status: 'pending',
    },
  ];

  const userMap = new Map();
  for (const u of seedUsers) {
    const record = await prisma.user.upsert({
      where: { email: u.email },
      update: {
        full_name: u.full_name,
        role: u.role,
        year_level: u.year_level,
      },
      create: u,
    });
    userMap.set(u.email, record);
  }
  console.log(`Seeded ${seedUsers.length} default RBAC accounts.`);

  const adminUser = userMap.get('admin@bcp.edu.ph');
  const instructorUser = userMap.get('instructor@bcp.edu.ph');
  const studentUser = userMap.get('student@bcp.edu.ph');

  // 4. Generate & Pre-seed 18 Rich, Study-Ready BSIT PDF Reviewers
  let createdCount = 0;
  const seededResources = [];

  for (const item of INITIAL_BSIT_RESOURCES) {
    const subject = subjectMap.get(item.course_code);
    if (!subject) continue;

    const uploader = item.by === 'instructor' ? instructorUser : studentUser;
    const filename = `seed-${item.slug}.pdf`;
    const filePath = path.join(RESOURCES_DIR, filename);
    const file_url = `/uploads/resources/${filename}`;

    // Always regenerate styled multi-page PDF on disk
    const authorLine = item.verified
      ? `Prepared by: ${uploader.full_name}  |  Endorsed: Verified by Instructor (Prof. Maria Santos)`
      : `Prepared by: ${uploader.full_name}  |  Peer-Reviewed BSIT Study Material`;

    const pdfBuffer = generateReviewerPdf({
      title: item.title,
      courseCode: subject.course_code,
      subjectName: subject.subject_name,
      yearLevel: subject.year_level,
      semester: subject.semester,
      resourceType: item.resource_type.replace('_', ' '),
      authorLine,
      overview: item.overview,
      sections: item.sections,
      codeBlock: item.codeBlock,
      quiz: item.quiz,
    });
    fs.writeFileSync(filePath, pdfBuffer);

    const existing = await prisma.resource.findFirst({
      where: { title: item.title, subject_id: subject.id },
    });

    if (existing) {
      seededResources.push(existing);
      continue;
    }

    const tagIds = item.tags
      .map((name) => tagMap.get(name)?.id)
      .filter(Boolean);

    const created = await prisma.resource.create({
      data: {
        uploader_id: uploader.id,
        subject_id: subject.id,
        title: item.title,
        description: item.description,
        resource_type: item.resource_type,
        file_url,
        is_verified_instructor: item.verified,
        verified_by: item.verified ? instructorUser.id : null,
        status: item.status,
        download_count: item.downloads,
        resource_tags: {
          create: tagIds.map((tag_id) => ({ tag_id })),
        },
      },
    });

    seededResources.push(created);
    createdCount += 1;
  }
  console.log(`Generated 18 full BSIT study PDFs (${createdCount} newly inserted, ${seededResources.length} total).`);

  // 5. Seed initial peer upvotes on top approved resources
  const approvedList = seededResources.filter((r) => r.status === 'approved');
  for (let i = 0; i < Math.min(8, approvedList.length); i++) {
    const res = approvedList[i];
    await prisma.upvote.upsert({
      where: { user_id_resource_id: { user_id: studentUser.id, resource_id: res.id } },
      update: {},
      create: { user_id: studentUser.id, resource_id: res.id },
    });
    if (i < 4) {
      await prisma.upvote.upsert({
        where: { user_id_resource_id: { user_id: instructorUser.id, resource_id: res.id } },
        update: {},
        create: { user_id: instructorUser.id, resource_id: res.id },
      });
    }
    if (i < 2) {
      await prisma.upvote.upsert({
        where: { user_id_resource_id: { user_id: adminUser.id, resource_id: res.id } },
        update: {},
        create: { user_id: adminUser.id, resource_id: res.id },
      });
    }
  }

  // 6. Seed 1 sample open report for Admin demo
  const existingReports = await prisma.report.count();
  if (existingReports === 0 && approvedList.length > 3) {
    await prisma.report.create({
      data: {
        resource_id: approvedList[3].id,
        reporter_id: studentUser.id,
        reason: 'inaccurate',
        details: 'Sample pilot report: Please verify the CSS Grid media query breakpoint example on item 4.',
        status: 'open',
      },
    });
  }

  console.log('Seed complete!');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
