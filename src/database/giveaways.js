
import { getDatabase } from './connection.js';

export async function initializeGiveawayDatabase() {
    const db = getDatabase();

    await db.query(`
        CREATE TABLE IF NOT EXISTS giveaways (
            id BIGSERIAL PRIMARY KEY,
            guild_id VARCHAR(20) NOT NULL,
            channel_id VARCHAR(20) NOT NULL,
            message_id VARCHAR(20) NOT NULL UNIQUE,
            host_id VARCHAR(20) NOT NULL,
            prize TEXT NOT NULL,
            winner_count INTEGER NOT NULL DEFAULT 1,
            ends_at TIMESTAMPTZ NOT NULL,
            ended_at TIMESTAMPTZ,
            winners JSONB NOT NULL DEFAULT '[]'::jsonb,
            status VARCHAR(20) NOT NULL DEFAULT 'active',
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
    `);

    await db.query(`
        CREATE INDEX IF NOT EXISTS giveaways_active_ends_at_idx
        ON giveaways (ends_at)
        WHERE status = 'active';
    `);

    console.log('[JURUMI] Giveaway database initialized.');
}

export async function createGiveaway(data) {
    const db = getDatabase();

    const result = await db.query(
        `INSERT INTO giveaways
        (guild_id, channel_id, message_id, host_id, prize, winner_count, ends_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING *`,
        [
            data.guildId,
            data.channelId,
            data.messageId,
            data.hostId,
            data.prize,
            data.winnerCount,
            data.endsAt
        ]
    );

    return result.rows[0];
}

export async function getGiveaway(messageId) {
    const db = getDatabase();

    const result = await db.query(
        'SELECT * FROM giveaways WHERE message_id = $1 LIMIT 1',
        [messageId]
    );

    return result.rows[0] ?? null;
}

export async function getActiveGiveaways() {
    const db = getDatabase();

    const result = await db.query(
        "SELECT * FROM giveaways WHERE status = 'active' ORDER BY ends_at ASC"
    );

    return result.rows;
}

export async function finishGiveaway(messageId, winners = []) {
    const db = getDatabase();

    const result = await db.query(
        `UPDATE giveaways
        SET status = 'ended',
            ended_at = CURRENT_TIMESTAMP,
            winners = $2::jsonb
        WHERE message_id = $1 AND status = 'active'
        RETURNING *`,
        [messageId, JSON.stringify(winners)]
    );

    return result.rows[0] ?? null;
}

export async function deleteGiveaway(messageId) {
    const db = getDatabase();

    const result = await db.query(
        'DELETE FROM giveaways WHERE message_id = $1 RETURNING *',
        [messageId]
    );

    return result.rows[0] ?? null;
}
