import { DataTypes, Model } from 'sequelize';
import sequelize from '@/config/database';
import type { OtpPurpose } from '@/interfaces/IAuth';

class OtpAuth extends Model {
  declare public send_to: string;
  declare public purpose: OtpPurpose;
  declare public code: number;
  declare public attempts: number;
  declare public expires_at: Date;
  declare public readonly created_at: Date;
  declare public readonly updated_at: Date;
}

OtpAuth.init(
  {
    send_to: { type: DataTypes.STRING(255), primaryKey: true },
    purpose: { type: DataTypes.STRING(20), primaryKey: true },
    code: { type: DataTypes.INTEGER, allowNull: false },
    attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    expires_at: { type: DataTypes.DATE, allowNull: false },
  },
  { sequelize, modelName: 'OtpAuth', tableName: 'otp_auths' }
);

export default OtpAuth;
