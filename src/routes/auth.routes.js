const express = require('express');
const {
  register,
  login,
  getMe,
  updateProfile,
  changePassword,
} = require('../controllers/auth.controller');
const { authenticate } = require('../middleware/auth');
const { uploadProof } = require('../middleware/upload');

const router = express.Router();

router.post('/register', uploadProof.single('proof'), register);
router.post('/login', login);
router.get('/me', authenticate, getMe);
router.patch('/profile', authenticate, updateProfile);
router.patch('/password', authenticate, changePassword);

module.exports = router;
