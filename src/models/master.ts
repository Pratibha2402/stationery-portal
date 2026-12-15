import { DataTypes, Model, type InferAttributes, type InferCreationAttributes, type CreationOptional } from 'sequelize';
import { sequelize } from '@/lib/db';

const flag = (field: string, dflt = 1) => ({ type: DataTypes.INTEGER, allowNull: false, defaultValue: dflt, field });
const base = { sequelize, timestamps: false, freezeTableName: true } as const;

export class GradeRank extends Model<InferAttributes<GradeRank>, InferCreationAttributes<GradeRank>> {
  declare gradeCode: string;
  declare rankNo: number;
}
GradeRank.init(
  { gradeCode: { type: DataTypes.STRING, primaryKey: true, field: 'GRADE_CODE' },
    rankNo: { type: DataTypes.INTEGER, allowNull: false, field: 'RANK_NO' } },
  { ...base, tableName: 'GRADE_RANK' },
);

export class UnitMaster extends Model<InferAttributes<UnitMaster>, InferCreationAttributes<UnitMaster>> {
  declare unitId: CreationOptional<number>;
  declare unitCode: string;
  declare unitName: string;
  declare isActive: CreationOptional<number>;
}
UnitMaster.init(
  { unitId: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true, field: 'UNIT_ID' },
    unitCode: { type: DataTypes.STRING, allowNull: false, unique: true, field: 'UNIT_CODE' },
    unitName: { type: DataTypes.STRING, allowNull: false, field: 'UNIT_NAME' },
    isActive: flag('IS_ACTIVE') },
  { ...base, tableName: 'UNIT_MASTER' },
);

export class ItemCategory extends Model<InferAttributes<ItemCategory>, InferCreationAttributes<ItemCategory>> {
  declare categoryId: CreationOptional<number>;
  declare categoryName: string;
  declare codePrefix: string | null;
  declare isActive: CreationOptional<number>;
}
ItemCategory.init(
  { categoryId: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true, field: 'CATEGORY_ID' },
    categoryName: { type: DataTypes.STRING, allowNull: false, unique: true, field: 'CATEGORY_NAME' },
    codePrefix: { type: DataTypes.STRING, field: 'CODE_PREFIX' },
    isActive: flag('IS_ACTIVE') },
  { ...base, tableName: 'ITEM_CATEGORY' },
);

/**
 * Role assignments: one row per (actor, role). Same shape your get-session.ts expects:
 * actorType 'user' -> actor is the username; 'department' -> actor is DEPT_CD_UNIQUE.
 * Stationery admins have roleName = STN_ADMIN. Table is created by sql/03_app_role.sql.
 */
export class Role extends Model<InferAttributes<Role>, InferCreationAttributes<Role>> {
  declare roleId: CreationOptional<number>;
  declare actorType: 'user' | 'department';
  declare actor: string;
  declare roleName: string;
}
Role.init(
  { roleId: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true, field: 'ROLE_ID' },
    actorType: { type: DataTypes.STRING, allowNull: false, field: 'ACTOR_TYPE' },
    actor: { type: DataTypes.STRING, allowNull: false, field: 'ACTOR' },
    roleName: { type: DataTypes.STRING, allowNull: false, field: 'ROLE_NAME' } },
  { ...base, tableName: 'APP_ROLE' },
);
