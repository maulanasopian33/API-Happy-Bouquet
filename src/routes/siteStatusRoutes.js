const router = require('express').Router();
const { authenticateToken, authorizeRoles } = require('../middlewares/authMiddleware');
const ctrl = require('../controllers/siteStatusController');
const admin = [authenticateToken, authorizeRoles('admin', 'super_admin')];

router.get('/', ctrl.get);
router.put('/', ...admin, ctrl.save);
router.post('/grant', ...admin, ctrl.grant);
// Izin ini hanya berlaku untuk layar dan aksi peresmian, bukan sesi login.
router.post('/ceremony', ctrl.ceremony);

module.exports = router;
