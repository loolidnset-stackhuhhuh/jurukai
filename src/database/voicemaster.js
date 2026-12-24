
import { getDatabase } from './connection.js';

export async function initializeVoiceMasterDatabase() {
    const db = getDatabase();

    await db.query(`
        CREATE TABLE IF NOT EXISTS voicemaster_settings (
            guild_id VARCHAR(20) PRIMARY KEY,
            category_id VARCHAR(20),
            interface_channel_id VARCHAR(20),
            join_channel_id VARCHAR(20),
            created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        );
    `);

    await db.query(`
        CREATE TABLE IF NOT EXISTS voicemaster_rooms (
            channel_id VARCHAR(20) PRIMARY KEY,
            guild_id VARCHAR(20) NOT NULL,
            owner_id VARCHAR(20) NOT NULL,
            created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        );
    `);

    await db.query(`
        CREATE INDEX IF NOT EXISTS voicemaster_rooms_guild_idx
        ON voicemaster_rooms (guild_id);
    `);

    console.log('[JURUKAI] VoiceMaster database initialized.');
}

export async function getVoiceMasterSettings(guildId) {
    const db = getDatabase();

    const result = await db.query(
        'SELECT * FROM voicemaster_settings WHERE guild_id = $1',
        [guildId]
    );

    return result.rows[0] ?? null;
}

export async function saveVoiceMasterSettings(data) {
    const db = getDatabase();

    const result = await db.query(`
        INSERT INTO voicemaster_settings (
            guild_id,
            category_id,
            interface_channel_id,
            join_channel_id
        )
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (guild_id)
        DO UPDATE SET
            category_id = EXCLUDED.category_id,
            interface_channel_id = EXCLUDED.interface_channel_id,
            join_channel_id = EXCLUDED.join_channel_id
        RETURNING *
    `, [
        data.guildId,
        data.categoryId,
        data.interfaceChannelId,
        data.joinChannelId
    ]);

    return result.rows[0];
}

export async function deleteVoiceMasterSettings(guildId) {
    const db = getDatabase();

    await db.query(
        'DELETE FROM voicemaster_rooms WHERE guild_id = $1',
        [guildId]
    );

    await db.query(
        'DELETE FROM voicemaster_settings WHERE guild_id = $1',
        [guildId]
    );
}

export async function getVoiceMasterRoom(channelId) {
    const db = getDatabase();

    const result = await db.query(
        'SELECT * FROM voicemaster_rooms WHERE channel_id = $1',
        [channelId]
    );

    return result.rows[0] ?? null;
}

export async function saveVoiceMasterRoom(data) {
    const db = getDatabase();

    const result = await db.query(`
        INSERT INTO voicemaster_rooms (
            channel_id,
            guild_id,
            owner_id
        )
        VALUES ($1, $2, $3)
        ON CONFLICT (channel_id)
        DO UPDATE SET owner_id = EXCLUDED.owner_id
        RETURNING *
    `, [
        data.channelId,
        data.guildId,
        data.ownerId
    ]);

    return result.rows[0];
}

export async function updateVoiceMasterRoomOwner(channelId, ownerId) {
    const db = getDatabase();

    const result = await db.query(`
        UPDATE voicemaster_rooms
        SET owner_id = $2
        WHERE channel_id = $1
        RETURNING *
    `, [channelId, ownerId]);

    return result.rows[0] ?? null;
}

export async function deleteVoiceMasterRoom(channelId) {
    const db = getDatabase();

    await db.query(
        'DELETE FROM voicemaster_rooms WHERE channel_id = $1',
        [channelId]
    );
}

export async function getGuildVoiceMasterRooms(guildId) {
    const db = getDatabase();

    const result = await db.query(
        'SELECT * FROM voicemaster_rooms WHERE guild_id = $1',
        [guildId]
    );

    return result.rows;
}
