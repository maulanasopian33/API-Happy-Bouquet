const router = require('express').Router();
const { authenticateToken, authorizeRoles } = require('../middlewares/authMiddleware');
const { manage } = require('../controllers/seoController');
router.use(authenticateToken, authorizeRoles('admin','super_admin'));
router.route('/:scope/:key').get(manage).put(manage).delete(manage);
module.exports = router;
