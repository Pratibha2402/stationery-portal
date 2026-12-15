import { Op, Sequelize } from 'sequelize';

/** Lower-cased search text with LIKE wildcards removed, so users cannot inject % or _. */
export const norm = (q: string) => q.trim().toLowerCase().replace(/[%_\\]/g, '').slice(0, 50);

/** Case-insensitive "contains" on a column (Oracle LIKE is case-sensitive). */
export const ci = (column: string, q: string) =>
  Sequelize.where(Sequelize.fn('LOWER', Sequelize.col(column)), { [Op.like]: `%${norm(q)}%` });
