const express = require('express');
const systemController = require('../controllers/systemController');

const router = express.Router();

router.get('/', systemController.getApiRoot);
router.get('/health', systemController.getHealth);

module.exports = router;
