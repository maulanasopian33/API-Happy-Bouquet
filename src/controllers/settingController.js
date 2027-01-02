const { successResponse, errorResponse, validationErrorResponse } = require('../utils/response');
const settingService = require('../services/settingService');
const { settingsSchema } = require('../validators/settingValidator');

const getSettings = async (_req, res) => {
  try {
    const settings = await settingService.getAllSettings(Boolean(_req.user));
    return successResponse(res, 'Pengaturan toko berhasil diambil', settings);
  } catch (err) {
    return errorResponse(res, err.message);
  }
};

const updateSettings = async (req, res) => {
  try {
    const data = settingsSchema.parse(req.body);
    const settings = await settingService.upsertSettings(data);
    return successResponse(res, 'Pengaturan toko berhasil diperbarui', settings);
  } catch (err) {
    if (err.name === 'ZodError') return validationErrorResponse(res, err, 'Validasi gagal', 422);
    return errorResponse(res, err.message);
  }
};

module.exports = {
  getSettings,
  updateSettings,
};
