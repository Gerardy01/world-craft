import sequelize from '@/config/database';
import Account from '@/models/account.model';
import FriendRequest from '@/models/friendRequest.model';
import Friendship from '@/models/friendship.model';
import Item from '@/models/item.model';
import OtpAuth from '@/models/otpAuth.model';
import RefreshToken from '@/models/refreshToken.model';
import World from '@/models/world.model';

World.belongsTo(Account, { foreignKey: 'admin_id', as: 'admin' });
FriendRequest.belongsTo(Account, { foreignKey: 'sender_id', as: 'sender' });
FriendRequest.belongsTo(Account, { foreignKey: 'receiver_id', as: 'receiver' });
Friendship.belongsTo(Account, { foreignKey: 'account_a_id', as: 'account_a' });
Friendship.belongsTo(Account, { foreignKey: 'account_b_id', as: 'account_b' });

export { sequelize, Account, FriendRequest, Friendship, Item, OtpAuth, RefreshToken, World };
