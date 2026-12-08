const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const prisma = require('../config/prisma');

function signToken(user) {
  return jwt.sign(
    { userId: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

function sanitizeUser(user) {
  const { password_hash, ...safe } = user;
  return safe;
}

async function register(req, res) {
  try {
    const { student_no, full_name, email, password, year_level } = req.body;

    // Validate required fields
    if (!student_no || !full_name || !email || !password || !year_level) {
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(400).json({
        error: 'All fields are required: student_no, full_name, email, password, year_level.',
      });
    }

    if (!req.file) {
      return res.status(400).json({
        error: 'BCP Enrollment / Student ID proof image or PDF is required for registration.',
      });
    }

    const trimmedStudentNo = String(student_no).trim().toUpperCase();
    const trimmedEmail = String(email).trim().toLowerCase();
    const parsedYearLevel = Number(year_level);

    if (password.length < 8) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    }

    if (!Number.isInteger(parsedYearLevel) || parsedYearLevel < 1 || parsedYearLevel > 4) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'Year level must be between 1 and 4.' });
    }

    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ email: trimmedEmail }, { student_no: trimmedStudentNo }],
      },
    });

    if (existing) {
      fs.unlink(req.file.path, () => {});
      const conflictField =
        existing.email === trimmedEmail ? 'Email address' : 'BCP Student Number';
      return res.status(409).json({ error: `${conflictField} is already registered.` });
    }

    const password_hash = await bcrypt.hash(password, 10);
    const proof_image_url = `/uploads/proofs/${req.file.filename}`;

    const user = await prisma.user.create({
      data: {
        student_no: trimmedStudentNo,
        full_name: String(full_name).trim(),
        email: trimmedEmail,
        password_hash,
        role: 'student',
        year_level: parsedYearLevel,
        proof_image_url,
        status: 'pending',
      },
    });

    const token = signToken(user);

    return res.status(201).json({
      message: 'Registration submitted! Your account is pending Admin verification of your BCP proof.',
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    if (req.file) fs.unlink(req.file.path, () => {});
    console.error('Register error:', err);
    return res.status(500).json({ error: 'Internal server error during registration.' });
  }
}

async function login(req, res) {
  try {
    const { identifier, email, password } = req.body;
    const loginKey = (identifier || email || '').trim();

    if (!loginKey || !password) {
      return res.status(400).json({ error: 'Email/Student Number and password are required.' });
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: loginKey.toLowerCase() },
          { student_no: loginKey.toUpperCase() },
        ],
      },
    });

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const token = signToken(user);

    return res.status(200).json({
      message: 'Login successful.',
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Internal server error during login.' });
  }
}

async function getMe(req, res) {
  return res.status(200).json({ user: req.user });
}

async function updateProfile(req, res) {
  try {
    const { full_name, year_level } = req.body;
    const data = {};

    if (full_name !== undefined) {
      const trimmed = String(full_name).trim();
      if (trimmed.length < 2 || trimmed.length > 120) {
        return res.status(400).json({ error: 'Full name must be between 2 and 120 characters.' });
      }
      data.full_name = trimmed;
    }

    if (req.user.role === 'student' && year_level !== undefined && year_level !== '') {
      const parsedYear = Number(year_level);
      if (!Number.isInteger(parsedYear) || parsedYear < 1 || parsedYear > 4) {
        return res.status(400).json({ error: 'Year level must be between 1 and 4.' });
      }
      data.year_level = parsedYear;
    }

    if (Object.keys(data).length === 0) {
      return res.status(400).json({ error: 'No valid profile fields provided.' });
    }

    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data,
    });

    return res.status(200).json({
      message: 'Profile information updated successfully.',
      user: sanitizeUser(updated),
    });
  } catch (err) {
    console.error('Update profile error:', err);
    return res.status(500).json({ error: 'Failed to update profile.' });
  }
}

async function changePassword(req, res) {
  try {
    const { current_password, new_password } = req.body;

    if (!current_password || !new_password) {
      return res.status(400).json({
        error: 'Current password and new password are required.',
      });
    }

    if (String(new_password).length < 8) {
      return res.status(400).json({
        error: 'New password must be at least 8 characters long.',
      });
    }

    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const isMatch = await bcrypt.compare(current_password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    const newHash = await bcrypt.hash(new_password, 10);
    await prisma.user.update({
      where: { id: req.user.id },
      data: { password_hash: newHash },
    });

    return res.status(200).json({ message: 'Password changed successfully.' });
  } catch (err) {
    console.error('Change password error:', err);
    return res.status(500).json({ error: 'Failed to change password.' });
  }
}

module.exports = {
  register,
  login,
  getMe,
  updateProfile,
  changePassword,
};
