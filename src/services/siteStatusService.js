const { createHash, randomBytes } = require('node:crypto');
const { StoreSetting, User, sequelize } = require('../models');
const logger = require('../utils/logger');

// Kunci privat ini tidak termasuk dalam allowlist /settings.
const key = 'site_status';
const initial = { mode: 'open', revision: 0, title: '', message: '', expectedAt: null };
const read = row => row ? JSON.parse(row.value) : initial;
const digest = code => createHash('sha256').update(code).digest('hex');
const expose = ({ mode, revision, title, message, expectedAt }) =>
  ({ mode, revision, title, message, expectedAt });
const status = async () => expose(read(await StoreSetting.findOne({ where: { key } })));

function reject(message, statusCode) {
  throw Object.assign(new Error(message), { statusCode });
}

async function change(action) {
  return sequelize.transaction(async transaction => {
    await StoreSetting.bulkCreate([{ key, value: JSON.stringify(initial) }], {
      updateOnDuplicate: ['key'], transaction,
    });
    const row = await StoreSetting.findOne({ where: { key }, transaction, lock: transaction.LOCK.UPDATE });
    const previous = read(row);
    const { next, code, adminId } = await action(previous, transaction);
    await row.update({ value: JSON.stringify(next) }, { transaction });
    logger.info('Perubahan akses toko', { adminId, mode: next.mode, revision: next.revision });
    return code ? { code } : expose(next);
  });
}

function verifyRevision(current, revision) {
  if (current.revision !== revision) reject('Status sudah berubah. Muat ulang sebelum melanjutkan.', 409);
}

const save = (input, adminId) => change(current => {
  verifyRevision(current, input.revision);
  const state = input.mode === 'open' ? initial : input;
  return { next: { ...state, revision: current.revision + 1 }, adminId };
});

const grant = (revision, adminId) => change(current => {
  verifyRevision(current, revision);
  if (current.mode !== 'prelaunch') reject('Prapeluncuran belum aktif.', 409);
  const code = randomBytes(32).toString('hex');
  const ticket = { adminId, digest: digest(code), expires: Date.now() + 5 * 60_000 };
  return { next: { ...current, ticket }, code, adminId };
});

async function verifyTicket(current, code, transaction) {
  const { ticket } = current;
  if (current.mode !== 'prelaunch' || !ticket || ticket.expires <= Date.now() || ticket.digest !== digest(code)) {
    reject('Izin peresmian kedaluwarsa atau sudah digunakan.', 403);
  }
  const user = await User.findByPk(ticket.adminId, { attributes: ['role'], transaction });
  if (!['admin', 'super_admin'].includes(user?.role)) reject('Izin admin diperlukan.', 403);
  return ticket.adminId;
}

async function ceremony({ code, launch }) {
  if (!launch) {
    const current = read(await StoreSetting.findOne({ where: { key } }));
    await verifyTicket(current, code);
    return expose(current);
  }
  return change(async (current, transaction) => {
    const adminId = await verifyTicket(current, code, transaction);
    return { next: { ...initial, revision: current.revision + 1 }, adminId };
  });
}

module.exports = { status, save, grant, ceremony };
