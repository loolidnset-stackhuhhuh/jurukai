
import { EmbedBuilder } from 'discord.js';
import { getServerSetup } from '../database/serverSetup.js';

const LOG_COLOR = 0x303030;

export async function sendLog(client, guild, embed) {
    try {
        if (!guild || !embed) return false;

        const settings = await getServerSetup(guild.id);

        if (!settings?.logs_channel_id) return false;

        const logsChannel =
            guild.channels.cache.get(settings.logs_channel_id) ||
            await guild.channels.fetch(settings.logs_channel_id).catch(() => null);

        if (!logsChannel || !logsChannel.isTextBased()) return false;

        await logsChannel.send({ embeds: [embed] });

        return true;
    } catch (error) {
        console.error('[JURUKAI LOGGING] Failed to send log:', error);
        return false;
    }
}

export function createLogEmbed(title, description, fields = []) {
    const embed = new EmbedBuilder()
        .setColor(LOG_COLOR)
        .setTitle(title)
        .setTimestamp();

    if (description) embed.setDescription(description);
    if (fields.length) embed.addFields(fields);

    return embed;
}
